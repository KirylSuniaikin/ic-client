import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchItemModifiers, fetchModifierGroups, previewItemModifiersUpdate, updateItemModifiers } from "../../../../shared/api/modifierGroups";
import { describeError } from "../../_shared/utils/requestText";
import type { DryRunTO, ItemModifiersRequest, ItemModifiersTO, ModifierGroupSummaryTO } from "../modifierGroupTypes";
import type { LoadStatus } from "../types";

export interface UseItemModifiersResult {
    status: LoadStatus;
    error: string | null;
    /** null until the read answers; replaced by the answer of a save. */
    data: ItemModifiersTO | null;
    /** Reads again (Retry). */
    reload: () => Promise<void>;
    preview: (request: ItemModifiersRequest) => Promise<DryRunTO>;
    /** Writes, and keeps the server's answer as `data`. */
    save: (request: ItemModifiersRequest) => Promise<ItemModifiersTO>;
    /** The live groups, null until `ensureGroups` has been asked. Read once. */
    groups: ModifierGroupSummaryTO[] | null;
    groupsError: string | null;
    /** The text of the last refused group read, for a caller that has just awaited `ensureGroups` and holds stale state. */
    lastGroupsFailure: () => string | null;
    /** Reads the groups once; resolves with them, or null when the read failed (`groupsError` says why). */
    ensureGroups: () => Promise<ModifierGroupSummaryTO[] | null>;
    /** Reads the groups again, after one was made; the old list stays meanwhile. */
    reloadGroups: () => Promise<ModifierGroupSummaryTO[] | null>;
}

/**
 * One item's modifier setup (`GET /items/{id}`, no branch: availability is a branch concern). Reads once per mount,
 * which is once per opening because the sheet mounts its body only while open.
 */
export function useItemModifiers(itemGroupId: number): UseItemModifiersResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the actions below stay the same functions when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const [data, setData] = useState<ItemModifiersTO | null>(null);
    const [status, setStatus] = useState<LoadStatus>("idle");
    const [error, setError] = useState<string | null>(null);
    const [groups, setGroups] = useState<ModifierGroupSummaryTO[] | null>(null);
    const [groupsError, setGroupsError] = useState<string | null>(null);
    const mounted = useRef(true);
    const loadSequence = useRef(0);
    // A ref, not the status: an effect that runs twice (StrictMode) sees the same value both times.
    const requestedFor = useRef<number | null>(null);
    const groupsFailure = useRef<string | null>(null);
    const groupsRead = useRef<Promise<ModifierGroupSummaryTO[] | null> | null>(null);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const load = useCallback(async (): Promise<void> => {
        requestedFor.current = itemGroupId;
        const sequence = ++loadSequence.current;
        setStatus("loading");
        setError(null);
        try {
            const answer = await fetchItemModifiers(itemGroupId);
            if (!mounted.current || sequence !== loadSequence.current) return;
            setData(answer);
            setStatus("ready");
        } catch (failure) {
            if (!mounted.current || sequence !== loadSequence.current) return;
            setError(describeError(failure, requestFailed.current));
            setStatus("error");
        }
    }, [itemGroupId]);

    useEffect(() => {
        if (requestedFor.current === itemGroupId) return;
        void load();
    }, [itemGroupId, load]);

    const preview = useCallback((request: ItemModifiersRequest): Promise<DryRunTO> => previewItemModifiersUpdate(itemGroupId, request), [itemGroupId]);

    const save = useCallback(
        async (request: ItemModifiersRequest): Promise<ItemModifiersTO> => {
            const answer = await updateItemModifiers(itemGroupId, request);
            if (mounted.current) setData(answer);
            return answer;
        },
        [itemGroupId]
    );

    const ensureGroups = useCallback((): Promise<ModifierGroupSummaryTO[] | null> => {
        if (groupsRead.current !== null) return groupsRead.current;
        setGroupsError(null);
        groupsFailure.current = null;
        const read = fetchModifierGroups(false).then(
            answer => {
                if (mounted.current) setGroups(answer);
                return answer;
            },
            (failure: unknown) => {
                // A failed read may be asked again.
                groupsRead.current = null;
                groupsFailure.current = describeError(failure, requestFailed.current);
                if (mounted.current) setGroupsError(groupsFailure.current);
                return null;
            }
        );
        groupsRead.current = read;
        return read;
    }, []);

    const reloadGroups = useCallback((): Promise<ModifierGroupSummaryTO[] | null> => {
        groupsRead.current = null;
        return ensureGroups();
    }, [ensureGroups]);

    const lastGroupsFailure = useCallback((): string | null => groupsFailure.current, []);

    return useMemo(
        () => ({ status, error, data, reload: load, preview, save, groups, groupsError, lastGroupsFailure, ensureGroups, reloadGroups }),
        [status, error, data, load, preview, save, groups, groupsError, lastGroupsFailure, ensureGroups, reloadGroups]
    );
}
