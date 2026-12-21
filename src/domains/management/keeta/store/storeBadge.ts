// Assumed: a pause with no known time or name drops " at {time}" / " on {stamp}" and reads "a manager" instead of printing a blank; a shop with no name is "Shop {id}", as on the owner's Keeta screen.
import { formatBahrainClock } from "../../../../shared/utils/timeUtils";
import type { KeetaStoreActionResultTO, KeetaStoreStateTO } from "../types";
import { formatStamp } from "../utils/keetaFormat";

/** What a tap on the chip asks for: pausing a shop that takes orders, or resuming one that is paused. */
export type KeetaStoreAction = "pause" | "resume";

/** The chip's palette: the brand red, the success green, or a quiet grey. The component maps it to the theme. */
export type StoreBadgeColour = "brand" | "success" | "muted";

export interface StoreBadgeView {
    label: string;
    colour: StoreBadgeColour;
    outlined: boolean;
    action: KeetaStoreAction;
    tooltip: string | null;
}

export interface StoreConfirmCopy {
    title: string;
    message: string;
    confirmLabel: string;
}

const PLATFORM_OVERRIDE_TOOLTIP =
    "Keeta stopped delivery orders itself, for example after an order was not accepted in time. Tap to resume.";

/** What the manager reads when a request fails with nothing better to say, and for an answer nobody planned for. */
export const REQUEST_FAILED_TEXT = "Request failed";

function hasText(text: string | null | undefined): text is string {
    return typeof text === "string" && text.trim().length > 0;
}

/** The shop's name, or its id when Keeta gave it no name. */
function shopLabel(state: KeetaStoreStateTO): string {
    return hasText(state.shopName) ? state.shopName : `Shop ${state.shopId}`;
}

function pausedByLabel(state: KeetaStoreStateTO): string {
    return hasText(state.pausedBy) ? state.pausedBy : "a manager";
}

function pausedChipLabel(state: KeetaStoreStateTO): string {
    const at = formatBahrainClock(state.pausedAt);
    return `Keeta paused by ${pausedByLabel(state)}${at === null ? "" : ` at ${at}`}`;
}

/** The first rule that matches wins: our own pause is the one a manager can lift, so it is read before Keeta's block. */
function chipRule(state: KeetaStoreStateTO): StoreBadgeView {
    if (state.pausedByUs) {
        return { label: pausedChipLabel(state), colour: "brand", outlined: false, action: "resume", tooltip: null };
    }
    if (state.platformOverride) {
        return {
            label: "Keeta paused by Keeta (delivery blocked)",
            colour: "brand",
            outlined: true,
            // Keeta lifts its own pause (a missed order) on our reopen call; when it will not, the refusal is shown.
            action: "resume",
            tooltip: PLATFORM_OVERRIDE_TOOLTIP,
        };
    }
    if (state.keetaOpen === true) {
        return { label: "Keeta open", colour: "success", outlined: false, action: "pause", tooltip: null };
    }
    if (state.keetaOpen === false) {
        return { label: "Keeta closed", colour: "muted", outlined: false, action: "pause", tooltip: null };
    }
    return { label: "Keeta status unknown", colour: "muted", outlined: false, action: "pause", tooltip: null };
}

/**
 * How one shop is shown in the top bar and what a tap on it does.
 *
 * @param showShopName true when the branch has more than one shop, so the chips tell which is which
 */
export function describeStoreBadge(state: KeetaStoreStateTO, showShopName: boolean = false): StoreBadgeView {
    const view = chipRule(state);
    return showShopName ? { ...view, label: `${shopLabel(state)}: ${view.label}` } : view;
}

/** The top-bar pill's colour: green while Keeta takes orders, red for every other state. */
export type StorePillTone = "open" | "stopped";

/** Green only when Keeta is taking orders; every other state (paused by us, blocked by Keeta, closed, unknown) is red (O7). */
export function storePillTone(state: KeetaStoreStateTO): StorePillTone {
    return describeStoreBadge(state).colour === "success" ? "open" : "stopped";
}

function pausedNote(state: KeetaStoreStateTO): string {
    if (!state.pausedByUs) {
        return " Keeta paused it itself, for example after an order was not accepted in time.";
    }
    const stamp = formatStamp(state.pausedAt);
    return ` Paused by ${pausedByLabel(state)}${stamp === null ? "" : ` on ${stamp}`}.`;
}

/**
 * The question the confirm sheet asks before the action goes to Keeta. A resume also says who paused the
 * shop and when, so a manager does not lift somebody else's pause without knowing it.
 */
export function storeConfirmCopy(action: KeetaStoreAction, state: KeetaStoreStateTO): StoreConfirmCopy {
    const shop = shopLabel(state);
    if (action === "pause") {
        return {
            title: "Pause Keeta orders?",
            message: `Keeta stops sending new orders to ${shop} until a manager resumes it.`,
            confirmLabel: "Pause Keeta",
        };
    }
    return {
        title: "Resume Keeta orders?",
        message: `Keeta starts sending new orders to ${shop} again.${pausedNote(state)}`,
        confirmLabel: "Resume Keeta",
    };
}

/** ": Keeta's words (code N)", each part only when Keeta gave it. */
function detailOf(result: KeetaStoreActionResultTO): string {
    const message = hasText(result.keetaMessage) ? `: ${result.keetaMessage}` : "";
    const code = typeof result.keetaCode === "number" ? ` (code ${result.keetaCode})` : "";
    return message + code;
}

/**
 * What to tell the manager about the answer to a pause or a resume; null when it worked and there is nothing
 * to say.
 */
export function describeStoreActionResult(result: KeetaStoreActionResultTO): string | null {
    switch (result.outcome) {
        case "PAUSED":
        case "RESUMED":
            return null;
        case "BUSY":
            return "Another pause or resume is running. Try again in a moment.";
        case "DISABLED":
            return "The Keeta integration is switched off.";
        case "NO_ACTIVE_TOKEN":
            return "Keeta is not connected. Ask the owner to reconnect it.";
        case "SHOP_NOT_FOUND":
        case "SHOP_REMOVED":
        case "SHOP_NOT_MAPPED":
            return "This Keeta shop is no longer linked to the branch.";
        case "KEETA_REJECTED":
            return `Keeta refused${detailOf(result)}`;
        case "KEETA_UNREACHABLE":
            return "Keeta could not be reached. Try again.";
        default:
            // An outcome a newer backend added: the manager still learns that nothing went through.
            return REQUEST_FAILED_TEXT;
    }
}
