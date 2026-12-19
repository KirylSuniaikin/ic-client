import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { describeError } from "../../_shared/utils/requestText";
import type { WarningTO } from "../types";

export interface DryRunConfirmState<T> {
    /**
     * Runs the preview. No warnings: commits straight away. Warnings: opens the confirm and waits for `confirm` or `cancel`.
     * Resolves with the commit's answer, or null when the owner cancelled or the preview or the commit failed (`error` says why).
     * Ignored (null) while another run is busy or waiting.
     */
    run: (preview: () => Promise<{ warnings: WarningTO[] }>, commit: () => Promise<T>) => Promise<T | null>;
    /** Empty while no confirm is open. */
    warnings: WarningTO[];
    open: boolean;
    /** A preview or a commit is in flight. */
    busy: boolean;
    /** The refusal of the newest run, for the form or the confirm sheet. */
    error: string | null;
    confirm: () => void;
    cancel: () => void;
}

interface Waiting<T> {
    commit: () => Promise<T>;
    resolve: (answer: T | null) => void;
}

const NO_WARNINGS: WarningTO[] = [];

/**
 * "Check what a write would do, and ask first when it would hurt." Knows nothing of what is being written: the caller
 * passes the preview and the commit, and renders the confirm sheet from `open`, `warnings`, `busy` and `error`.
 */
export function useDryRunConfirm<T>(): DryRunConfirmState<T> {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the actions below stay the same functions when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [warnings, setWarnings] = useState<WarningTO[]>(NO_WARNINGS);
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Refs too: a second click lands before the state above has rendered.
    const busyRef = useRef(false);
    const waiting = useRef<Waiting<T> | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            // Whoever awaits the run must not hang on a sheet that is gone.
            waiting.current?.resolve(null);
            waiting.current = null;
        };
    }, []);

    const setWorking = useCallback((on: boolean): void => {
        busyRef.current = on;
        if (mounted.current) setBusy(on);
    }, []);

    const fail = useCallback(
        (failure: unknown): void => {
            if (mounted.current) setError(describeError(failure, requestFailed.current));
        },
        []
    );

    const run = useCallback(
        async (preview: () => Promise<{ warnings: WarningTO[] }>, commit: () => Promise<T>): Promise<T | null> => {
            if (busyRef.current || waiting.current !== null) return null;
            setWorking(true);
            setError(null);
            try {
                const answer = await preview();
                if (!mounted.current) return null;
                if (answer.warnings.length === 0) {
                    const saved = await commit();
                    setWorking(false);
                    return saved;
                }
                return await new Promise<T | null>(resolve => {
                    waiting.current = { commit, resolve };
                    setWarnings(answer.warnings);
                    setOpen(true);
                    setWorking(false);
                });
            } catch (failure) {
                fail(failure);
                setWorking(false);
                return null;
            }
        },
        [fail, setWorking]
    );

    const close = useCallback((): Waiting<T> | null => {
        const pending = waiting.current;
        waiting.current = null;
        if (mounted.current) {
            setOpen(false);
            setWarnings(NO_WARNINGS);
        }
        return pending;
    }, []);

    const confirm = useCallback((): void => {
        const pending = waiting.current;
        if (pending === null || busyRef.current) return;
        setWorking(true);
        setError(null);
        pending.commit().then(
            saved => {
                close();
                setWorking(false);
                pending.resolve(saved);
            },
            (failure: unknown) => {
                // The sheet closes and the form shows the refusal, with the draft intact.
                close();
                fail(failure);
                setWorking(false);
                pending.resolve(null);
            }
        );
    }, [close, fail, setWorking]);

    const cancel = useCallback((): void => {
        if (busyRef.current) return;
        close()?.resolve(null);
    }, [close]);

    return useMemo(
        () => ({ run, warnings, open, busy, error, confirm, cancel }),
        [run, warnings, open, busy, error, confirm, cancel]
    );
}
