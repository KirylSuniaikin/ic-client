import { useCallback, useEffect, useRef, useState } from "react";
import { useKeetaOrderFeedContext } from "../orders/KeetaOrderFeedContext";
import { noticeFor } from "./keetaNotices";
import type { KeetaNotice } from "./keetaNotices";

export interface ShownKeetaNotice extends KeetaNotice {
    /** Tells two showings of the same notice apart: a closed notice may come again. */
    id: number;
}

export interface UseKeetaOrderNoticesResult {
    /** Newest first. */
    notices: ShownKeetaNotice[];
    dismiss: (id: number) => void;
}

/**
 * The notices staff are reading: one for each push of the Keeta feed that earns one, until it is closed or
 * (for the kinds that do not stay) times out. A push that says what a notice still shown already says adds
 * nothing. They belong to the page, not to an order, so a notice outlives the card it is about.
 */
export function useKeetaOrderNotices(): UseKeetaOrderNoticesResult {
    const { onPush } = useKeetaOrderFeedContext();
    const [notices, setNotices] = useState<ShownKeetaNotice[]>([]);
    const lastId = useRef(0);

    useEffect(
        () =>
            onPush(push => {
                const notice = noticeFor(push);
                if (notice === null) return;
                lastId.current += 1;
                const shown: ShownKeetaNotice = { ...notice, id: lastId.current };
                setNotices(current => (current.some(held => held.key === shown.key) ? current : [shown, ...current]));
            }),
        [onPush]
    );

    const dismiss = useCallback((id: number): void => {
        setNotices(current => current.filter(held => held.id !== id));
    }, []);

    return { notices, dismiss };
}
