import type { MenuNoticeSeverity } from "../../menu-editor/context/MenuNoticeContext";
import type { KeetaBranchRefTO, KeetaShopPushTO, KeetaStatusChangeTO } from "../types";

export type StatusTranslate = (key: string, values?: Record<string, string>) => string;

export interface StatusChangeText {
    text: string;
    severity: MenuNoticeSeverity;
}

// The translator is named `t` and given whole keys, so the namespace test finds every key this file speaks.

function joinNames(branches: KeetaBranchRefTO[]): string {
    return branches.map(branch => branch.branchName ?? branch.branchId).join(", ");
}

function isFilled(text: string | null): text is string {
    return text !== null && text.trim().length > 0;
}

/** What a switch that every shop took says. */
function pushedSentence(change: KeetaStatusChangeTO, t: StatusTranslate): StatusChangeText {
    const entity = change.product ?? change.option;
    if (change.requiredGroup !== null) {
        const products = change.requiredGroup.products.map(product => product.displayName ?? product.code).join(", ");
        return { text: t("modifiers.status.toast.requiredGroup", { products }), severity: "warning" };
    }
    if (!change.enabled) return { text: t("modifiers.status.toast.soldOut"), severity: "success" };
    if (entity !== null && entity.keetaStatus === "SOLD_OUT") {
        if (entity.soldOutReason === "NOT_AVAILABLE_AT_BRANCH") {
            return {
                text: t("modifiers.status.toast.staysSoldOut", { branches: joinNames(entity.unavailableAt) }),
                severity: "warning",
            };
        }
        return { text: t("modifiers.status.toast.staysSoldOutRequiredGroup"), severity: "warning" };
    }
    return { text: t("modifiers.status.toast.onSale"), severity: "success" };
}

function whyNotChanged(shop: KeetaShopPushTO, t: StatusTranslate): string {
    switch (shop.outcome) {
        case "REFUSED":
            return isFilled(shop.keetaMessage)
                ? t("modifiers.status.toast.why.refused", { reason: shop.keetaMessage })
                : t("modifiers.status.toast.why.refusedBare");
        case "UNREACHABLE":
            return t("modifiers.status.toast.why.unreachable");
        case "BUSY":
            return t("modifiers.status.toast.why.busy");
        default:
            return t("modifiers.status.toast.why.notConnected");
    }
}

const NOT_CHANGED_SHOP_OUTCOMES: readonly string[] = ["BUSY", "NOT_CONNECTED", "REFUSED", "UNREACHABLE"];

function partialText(change: KeetaStatusChangeTO, t: StatusTranslate): StatusChangeText {
    const sentences = [pushedSentence(change, t).text];
    for (const shop of change.shops.filter(candidate => NOT_CHANGED_SHOP_OUTCOMES.includes(candidate.outcome))) {
        const name = shop.shopName ?? t("modifiers.status.toast.shop", { id: `${shop.shopId}` });
        sentences.push(t("modifiers.status.toast.notChangedOn", { shop: name, why: whyNotChanged(shop, t) }));
    }
    return { text: sentences.join(" "), severity: "warning" };
}

function failedText(change: KeetaStatusChangeTO, t: StatusTranslate): StatusChangeText {
    const refusing = change.shops.find(shop => shop.outcome === "REFUSED" || shop.outcome === "UNREACHABLE");
    if (refusing !== undefined && refusing.outcome === "REFUSED") {
        return {
            text: isFilled(refusing.keetaMessage)
                ? t("modifiers.status.toast.refused", { reason: refusing.keetaMessage })
                : t("modifiers.status.toast.refusedBare"),
            severity: "error",
        };
    }
    return { text: t("modifiers.status.toast.unreachable"), severity: "error" };
}

/**
 * The one sentence a switch answer is shown as, worded from the outcome and its fields. An outcome the web does not
 * know returns null, and the caller falls back to the backend's own `message`.
 */
export function describeStatusChange(change: KeetaStatusChangeTO, t: StatusTranslate): StatusChangeText | null {
    switch (change.outcome) {
        case "PUSHED":
            return pushedSentence(change, t);
        case "PARTIAL":
            return partialText(change, t);
        case "SAVED_NOT_PUSHED": {
            const saved = t("modifiers.status.toast.savedNotPushed");
            const text = change.requiredGroup === null ? saved : `${saved} ${pushedSentence(change, t).text}`;
            return { text, severity: "warning" };
        }
        case "BUSY":
            return { text: t("modifiers.status.toast.busy"), severity: "error" };
        case "NOT_CONNECTED":
            return { text: t("modifiers.status.toast.notConnected"), severity: "error" };
        case "FAILED":
            return failedText(change, t);
        default:
            return null;
    }
}
