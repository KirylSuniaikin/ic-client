import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchKeetaItemAvailableTime, setKeetaItemAvailableTime } from "../../../../shared/api/keeta";
import { describeError } from "../../_shared/utils/requestText";
import type { KeetaAvailableTimeTO, KeetaItemAvailableTimeTO } from "../../keeta/types";
import type { LoadStatus } from "../types";

export interface UseKeetaSellingTimeResult {
    /** "idle" when there is no group to read (a new item). */
    status: LoadStatus;
    value: KeetaItemAvailableTimeTO | null;
    error: string | null;
    retry: () => void;
    /** Rejects with the API error; on success `value` becomes the answer. */
    save: (availableTime: KeetaAvailableTimeTO | null) => Promise<KeetaItemAvailableTimeTO>;
}

/** Thrown by `save` when there is no stored group to write to; the card never offers Edit then. */
export class NoKeetaSellingTimeGroupError extends Error {
    constructor() {
        super("This item is not saved yet, so it has no Keeta selling time to set");
        this.name = "NoKeetaSellingTimeGroupError";
    }
}

/**
 * The Keeta selling time of one menu item group, read once when the editor opens it and again on Retry. It lives
 * apart from the item form, so neither its read nor its save touches the menu draft or the menu save.
 */
export function useKeetaSellingTime(groupId: number | null): UseKeetaSellingTimeResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the read is not repeated when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [status, setStatus] = useState<LoadStatus>(groupId === null ? "idle" : "loading");
    const [value, setValue] = useState<KeetaItemAvailableTimeTO | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const mounted = useRef(true);
    // The group and attempt last read, and the newest read's number: refs rather than a cancelled flag, so the
    // effect that StrictMode runs twice sends one request and the answer to it still lands.
    const readKey = useRef<string | null>(null);
    const sequence = useRef(0);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    useEffect(() => {
        if (groupId === null) return;
        const key = `${groupId}:${attempt}`;
        if (readKey.current === key) return;
        readKey.current = key;
        const mine = ++sequence.current;
        setStatus("loading");
        setError(null);
        void (async (): Promise<void> => {
            try {
                const answer = await fetchKeetaItemAvailableTime(groupId);
                if (!mounted.current || mine !== sequence.current) return;
                setValue(answer);
                setStatus("ready");
            } catch (failure) {
                if (!mounted.current || mine !== sequence.current) return;
                setError(describeError(failure, requestFailed.current));
                setStatus("error");
            }
        })();
    }, [groupId, attempt]);

    const retry = useCallback((): void => {
        setAttempt(previous => previous + 1);
    }, []);

    const save = useCallback(
        async (availableTime: KeetaAvailableTimeTO | null): Promise<KeetaItemAvailableTimeTO> => {
            if (groupId === null) throw new NoKeetaSellingTimeGroupError();
            const answer = await setKeetaItemAvailableTime(groupId, availableTime);
            if (mounted.current) setValue(answer);
            return answer;
        },
        [groupId]
    );

    return { status, value, error, retry, save };
}
