import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { fetchMenuItems, reorderMenuItems } from "../../../../shared/api/menuAdmin";
import { describeError } from "../../_shared/utils/requestText";
import { hasErrorCode } from "../types";
import type { LoadStatus, MenuItemGroupSummaryTO, MenuItemGroupTO } from "../types";

export interface UseMenuItemsResult {
    /** The given category order, a category missing from it last, then position. */
    groups: MenuItemGroupSummaryTO[];
    status: LoadStatus;
    error: string | null;
    includeArchived: boolean;
    /** Reads the list again with archived groups shown or not; the rows on screen stay meanwhile. */
    setIncludeArchived: (on: boolean) => void;
    /** Idle: reads the list once. Any other state: nothing. Safe to call from an effect that runs twice. */
    ensureLoaded: () => void;
    /** Reads the list again; the rows already shown stay on screen meanwhile. */
    reload: () => Promise<void>;
    /** Rejects with the MenuAdminApiError of a refusal, for the caller to show. `groupIds` is every live group of the category, in the wanted order; a STALE_LIST refusal also reads the list again. */
    reorder: (category: string, groupIds: number[]) => Promise<void>;
    /** Puts a group the editor has just written into the list, so a save never needs a second read. */
    applySaved: (group: MenuItemGroupTO) => void;
}

function categoryRank(category: string, categoryOrder: readonly string[]): number {
    const index = categoryOrder.indexOf(category);
    return index === -1 ? categoryOrder.length : index;
}

// A stable sort, so groups the server gave equal positions keep the order it gave them.
function sortedGroups(rows: readonly MenuItemGroupSummaryTO[], categoryOrder: readonly string[]): MenuItemGroupSummaryTO[] {
    return [...rows].sort(
        (first, second) =>
            categoryRank(first.category, categoryOrder) - categoryRank(second.category, categoryOrder) || first.position - second.position
    );
}

/** A group as the list holds it: the summary fields only, without the recipes, descriptions and branch details. */
function toSummary(group: MenuItemGroupTO): MenuItemGroupSummaryTO {
    return {
        groupId: group.groupId,
        category: group.category,
        name: group.name,
        nameAr: group.nameAr,
        photo: group.photo,
        bestSeller: group.bestSeller,
        isNew: group.isNew,
        position: group.position,
        archived: group.archived,
        nameLocked: group.nameLocked,
        archivable: group.archivable,
        onKeeta: group.onKeeta,
        sizes: group.sizes.map(({ menuItemId, size, price, keetaPrice, cost }) => ({ menuItemId, size, price, keetaPrice, cost })),
        visibleBranchIds: [...group.visibleBranchIds],
    };
}

/**
 * The owner's menu items, every category read in one request (the chips filter on the client). Nothing is
 * requested until the section asks (`ensureLoaded`), so a closed card costs nothing. A write patches the list from
 * the server's answer, so an edit never needs a second read; the list is the server's, never the form's.
 * `categoryOrder` is the categories' exact names in the owner's order; the groups follow it, and follow a change to it.
 */
export function useMenuItems(categoryOrder: readonly string[]): UseMenuItemsResult {
    const { t } = useTranslation("menuAdmin");
    // Through a ref, so the actions below stay the same functions when the language changes.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    // As the server gave them; `groups` below is this list in the category order.
    const [rows, setRows] = useState<MenuItemGroupSummaryTO[]>([]);
    const [status, setStatus] = useState<LoadStatus>("idle");
    const [error, setError] = useState<string | null>(null);
    const [includeArchived, setIncludeArchivedState] = useState(false);
    // What the stable actions read: a write must know whether the list on screen shows archived groups.
    const includeArchivedRef = useRef(false);
    const mounted = useRef(true);
    const loadSequence = useRef(0);
    // A ref, not the status: an effect that runs twice (StrictMode) sees the same value both times.
    const requested = useRef(false);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const load = useCallback(async (withArchived: boolean): Promise<void> => {
        requested.current = true;
        // A slower answer to an earlier read (the switch flipped twice) must not overwrite the one awaited now.
        const sequence = ++loadSequence.current;
        setStatus("loading");
        setError(null);
        try {
            const read = await fetchMenuItems({ includeArchived: withArchived });
            if (!mounted.current || sequence !== loadSequence.current) return;
            setRows(read);
            setStatus("ready");
        } catch (failure) {
            if (!mounted.current || sequence !== loadSequence.current) return;
            // The rows already read stay: a failed refresh is no reason to empty the screen.
            setError(describeError(failure, requestFailed.current));
            setStatus("error");
        }
    }, []);

    const reload = useCallback((): Promise<void> => load(includeArchivedRef.current), [load]);

    const ensureLoaded = useCallback((): void => {
        if (requested.current) return;
        void load(includeArchivedRef.current);
    }, [load]);

    const setIncludeArchived = useCallback(
        (on: boolean): void => {
            if (on === includeArchivedRef.current) return;
            includeArchivedRef.current = on;
            setIncludeArchivedState(on);
            void load(on);
        },
        [load]
    );

    const reorder = useCallback(
        async (category: string, groupIds: number[]): Promise<void> => {
            try {
                const answer = await reorderMenuItems({ category, groupIds });
                // The answer is that category's groups; the others are not the order's to touch.
                if (mounted.current) setRows(prev => [...prev.filter(group => group.category !== category), ...answer]);
            } catch (failure) {
                // Another screen changed the category since it was read: show what is really there.
                if (hasErrorCode(failure, "STALE_LIST")) void reload();
                throw failure;
            }
        },
        [reload]
    );

    const applySaved = useCallback((saved: MenuItemGroupTO): void => {
        if (!mounted.current) return;
        const summary = toSummary(saved);
        const isSame = (row: MenuItemGroupSummaryTO): boolean => row.groupId === summary.groupId;
        setRows(prev => {
            // An archived group leaves a list that hides archived groups.
            if (summary.archived && !includeArchivedRef.current) return prev.filter(row => !isSame(row));
            return prev.some(isSame) ? prev.map(row => (isSame(row) ? summary : row)) : [...prev, summary];
        });
    }, []);

    const groups = useMemo(() => sortedGroups(rows, categoryOrder), [rows, categoryOrder]);

    // Handed to a prop, so a fresh object per render would re-render every consumer on every render.
    return useMemo(
        () => ({ groups, status, error, includeArchived, setIncludeArchived, ensureLoaded, reload, reorder, applySaved }),
        [groups, status, error, includeArchived, setIncludeArchived, ensureLoaded, reload, reorder, applySaved]
    );
}
