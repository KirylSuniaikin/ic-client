import { useRef, useState } from "react";
import { pauseKeetaShop, resumeKeetaShop } from "../../../../shared/api/keetaStore";
import type { KeetaStoreStateTO } from "../types";
import { describeError } from "../utils/keetaFormat";
import { REQUEST_FAILED_TEXT, describeStoreActionResult, describeStoreBadge, storeConfirmCopy } from "./storeBadge";
import type { KeetaStoreAction } from "./storeBadge";

/** Spread into `<KeetaConfirmSheet {...sheet} testId=… />`. */
export interface KeetaStoreSheetProps {
    open: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    busy: boolean;
    error: string | null;
    onConfirm: () => void;
    onCancel: () => void;
}

export interface UseKeetaStoreActionResult {
    /** Opens the confirm for the action describeStoreBadge(shop).action offers; clears an earlier error. */
    ask: (shop: KeetaStoreStateTO) => void;
    /** Null until the first ask; stays non-null (open=false) after close so the sheet keeps its words while it fades. */
    sheet: KeetaStoreSheetProps | null;
}

/** The question being asked. It outlives `open`, so the sheet keeps its words while it fades out. */
interface AskedState {
    open: boolean;
    action: KeetaStoreAction;
    shop: KeetaStoreStateTO;
}

/**
 * The pause/resume confirm for one Keeta shop, shared by the Status tab's card and the top-bar pill: asks,
 * sends the action Keeta's state offers, keeps the sheet open with the refusal or the failure, and on success
 * closes it and hands the caller the state Keeta's answer carried (null when it carried none).
 */
export function useKeetaStoreAction(onChanged: (state: KeetaStoreStateTO | null) => void): UseKeetaStoreActionResult {
    const [asked, setAsked] = useState<AskedState | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // A second tap can land before React re-renders with busy=true; the ref closes that gap.
    const sending = useRef(false);

    const ask = (shop: KeetaStoreStateTO): void => {
        setError(null);
        setAsked({ open: true, action: describeStoreBadge(shop).action, shop });
    };

    const close = (): void => setAsked(held => (held === null ? held : { ...held, open: false }));

    const confirm = async (): Promise<void> => {
        if (asked === null || sending.current) return;
        sending.current = true;
        setBusy(true);
        setError(null);
        try {
            const send = asked.action === "pause" ? pauseKeetaShop : resumeKeetaShop;
            const result = await send(asked.shop.shopId);
            const refusal = describeStoreActionResult(result);
            if (refusal !== null) {
                setError(refusal);
                return;
            }
            close();
            onChanged(result.state ?? null);
        } catch (failure) {
            setError(describeError(failure, REQUEST_FAILED_TEXT));
        } finally {
            sending.current = false;
            setBusy(false);
        }
    };

    if (asked === null) return { ask, sheet: null };

    const copy = storeConfirmCopy(asked.action, asked.shop);
    return {
        ask,
        sheet: {
            open: asked.open,
            title: copy.title,
            message: copy.message,
            confirmLabel: copy.confirmLabel,
            busy,
            error,
            onConfirm: () => void confirm(),
            onCancel: close,
        },
    };
}
