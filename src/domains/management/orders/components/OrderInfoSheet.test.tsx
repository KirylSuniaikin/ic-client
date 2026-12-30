import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import "../../../../shared/i18n";
import type { Order, OrderHistoryDetails, OrderItem, OrderVersion } from "../../../order/types";
import { KeetaOrderFeedContext } from "../../keeta/orders/KeetaOrderFeedContext";
import {
    makeKeetaOrderFeed,
    makeKeetaOrderPush,
    makeKeetaOrderState,
    makeKeetaPushEmitter,
} from "../../keeta/orders/keetaOrderFixtures.testutil";

jest.mock("../../../../shared/api/public");
jest.mock("../../../../shared/api/keetaOrders");

import { getOrderHistoryDetails } from "../../../../shared/api/public";
import { fetchKeetaOrder } from "../../../../shared/api/keetaOrders";
import { OrderInfoSheet } from "./OrderInfoSheet";

const mockGetDetails = jest.mocked(getOrderHistoryDetails);
const mockFetchKeetaOrder = jest.mocked(fetchKeetaOrder);

function makeItem(overrides: Partial<OrderItem> = {}): OrderItem {
    return {
        name: "Margherita",
        category: "Pizzas",
        size: "M",
        quantity: 1,
        amount: 3.2,
        description: "",
        ...overrides,
    };
}

const MARGHERITA = makeItem();
const PEPPERONI = makeItem({ name: "Pepperoni", size: "L", quantity: 2, amount: 2.7 });
const COLA = makeItem({ name: "Cola", category: "Beverages", size: "", amount: 0.8 });

function makeOrder(overrides: Partial<Order> = {}): Order {
    return {
        id: "10004523",
        order_no: 5859,
        tel: "97333123456",
        customer_name: "Ahmed",
        delivery_method: "Pick Up",
        payment_type: "Card",
        address: "",
        notes: "No onions",
        items: [MARGHERITA, PEPPERONI],
        amount_paid: 8.6,
        order_type: "Pick Up",
        external_id: null,
        phone_number: "97333123456",
        order_created: "2026-12-29T19:42:36",
        order_created_at: "2026-12-29T19:42:36",
        status: "Picked Up",
        isPaid: true,
        branch_id: "branch-1",
        ...overrides,
    };
}

function makeVersion(overrides: Partial<OrderVersion> = {}): OrderVersion {
    return {
        id: 1,
        version_no: 1,
        created_at: "2026-12-29T19:42:36",
        edited_by: null,
        total: 9.4,
        payment_type: "Card",
        items: [MARGHERITA, PEPPERONI, COLA],
        ...overrides,
    };
}

const NO_DETAILS: OrderHistoryDetails = { courier_name: null, delivery_address: null, versions: [] };

const EDITED: OrderHistoryDetails = {
    courier_name: null,
    delivery_address: null,
    versions: [
        makeVersion({
            id: 2, version_no: 2, created_at: "2026-12-29T19:47:10", edited_by: "Yousif", total: 8.6,
            items: [MARGHERITA, PEPPERONI],
        }),
        makeVersion(),
    ],
};

function stubMatchMedia(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches,
            media: query,
            onchange: null,
            addListener: (): void => {},
            removeListener: (): void => {},
            addEventListener: (): void => {},
            removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

function renderSheet(order: Order, orderNumber = "5859"): { onClose: ReturnType<typeof jest.fn> } {
    const onClose = jest.fn();
    render(<OrderInfoSheet order={order} orderNumber={orderNumber} onClose={onClose} />);
    return { onClose };
}

/** The value printed beside a label, or null when the row is not there. */
function valueOf(label: string): string | null {
    const term = within(screen.getByTestId("order-info-sheet")).queryByText(label, { selector: "dt" });
    return term?.nextElementSibling?.textContent ?? null;
}

describe("OrderInfoSheet", () => {
    beforeEach(() => {
        mockGetDetails.mockReset();
        mockFetchKeetaOrder.mockReset();
        mockGetDetails.mockResolvedValue(NO_DETAILS);
    });

    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    describe("presentation", () => {
        it("is titled with the number the card shows", async () => {
            renderSheet(makeOrder(), "5859");

            expect(await screen.findByText("Order #5859")).toBeTruthy();
        });

        // What production sends: the history endpoint's id is a JSON number, whatever the Order type says.
        it("opens for an order whose id arrives as a number", async () => {
            // Cast needed: the type declares a string, and the crash this guards against came from the real number.
            renderSheet({ ...makeOrder(), id: 10004523 as unknown as string });

            expect(await screen.findByText("10004523")).toBeTruthy();
        });

        it("opens as a centred dialog on a PC", async () => {
            stubMatchMedia(false);

            renderSheet(makeOrder());

            await screen.findByTestId("order-version-created-only");
            expect(document.querySelector(".MuiDialog-root")).toBeTruthy();
            expect(document.querySelector(".MuiDrawer-root")).toBeNull();
        });

        it("opens as a bottom sheet on a phone", async () => {
            stubMatchMedia(true);

            renderSheet(makeOrder());

            await screen.findByTestId("order-version-created-only");
            expect(document.querySelector(".MuiDrawer-root")).toBeTruthy();
            expect(document.querySelector(".MuiDialog-root")).toBeNull();
        });

        it("closes from the close button", async () => {
            const { onClose } = renderSheet(makeOrder());
            await screen.findByTestId("order-version-created-only");

            fireEvent.click(screen.getByLabelText("Close"));

            expect(onClose).toHaveBeenCalledTimes(1);
        });
    });

    describe("rows", () => {
        it("shows what is stored about a pick-up order, timestamps to the second", async () => {
            renderSheet(makeOrder({ source: "MOBILE", ready_at: "2026-12-29T19:58:02" }));
            await screen.findByTestId("order-version-created-only");

            expect(valueOf("Source")).toBe("Mobile app");
            expect(valueOf("Type")).toBe("Pick Up");
            expect(valueOf("Order id")).toBe("10004523");
            expect(valueOf("Customer")).toBe("Ahmed (97333123456)");
            expect(valueOf("Notes")).toBe("No onions");
            expect(valueOf("Created")).toBe("29 Dec 2026, 19:42:36");
            expect(valueOf("Ready")).toBe("29 Dec 2026, 19:58:02");
            expect(valueOf("Payment type")).toBe("Card");
            expect(valueOf("Paid")).toBe("Yes");
            expect(valueOf("Amount")).toBe("8.6");
        });

        it("leaves out every row the order has no value for", async () => {
            renderSheet(makeOrder({ notes: "", source: null }));
            await screen.findByTestId("order-version-created-only");

            for (const label of ["Source", "External id", "Notes", "Ready", "Courier", "Address",
                "Courier at kitchen", "Picked up", "Delivered", "Keeta status"]) {
                expect(valueOf(label)).toBeNull();
            }
        });

        it("says an unpaid order is not paid", async () => {
            renderSheet(makeOrder({ isPaid: false }));
            await screen.findByTestId("order-version-created-only");

            expect(valueOf("Paid")).toBe("No");
        });

        it("adds the courier, address and delivery times of a delivery order", async () => {
            mockGetDetails.mockResolvedValue({
                courier_name: "hassan", delivery_address: "Block 340, Road 4011, Building 12", versions: [],
            });

            renderSheet(makeOrder({
                order_type: "Delivery",
                courier_at_kitchen_at: "2026-12-29T19:59:00",
                in_transit_at: "2026-12-29T20:01:05",
                delivered_at: "2026-12-29T20:15:40",
            }));

            expect((await screen.findByTestId("order-info-courier")).textContent).toBe("hassan");
            expect(valueOf("Address")).toBe("Block 340, Road 4011, Building 12");
            expect(valueOf("Courier at kitchen")).toBe("29 Dec 2026, 19:59:00");
            expect(valueOf("Picked up")).toBe("29 Dec 2026, 20:01:05");
            expect(valueOf("Delivered")).toBe("29 Dec 2026, 20:15:40");
        });

        it("shows a Keeta order's own id, its name with the stored phone, and its Keeta status", async () => {
            const { onPush, emit } = makeKeetaPushEmitter();
            mockFetchKeetaOrder.mockResolvedValue(makeKeetaOrderState());
            render(
                <KeetaOrderFeedContext.Provider value={makeKeetaOrderFeed({ onPush })}>
                    <OrderInfoSheet
                        order={makeOrder({ order_type: "Keeta", external_id: "756823555555859", source: "KEETA" })}
                        orderNumber="5859"
                        onClose={jest.fn()}
                    />
                </KeetaOrderFeedContext.Provider>
            );
            await screen.findByTestId("order-version-created-only");

            expect(valueOf("Source")).toBe("Keeta");
            expect(valueOf("Keeta id")).toBe("756823555555859");
            expect(valueOf("Customer")).toBe("Ahmed (97333123456)");
            expect(valueOf("Keeta status")).toBe("Picked Up");

            act(() => emit(makeKeetaOrderPush({
                event: "DELIVERED", state: makeKeetaOrderState({ orderId: 10004523, state: "DELIVERED" }),
            })));
            expect(valueOf("Keeta status")).toBe("Delivered");
        });
    });

    describe("items", () => {
        it("lists the order's items the way the card does", async () => {
            renderSheet(makeOrder({ items: [makeItem({ description: "+(Extra cheese)" }), PEPPERONI] }));
            await screen.findByTestId("order-version-created-only");

            const items = screen.getByTestId("order-info-items");
            expect(items.textContent).toContain("1x Margherita(M)");
            expect(items.textContent).toContain("2x Pepperoni(L)");
            expect(items.textContent).toContain("Extra cheese");
        });
    });

    describe("fees", () => {
        it("loads Keeta's fees for a Keeta order and lists them", async () => {
            mockFetchKeetaOrder.mockResolvedValue(makeKeetaOrderState({
                fees: {
                    productPrice: "9.600", discounts: "1.000", customerPaid: "8.600",
                    merchantProductPrice: "9.600", commission: "1.920", activityFee: null, payout: "6.380",
                },
            }));

            renderSheet(makeOrder({ order_type: "Keeta", external_id: "756823555555859" }));

            expect((await screen.findByTestId("keeta-fee-payout")).textContent).toBe("BD 6.380");
            expect(valueOf("Keeta commission")).toBe("BD 1.920");
            expect(screen.queryByTestId("keeta-fee-activityFee")).toBeNull();
            expect(mockFetchKeetaOrder).toHaveBeenCalledWith(10004523);
        });

        it("asks Keeta for nothing when the order is not a Keeta order", async () => {
            renderSheet(makeOrder());
            await screen.findByTestId("order-version-created-only");

            expect(mockFetchKeetaOrder).not.toHaveBeenCalled();
            expect(screen.queryByTestId("keeta-fees")).toBeNull();
        });
    });

    describe("versions", () => {
        it("asks for the order's details once, by our order id", async () => {
            renderSheet(makeOrder());
            await screen.findByTestId("order-version-created-only");

            expect(mockGetDetails).toHaveBeenCalledTimes(1);
            expect(mockGetDetails).toHaveBeenCalledWith("10004523");
        });

        it("shows only Created, with the created time and current total, when nothing is stored", async () => {
            renderSheet(makeOrder());

            const row = await screen.findByTestId("order-version-created-only");
            expect(row.textContent).toBe("Created · 8.60");
            expect(row.previousElementSibling?.textContent).toBe("29 Dec 2026, 19:42:36");
            expect(screen.queryByTestId("order-version-1")).toBeNull();
        });

        it("lists the versions newest first, with who edited, the total and what changed", async () => {
            mockGetDetails.mockResolvedValue(EDITED);

            renderSheet(makeOrder());

            const edited = await screen.findByTestId("order-version-2");
            const original = screen.getByTestId("order-version-1");
            expect(edited.compareDocumentPosition(original) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
            expect(edited.textContent).toContain("29 Dec 2026, 19:47:10");
            expect(edited.textContent).toContain("Edited by Yousif · 8.60");
            expect(edited.textContent).toContain("Removed 1x Cola · 9.40 → 8.60");
            expect(original.textContent).toBe("29 Dec 2026, 19:42:36Created · 9.40");
            expect(screen.queryByTestId("order-version-created-only")).toBeNull();
        });

        it("says Edited without a name when the edit had no staff member", async () => {
            mockGetDetails.mockResolvedValue({
                ...EDITED,
                versions: [{ ...EDITED.versions[0], edited_by: null }, EDITED.versions[1]],
            });

            renderSheet(makeOrder());

            expect((await screen.findByTestId("order-version-2")).textContent).toContain("Edited · 8.60");
        });

        it("shows a version's items when it is tapped, and hides them when tapped again", async () => {
            mockGetDetails.mockResolvedValue(EDITED);
            renderSheet(makeOrder());
            const original = await screen.findByTestId("order-version-1");
            expect(screen.queryByTestId("order-version-items-1")).toBeNull();

            fireEvent.click(within(original).getByRole("button"));

            const items = screen.getByTestId("order-version-items-1");
            expect(items.textContent).toContain("1x Cola");
            expect(items.textContent).toContain("2x Pepperoni(L)");
            expect(screen.queryByTestId("order-version-items-2")).toBeNull();

            fireEvent.click(within(original).getByRole("button"));
            expect(screen.queryByTestId("order-version-items-1")).toBeNull();
        });

        it("says so when the versions could not be loaded, and still shows the order", async () => {
            mockGetDetails.mockRejectedValue(new Error("Order details request failed: 500"));

            renderSheet(makeOrder());

            expect((await screen.findByTestId("order-versions-failed")).textContent).toBe("Versions could not be loaded");
            expect(valueOf("Created")).toBe("29 Dec 2026, 19:42:36");
            expect(screen.queryByTestId("order-version-created-only")).toBeNull();
        });
    });
});
