import { logger } from "../shared/utils/logger";
import BluetoothSerial from "cordova-plugin-bluetooth-serial";
import type { ComboItemTO, Order } from '../domains/order/types';
import { buildTicketLines, resolveKitchenNote } from '../domains/menu/utils/orderLines';
import { splitGrossVat } from '../shared/utils/decimalUtils';
import { isCrewShell } from '../shared/platform/crewShell';
import { getThisTabletPrints, subscribeThisTabletPrints } from './printing/thisTabletPrints';
import { CONNECT_TIMEOUT_MS, MONITOR_HEALTHY_INTERVAL_MS, nextMonitorDelayMs } from './printing/reconnectBackoff';
import { fetchKeetaOrder } from '../shared/api/keetaOrders';
import type { KeetaOrderFeesTO } from '../domains/management/keeta/orders/types';

function formatExternalId(id: string | number | null | undefined): string {
    if (!id) return "—";
    const strId = String(id);
    if (strId.length <= 4) return strId;
    return `${strId.substring(strId.length - 4)}`;
}

// GS B n ("Select/Cancel white/black reverse print mode") -- one of the most widely supported
// ESC/POS control sequences across thermal printer firmwares, including the cheap generic ones
// this app targets (unlike printer-specific bold/underline variants, which are hit-or-miss).
// Turns modifier rows (extras, toppings, "NO X" removals) and notes into a solid black box with
// white text on the printed ticket -- kitchen staff missing a "NO Onion" line printed as plain text
// was producing real 1-star reviews, so these rows need to be impossible to skim past. Notes are
// kitchen instructions in the customer's own words ("well done", "no sauce"), just as easy to miss.
const GS = "\x1D";
// Exported so tests can assert on the exact bytes without duplicating this magic sequence.
export const REVERSE_VIDEO_ON = GS + "B" + "\x01";
export const REVERSE_VIDEO_OFF = GS + "B" + "\x00";

/** Wraps one ticket row (a buildTicketLines() modifier or a note) in reverse-video codes for
 * printing -- never applied inside orderLines.ts itself, which is shared with the admin OrderCard
 * (a web UI, not a printer) and must stay plain, printer-format-free text. */
function highlightLine(line: string): string {
    return `${REVERSE_VIDEO_ON}${line}${REVERSE_VIDEO_OFF}`;
}

// Kitchen staff could not tell a combo's own picks from the additions printed under them, nor
// whether a sauce in a combo goes on the pizza or out as a separate cup. Every pick therefore
// starts with a dot and a sauce pick is spelled out as a cup. The dot is the ASCII full stop on
// purpose: BluetoothSerial.write() sends only the low byte of each character and no code page is
// selected, so "\u2022" would print as a double quote and "\u00B7" as whatever the firmware's
// default page holds at 0xB7.
const COMBO_ITEM_MARKER = ". ";
const COMBO_ITEM_INDENT = "    ";
// Additions sit two columns past the pick's name, which itself starts after the marker.
const COMBO_ADDITION_INDENT = COMBO_ITEM_INDENT + " ".repeat(COMBO_ITEM_MARKER.length) + "  ";
const SAUCE_CATEGORY = "Sauces";
const CUP_SUFFIX = " Cup";

function comboItemLabel(comboItem: ComboItemTO): string {
    const label = `${comboItem.name}${comboItem.size ? " (" + comboItem.size + ")" : ""}`;
    const isSauce = comboItem.category === SAUCE_CATEGORY;
    return isSauce && !/\bcup\W*$/i.test(label) ? `${label}${CUP_SUFFIX}` : label;
}

// Jahez sends no customer, and Keeta gives no real phone (masked or absent), so neither prints one.
function customerInfoLine(order: Order): string {
    if (order.order_type === "Jahez") return "";
    if (order.order_type === "Keeta") return `Customer Info: ${order.customer_name || "—"}\n`;
    return `Customer Info: ${order.customer_name || "—"}\n                 (${order.phone_number})\n`;
}

// The big number at the top is only the last 4 digits; Keeta's reviewers asked for the whole order id on the receipt.
function keetaOrderIdLine(order: Order): string {
    if (order.order_type !== "Keeta" || !order.external_id) return "";
    return `Order ID: ${order.external_id}\n`;
}

// Our totals cover the food only. A Keeta customer also pays Keeta's delivery and service fees, so the receipt
// adds them and what the customer paid in all. Amounts are thousandths of a BHD, so the subtraction stays exact.
function keetaCustomerLines(fees: KeetaOrderFeesTO | null): string {
    if (!fees?.customerPaid || !fees.productPrice) return "";
    const fils = (amount: string | null): number => Math.round(Number(amount ?? 0) * 1000);
    const deliveryAndService = fils(fees.customerPaid) - fils(fees.productPrice) + fils(fees.discounts);
    return [
        fils(fees.discounts) > 0 ? `Keeta discount: -${(fils(fees.discounts) / 1000).toFixed(3)} BHD\n` : "",
        `Delivery + service: ${(deliveryAndService / 1000).toFixed(3)} BHD\n`,
        `Customer paid: ${(fils(fees.customerPaid) / 1000).toFixed(3)} BHD\n`,
    ].join("");
}

/**
 * Keeta's fee breakdown for a Keeta order's receipt, or null when there is none: a scraper Keeta order has no
 * Keeta row (404), and a failed load must never stop the ticket from printing.
 */
export async function loadKeetaReceiptFees(order: Order): Promise<KeetaOrderFeesTO | null> {
    if (order.order_type !== "Keeta") return null;
    try {
        const state = await fetchKeetaOrder(Number(order.id));
        return state?.fees ?? null;
    } catch (error: unknown) {
        logger.warn("Keeta fees could not be loaded for the receipt of order", order.id, error);
        return null;
    }
}

// BHD has three decimals. Plain float math prints amounts like 12.150000000000002, so the ticket
// totals go through Decimal and are rounded once (see splitGrossVat for the VAT maths).
export function splitTicketTotals(amountPaid: number): { net: string; vat: string; grand: string } {
    const { net, vat, grand } = splitGrossVat(amountPaid);
    return { net: net.toFixed(3), vat: vat.toFixed(3), grand: grand.toFixed(3) };
}

class BluetoothPrinterService {
    private mac: string = '2C:12:09:96:A3:96';
    private isConnected: boolean = false;
    private monitorTimer?: ReturnType<typeof setTimeout>;
    private manualPrintsInFlight: number = 0;
    // Failed connect attempts in a row; drives the monitor backoff and the once-per-streak log.
    private consecutiveFailures: number = 0;
    // The single in-flight native connect, shared by every caller.
    private connecting?: Promise<boolean>;
    // Bumped on stop/restart so a tick that was already running never reschedules.
    private monitorGeneration: number = 0;

    // AdminHomePage calls init/connect/startConnectionMonitor on every tablet and cannot be
    // changed, so this singleton is the only seam that keeps a non-printing tablet from opening
    // the SPP link (a Bluetooth serial printer usually accepts one connection at a time).
    constructor() {
        subscribeThisTabletPrints((enabled) => {
            if (enabled) {
                this.startPrinting().catch((e) => logger.warn("Starting the printer failed:", e));
            } else {
                this.stopPrinting();
            }
        });
    }

    private async startPrinting(): Promise<void> {
        // An explicit opt-in retries immediately instead of waiting out an old backoff.
        this.consecutiveFailures = 0;
        await this.init();
        await this.connect();
        this.startConnectionMonitor();
    }

    private stopPrinting(): void {
        this.clearMonitor();
        this.releaseLink();
    }

    // Release the SPP link so the printing tablet can take it.
    private releaseLink(): void {
        this.isConnected = false;
        if (!this.isNativeBridgeAvailable()) {
            return;
        }
        BluetoothSerial.disconnect(
            () => logger.debug("🔌 Disconnected from printer (this tablet no longer prints)"),
            (err) => logger.warn("Printer disconnect failed:", err)
        );
    }

    // cordova-plugin-bluetooth-serial calls a bare `cordova` identifier inside its method bodies,
    // which throws a ReferenceError in a plain (non-Cordova) browser. Probing `window.cordova`
    // detects the bridge's absence without our code ever touching that bare identifier itself.
    private isNativeBridgeAvailable(): boolean {
        // IC Crew runs on personal phones and ships without the printer plugin.
        return typeof window !== 'undefined' && window.cordova !== undefined && !isCrewShell();
    }

    async init(): Promise<void> {
        if (!getThisTabletPrints()) {
            logger.debug("Bluetooth init skipped: this tablet does not print");
            return;
        }
        logger.debug("🔹 Initializing Bluetooth...");

        try {
            if (!this.isNativeBridgeAvailable()) {
                throw new Error("cordova bridge not available");
            }
            await new Promise<void>((resolve, reject) => {
                BluetoothSerial.enable(
                    () => {
                        logger.debug("✅ Bluetooth enabled: ");
                        resolve();
                    },
                    (err) => {
                        logger.error("❌ Failed to enable Bluetooth", err);
                        reject(err);
                    }
                );
            });
        } catch (err) {
            logger.warn("Bluetooth enable skipped or failed:", err);
        }
    }

    async connect(): Promise<void> {
        if (!getThisTabletPrints()) {
            logger.debug("Bluetooth connect skipped: this tablet does not print");
            return;
        }
        await this.ensureConnected();
    }

    // connect() minus the setting gate, so a manual one-off print can open the link while OFF.
    // Never rejects: a busy, switched-off or out-of-range printer is an expected state.
    private ensureConnected(): Promise<boolean> {
        if (this.isConnected) return Promise.resolve(true);
        if (this.connecting) return this.connecting;
        if (!this.isNativeBridgeAvailable()) {
            logger.debug("Bluetooth connect skipped: cordova bridge not available");
            return Promise.resolve(false);
        }
        logger.debug(`🔹 Connecting to ${this.mac}...`);
        const attempt = this.attemptConnection();
        this.connecting = attempt;
        // Cleared here rather than inside the attempt: a plugin that calls back synchronously
        // would otherwise settle before this assignment and leave a stale promise behind.
        void attempt.then(() => {
            if (this.connecting === attempt) this.connecting = undefined;
        });
        return attempt;
    }

    private attemptConnection(): Promise<boolean> {
        return new Promise<boolean>((resolve) => {
            let settled = false;
            const settle = (ok: boolean): void => {
                settled = true;
                clearTimeout(timer);
                resolve(ok);
            };
            const timer = setTimeout(() => {
                if (settled) return;
                this.recordFailure(new Error(`connect timed out after ${CONNECT_TIMEOUT_MS} ms`));
                settle(false);
            }, CONNECT_TIMEOUT_MS);

            const onSuccess = (): void => {
                // The setting can be flipped OFF while the connect is in flight; without this
                // re-check the link would be left open on a non-printing tablet. A manual print
                // connects on purpose while OFF, hence the counter. Also covers a success that
                // arrives after the timeout.
                if (!getThisTabletPrints() && this.manualPrintsInFlight === 0) {
                    logger.debug("Connected, but this tablet no longer prints — disconnecting");
                    this.releaseLink();
                    if (!settled) settle(false);
                    return;
                }
                this.recordSuccess();
                if (!settled) settle(true);
            };
            const onFailure = (err: unknown): void => {
                if (settled) {
                    // The plugin reports a link that drops later through this same callback.
                    if (this.isConnected) this.recordFailure(err);
                    return;
                }
                this.recordFailure(err);
                settle(false);
            };

            try {
                BluetoothSerial.connect(this.mac, onSuccess, onFailure);
            } catch (e) {
                onFailure(e);
            }
        });
    }

    private recordSuccess(): void {
        this.isConnected = true;
        if (this.consecutiveFailures > 0) {
            logger.info("🖨️ Printer reconnected");
        } else {
            logger.debug("✅ Connected to printer via SPP");
        }
        this.consecutiveFailures = 0;
    }

    private recordFailure(err: unknown): void {
        this.isConnected = false;
        this.consecutiveFailures += 1;
        if (this.consecutiveFailures === 1) {
            logger.warn(
                "🖨️ Printer unavailable (in use by another tablet, switched off or out of range). Will keep retrying quietly.",
                err
            );
        } else {
            logger.debug("Printer still unavailable:", err);
        }
    }

    /**
     * Courier-capacity Phase 5 (task-spec.md §5/§11 P4): `partsTotal` is the whole order's part
     * count, passed down from {@link printOrder} — undefined/1 for every order this phase does
     * not touch, which keeps the printed ticket byte-identical to before it. When the order is
     * genuinely split, each item's own `item.partIndex` (absent for a drink/side the allocator put
     * nowhere in particular) gets a plain-text "[Part k/N]" marker ("[Part k/N: q of Q]" per share for a cut line), mirroring the kitchen card's own
     * "Part k/N" label so the two surfaces never disagree about which item goes with which rider.
     */
    formatOrderItems(items: Order['items'], partsTotal?: number, orderType?: Order['order_type']): string {
        let result = "";
        const isSplit = (partsTotal ?? 1) > 1;

        for (const item of items) {
            // t6: a line cut across parts lists every share ("[Part 1/2: 3 of 5] [Part 2/2: 2 of 5]").
            const cutShares = isSplit && (item.partShares?.length ?? 0) > 1 ? item.partShares : undefined;
            const partMarker = cutShares
                ? cutShares.map((share) => ` [Part ${share.partIndex}/${partsTotal}: ${share.quantity} of ${item.quantity}]`).join("")
                : isSplit && item.partIndex != null
                    ? ` [Part ${item.partIndex}/${partsTotal}]`
                    : "";
            result += `${item.quantity}x ${item.name}${item.size ? " (" + item.size + ")" : ""}${partMarker}\n`;

            if (item.category === "Combo Deals" && Array.isArray(item.comboItemTO)) {
                // K30: only the Keeta mapper writes a combo line's own options into its note; a
                // website/POS combo line can still carry one, so other tickets stay unchanged.
                const comboLineNote = orderType === "Keeta" ? resolveKitchenNote(item) : "";
                if (comboLineNote) {
                    result += `   ${highlightLine(`Note: ${comboLineNote}`)}\n`;
                }
                for (const comboItem of item.comboItemTO) {
                    result += `${COMBO_ITEM_INDENT}${COMBO_ITEM_MARKER}${comboItemLabel(comboItem)}\n`;

                    for (const line of buildTicketLines(comboItem)) {
                        result += `${COMBO_ADDITION_INDENT}${highlightLine(line)}\n`;
                    }
                    const comboNote = resolveKitchenNote(comboItem);
                    if (comboNote) {
                        result += `${COMBO_ADDITION_INDENT}${highlightLine(`Note: ${comboNote}`)}\n`;
                    }
                }
            } else {
                for (const line of buildTicketLines(item)) {
                    result += `   ${highlightLine(line)}\n`;
                }
                const itemNote = resolveKitchenNote(item);
                if (itemNote) {
                    result += `   ${highlightLine(`Note: ${itemNote}`)}\n`;
                }
            }

            result += "\n";
        }

        return result;
    }

    // intervalMs is the healthy cadence; after failures the delay follows the reconnect backoff.
    startConnectionMonitor(intervalMs: number = MONITOR_HEALTHY_INTERVAL_MS): void {
        if (!getThisTabletPrints()) {
            logger.debug("Connection monitor skipped: this tablet does not print");
            return;
        }
        this.clearMonitor();
        this.scheduleMonitor(this.monitorGeneration, intervalMs);
    }

    private clearMonitor(): void {
        if (this.monitorTimer) {
            clearTimeout(this.monitorTimer);
            this.monitorTimer = undefined;
        }
        this.monitorGeneration += 1;
    }

    private scheduleMonitor(generation: number, intervalMs: number): void {
        this.monitorTimer = setTimeout(() => {
            void this.runMonitorTick(generation, intervalMs);
        }, nextMonitorDelayMs(this.consecutiveFailures, intervalMs));
    }

    // The plugin answers "written" even when the link is gone, so a ticket would vanish while staff
    // are told it printed. Ask the radio first, and reconnect when the link has dropped.
    private async ensureLiveLink(): Promise<boolean> {
        if (this.isConnected && this.isNativeBridgeAvailable() && !(await this.probeConnection())) {
            this.isConnected = false;
        }
        return this.ensureConnected();
    }

    // Never rejects, and reschedules only if the monitor was not stopped or restarted meanwhile.
    private async runMonitorTick(generation: number, intervalMs: number): Promise<void> {
        try {
            if (this.isNativeBridgeAvailable()) {
                const connected = await this.probeConnection();
                if (generation !== this.monitorGeneration) return;
                if (connected) {
                    this.isConnected = true;
                    this.consecutiveFailures = 0;
                } else {
                    this.isConnected = false;
                    await this.ensureConnected();
                }
            }
        } catch (e) {
            logger.warn("Printer monitor tick failed:", e);
        }
        if (generation === this.monitorGeneration) {
            this.scheduleMonitor(generation, intervalMs);
        }
    }

    private probeConnection(): Promise<boolean> {
        return new Promise<boolean>((resolve) => {
            // A probe the bridge never answers must not freeze the monitor.
            const timer = setTimeout(() => resolve(false), CONNECT_TIMEOUT_MS);
            const done = (ok: boolean): void => {
                clearTimeout(timer);
                resolve(ok);
            };
            try {
                BluetoothSerial.isConnected(() => done(true), () => done(false));
            } catch (e) {
                logger.warn("Printer connection probe failed:", e);
                done(false);
            }
        });
    }

    async printVatReport(text: string): Promise<boolean> {
        if (!getThisTabletPrints()) {
            logger.warn("⚠️ Print skipped: this tablet is not the printing tablet");
            return false;
        }
        if (!(await this.ensureLiveLink())) {
            logger.warn("⚠️ Print skipped: printer unavailable");
            return false;
        }

        try {
            if (!this.isNativeBridgeAvailable()) {
                throw new Error("cordova bridge not available");
            }
            await new Promise<void>((resolve, reject) => {
                BluetoothSerial.write(
                    text,
                    () => {
                        logger.debug("🖨️ Printed successfully: ", text);
                        resolve();
                    },
                    (err) => {
                        logger.error("❌ Print failed:", err);
                        reject(err);
                    }
                );
            });
            return true;
        } catch (e) {
            logger.error("Write error:", e);
            return false;
        }
    }

    /** The whole ticket with its printer codes. The receipt preview renders this same text, so it cannot drift from the paper. */
    formatOrderTicket(order: Order, keetaFees: KeetaOrderFeesTO | null = null): string {
        const ESC = "\x1B";
        const LF = "\x0A";
        const alignLeft = ESC + "a" + "\x00";

        const totals = splitTicketTotals(order.amount_paid);

        return [
            ESC + "@",
            alignLeft,
            `${ESC}!\x38`,
            '\n', '\n', '\n', '\n',
            "IC PIZZA\n",
            "\n", "\n", "\n", "\n",
            LF,
            `${ESC}!\x38`,
            `#${
                order.order_type !== "Pick Up"
                    ? formatExternalId(order.external_id)
                    : order.order_no
            }\n`,
            `${ESC}!\x08`,
            alignLeft,
            "--------------------------\n",
            "Order Type: " + order.order_type + "\n",
            keetaOrderIdLine(order),
            customerInfoLine(order),
            order.notes != null && order.notes.length > 0
                ? `${highlightLine(`Notes: ${order.notes || "—"}`)}\n`
                : "",
            `Payment type: ${order.payment_type || "N/A"}\n`,
            "--------------------------\n",
            this.formatOrderItems(order.items, order.partsTotal, order.order_type),
            "--------------------------\n",
            `Total: ${totals.net} BHD\n`,
            `VAT: ${totals.vat} BHD\n`,
            `Grand TOTAL: ${totals.grand} BHD\n`,
            keetaCustomerLines(keetaFees),
            "--------------------------\n",
            "220026867000002\n",
            "Flat/Shop No. 0,\n",
            "Building 1284,\n",
            "Road/Street 114, HIDD\n",
            "Block 101, Bahrain\n",
            "\n", "\n", "\n", "\n",
            LF + LF + LF,
        ].join("");
    }

    async printOrder(order: Order): Promise<boolean> {
        if (!getThisTabletPrints()) {
            logger.warn("⚠️ Print skipped: this tablet is not the printing tablet");
            return false;
        }
        return this.writeOrder(order);
    }

    /** Prints one order even when this tablet's setting is OFF. true = written; false = failed. */
    async printOrderManually(order: Order): Promise<boolean> {
        this.manualPrintsInFlight += 1;
        try {
            return await this.writeOrder(order);
        } finally {
            this.manualPrintsInFlight -= 1;
            // Only a tablet that does not print gives the link back, and only once the last
            // overlapping manual print is done.
            if (this.manualPrintsInFlight === 0 && !getThisTabletPrints()) {
                this.releaseLink();
            }
        }
    }

    private async writeOrder(order: Order): Promise<boolean> {
        // The callers already decided this print may go ahead, so skip connect()'s gate.
        if (!(await this.ensureLiveLink())) {
            logger.warn("⚠️ Print skipped: printer unavailable");
            return false;
        }

        const text = this.formatOrderTicket(order, await loadKeetaReceiptFees(order));

        try {
            if (!this.isNativeBridgeAvailable()) {
                throw new Error("cordova bridge not available");
            }
            await new Promise<void>((resolve, reject) => {
                BluetoothSerial.write(
                    text,
                    () => {
                        logger.debug("🖨️ Printed successfully: ", text);
                        resolve();
                    },
                    (err) => {
                        logger.error("❌ Print failed:", err);
                        reject(err);
                    }
                );
            });
            return true;
        } catch (e) {
            logger.error("Write error:", e);
            return false;
        }
    }
}

const bluetoothPrinterService = new BluetoothPrinterService();
export default bluetoothPrinterService;
