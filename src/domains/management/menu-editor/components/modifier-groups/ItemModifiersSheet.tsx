import * as React from "react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Alert, Autocomplete, Box, Button, CircularProgress, IconButton, TextField, Typography } from "@mui/material";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { useTranslation } from "react-i18next";
import { AdminSegmentedControl } from "../../../_shared/components/AdminSegmentedControl";
import type { AdminSegmentOption } from "../../../_shared/components/AdminSegmentedControl";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import { DragHandle } from "../../../_shared/components/DragHandle";
import ResponsiveSheet, { SHEET_MENU_PROPS } from "../../../_shared/components/ResponsiveSheet";
import { SheetFooter } from "../../../_shared/components/SheetFooter";
import { ADMIN_PILL_BUTTON_SX, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import { useSortableList } from "../../../_shared/hooks/useSortableList";
import { describeError } from "../../../_shared/utils/requestText";
import InfoHint from "../../../statistics/components/business/InfoHint";
import { useMenuNotice } from "../../context/MenuNoticeContext";
import { useDryRunConfirm } from "../../hooks/useDryRunConfirm";
import { useItemModifiers } from "../../hooks/useItemModifiers";
import type { UseItemModifiersResult } from "../../hooks/useItemModifiers";
import type { ItemModifiersTO, ModifierGroupSummaryTO, ResolvedGroupTO } from "../../modifierGroupTypes";
import {
    addItemGroup,
    applyPriorityChanges,
    blankGroupOverride,
    draftFromItemModifiers,
    findGroupOverride,
    hasItemGroupErrors,
    itemDraftHasErrors,
    itemGroupErrors,
    movedGroupId,
    removeItemGroup,
    reorderPriorities,
    resetAll,
    resetGroup,
    sameItemDraft,
    toItemModifiersRequest,
    updateGroupOverride,
} from "../../utils/itemOverrideDraft";
import type { GroupOverrideDraft, ItemModifiersDraft } from "../../utils/itemOverrideDraft";
import { sizeLabelKey } from "../../utils/menuLabels";
import { sizeKey } from "../../utils/menuRules";
import type { SizeKey } from "../../utils/menuRules";
import { DiscardSheet } from "./DiscardSheet";
import { ItemGroupOverrideCard } from "./ItemGroupOverrideCard";
import type { InheritedRule } from "./ItemGroupOverrideCard";
import { ItemGroupRow } from "./ItemGroupRow";
import { ROW_LIST_SX } from "./itemRowStyles";

/** What the item's list ends in: opens the group picker, starts or ends the reorder mode. */
const TEXT_BUTTON_SX = { ...ADMIN_PILL_BUTTON_SX, minHeight: 40, px: 1 } as const;

interface ItemModifiersSheetProps {
    open: boolean;
    itemGroupId: number;
    onClose: () => void;
    /** The server's answer to a save, for a list that marks customised items. */
    onSaved?: (saved: ItemModifiersTO) => void;
}

/** What one item changes on the modifier groups it inherits: order, on/off, min and max, options, and item-only groups. */
export function ItemModifiersSheet({ open, itemGroupId, onClose, onSaved }: ItemModifiersSheetProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    // The title is the item's name, which only the read inside the body knows.
    const [loaded, setLoaded] = useState<{ itemGroupId: number; name: string } | null>(null);
    const onLoaded = useCallback((name: string) => setLoaded({ itemGroupId, name }), [itemGroupId]);
    // The form puts its guarded close here, so Escape, a tap outside and the corner button all ask before discarding.
    const closeGuard = useRef<(() => void) | null>(null);
    const title = loaded !== null && loaded.itemGroupId === itemGroupId ? loaded.name : t("modifierGroups.itemSheet.title");
    return (
        <ResponsiveSheet open={open} onClose={() => (closeGuard.current ?? onClose)()} title={title} maxWidth={560} testId="menu-item-modifier-groups-sheet">
            {/* The sheet mounts its body only while open, so every opening reads the item afresh. */}
            <ItemModifiersBody itemGroupId={itemGroupId} onLoaded={onLoaded} onSaved={onSaved} onDone={onClose} closeGuard={closeGuard} />
        </ResponsiveSheet>
    );
}

interface BodyProps {
    itemGroupId: number;
    onLoaded: (name: string) => void;
    onSaved?: (saved: ItemModifiersTO) => void;
    onDone: () => void;
    closeGuard: React.MutableRefObject<(() => void) | null>;
}

function ItemModifiersBody({ itemGroupId, onLoaded, onSaved, onDone, closeGuard }: BodyProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const item = useItemModifiers(itemGroupId);
    const name = item.data === null ? null : item.data.name;
    useEffect(() => {
        if (name !== null) onLoaded(name);
    }, [name, onLoaded]);

    if (item.data === null) {
        return item.status === "error" ? (
            <Box>
                <Alert
                    severity="error"
                    sx={{ mb: 2 }}
                    action={
                        <Button color="inherit" size="small" onClick={() => void item.reload()} data-testid="item-modifiers-retry">
                            {t("common.retry")}
                        </Button>
                    }
                    data-testid="item-modifiers-error"
                >
                    {t("modifierGroups.itemSheet.loadFailed", { error: item.error ?? "" })}
                </Alert>
                <SheetFooter>
                    <Button variant="contained" disableElevation disabled sx={ADMIN_PRIMARY_BUTTON_SX} data-testid="item-modifiers-save">
                        {t("common.save")}
                    </Button>
                </SheetFooter>
            </Box>
        ) : (
            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                <CircularProgress size={28} />
            </Box>
        );
    }
    return <ItemForm data={item.data} item={item} onSaved={onSaved} onDone={onDone} closeGuard={closeGuard} />;
}

interface FormProps {
    data: ItemModifiersTO;
    item: UseItemModifiersResult;
    onSaved?: (saved: ItemModifiersTO) => void;
    onDone: () => void;
    closeGuard: React.MutableRefObject<(() => void) | null>;
}

function ItemForm({ data, item, onSaved, onDone, closeGuard }: FormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const notify = useMenuNotice();
    const confirm = useDryRunConfirm<ItemModifiersTO>();
    const [initial] = useState<ItemModifiersDraft>(() => draftFromItemModifiers(data));
    const [draft, setDraft] = useState<ItemModifiersDraft>(initial);
    const [discarding, setDiscarding] = useState(false);
    const [closePending, setClosePending] = useState(false);
    const [attempted, setAttempted] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const [confirmingReset, setConfirmingReset] = useState(false);
    /** The group whose changes are open; null shows the list. */
    const [openId, setOpenId] = useState<number | null>(null);
    const [reorderMode, setReorderMode] = useState(false);
    const [adding, setAdding] = useState(false);
    const rootRef = useRef<HTMLDivElement | null>(null);
    const backRef = useRef<HTMLButtonElement | null>(null);
    /** Where the list was left for a group's changes: its scroll position and that group. */
    const leftList = useRef<{ groupId: number; scrollTop: number } | null>(null);
    const [sizeValue, setSizeValue] = useState<SizeKey>(() => (data.sizes.length > 0 ? sizeKey(data.sizes[0].size) : "single"));
    const { groups: summaries, ensureGroups, lastGroupsFailure } = item;

    // The groups the item had before this form: a group stored with an override carries that override's values in the
    // resolved data, so its general rule has to come from the group list. The list also says which groups the item's
    // category attaches, which decides whether Remove takes a directly attached group off the item.
    const storedOverrides = useMemo(() => new Map(data.overrides.map(override => [override.groupId, override])), [data.overrides]);
    const needsGeneral = data.overrides.length > 0 || data.itemGroupIds.length > 0;
    useEffect(() => {
        if (needsGeneral) void ensureGroups();
    }, [needsGeneral, ensureGroups]);
    const generalById = useMemo(() => new Map((summaries ?? []).map(group => [group.id, group])), [summaries]);
    const categoryIdsOf = (list: ModifierGroupSummaryTO[] | null): Set<number> =>
        new Set((list ?? []).filter(group => group.attachments.some(attachment => attachment.target === "CATEGORY" && attachment.name === data.category)).map(group => group.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- categoryIdsOf only reads data.category
    const categoryGroupIds = useMemo(() => categoryIdsOf(summaries), [summaries, data.category]);

    const shownSize = data.sizes.find(entry => sizeKey(entry.size) === sizeValue) ?? data.sizes[0];
    // A group this form removes from the item is gone from it, unless its category attaches it too.
    const staysOnItem = (group: ResolvedGroupTO, categoryIds: Set<number> = categoryGroupIds): boolean =>
        group.source !== "ITEM" || draft.itemGroupIds.includes(group.groupId) || categoryIds.has(group.groupId);
    const everyResolvedId = useMemo(() => {
        const ids = new Set<number>();
        for (const entry of data.sizes) {
            for (const group of entry.groups) {
                if (group.source === "ITEM" && !draft.itemGroupIds.includes(group.groupId) && !categoryGroupIds.has(group.groupId)) continue;
                ids.add(group.groupId);
            }
        }
        return ids;
    }, [data.sizes, draft.itemGroupIds, categoryGroupIds]);

    // `general` defaults to the render-time list; a drag passes the list it just awaited, which may be newer.
    const inheritedPriority = (group: ResolvedGroupTO, general: Map<number, ModifierGroupSummaryTO> = generalById): number => {
        const stored = storedOverrides.get(group.groupId);
        return stored !== undefined && stored.priority !== null ? general.get(group.groupId)?.priority ?? group.priority : group.priority;
    };
    const effectivePriority = (group: ResolvedGroupTO, general: Map<number, ModifierGroupSummaryTO> = generalById): number =>
        findGroupOverride(draft, group.groupId)?.priority ?? inheritedPriority(group, general);

    const inheritedRule = (group: ResolvedGroupTO): InheritedRule => {
        const stored = storedOverrides.get(group.groupId);
        const general = generalById.get(group.groupId);
        if (stored !== undefined && general !== undefined) return { min: general.min, max: general.max };
        return { min: group.min, max: group.max };
    };

    // Overrides are the item's, so they hold for every size; the list shows one size's groups at a time.
    const shownGroups = useMemo(() => {
        const visible = (shownSize?.groups ?? []).filter(group => staysOnItem(group));
        return visible
            .map((group, index) => ({ group, index }))
            .sort((a, b) => effectivePriority(a.group) - effectivePriority(b.group) || a.index - b.index)
            // Removed from the item's own list but still attached through the category: it now comes from there.
            .map(entry => (entry.group.source === "ITEM" && !draft.itemGroupIds.includes(entry.group.groupId) ? { ...entry.group, source: "CATEGORY" as const } : entry.group));
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the priorities are read through draft, storedOverrides, generalById and categoryGroupIds
    }, [shownSize, draft, storedOverrides, generalById, categoryGroupIds]);

    const pending = draft.itemGroupIds.filter(id => !everyResolvedId.has(id));

    const removeGroup = async (groupId: number): Promise<void> => {
        setActionError(null);
        // Whether the category also attaches the group needs the group list.
        const list = await ensureGroups();
        if (list === null) {
            setActionError(lastGroupsFailure() ?? t("common.requestFailed"));
            return;
        }
        const stillAttached = list.some(group => group.id === groupId && group.attachments.some(attachment => attachment.target === "CATEGORY" && attachment.name === data.category));
        setDraft(prev => removeItemGroup(prev, groupId, stillAttached));
        if (!stillAttached) setOpenId(null);
    };

    // Every group the item has at any size, once, for a renumber that must hold on the sizes not on screen.
    const itemGroups = (categoryIds: Set<number>): Map<number, ResolvedGroupTO> => {
        const all = new Map<number, ResolvedGroupTO>();
        for (const entry of data.sizes) for (const group of entry.groups) if (staysOnItem(group, categoryIds) &&!all.has(group.groupId)) all.set(group.groupId, group);
        return all;
    };

    const order = useSortableList({
        items: shownGroups,
        getId: group => group.groupId,
        onReorder: async ids => {
            setActionError(null);
            const before = shownGroups.map(group => group.groupId);
            const moved = movedGroupId(before, ids);
            if (moved === null) return;
            // A group the item already overrides needs the general list to know what it inherits.
            // Read the awaited list, not the render's: the read may have finished after this callback's render.
            const list = needsGeneral ? await ensureGroups() : summaries;
            if (needsGeneral && list === null) throw new Error(lastGroupsFailure() ?? t("common.requestFailed"));
            const general = new Map((list ?? []).map(group => [group.id, group]));
            // The order is the item's, not the size's: a group the shown size lacks (Dough is M and L only) keeps its place
            // after the shown group it followed, so a renumber puts every group of the item in one distinct order.
            const byId = itemGroups(categoryIdsOf(list));
            const shownIds = new Set(ids);
            const oldFull = [...byId.values()]
                .map((group, index) => ({ group, index }))
                .sort((a, b) => effectivePriority(a.group, general) - effectivePriority(b.group, general) || a.index - b.index)
                .map(entry => entry.group.groupId);
            const leading: number[] = [];
            const after = new Map<number, number[]>();
            let anchor: number | null = null;
            for (const id of oldFull) {
                if (shownIds.has(id)) {
                    anchor = id;
                } else if (anchor === null) {
                    leading.push(id);
                } else {
                    after.set(anchor, [...(after.get(anchor) ?? []), id]);
                }
            }
            const fullOrder = [...leading, ...ids.flatMap(id => [id, ...(after.get(id) ?? [])])];
            const entries = fullOrder.flatMap(id => {
                const group = byId.get(id);
                return group === undefined ? [] : [{ groupId: id, priority: effectivePriority(group, general) }];
            });
            const inherited = new Map([...byId.values()].map(group => [group.groupId, inheritedPriority(group, general)]));
            setDraft(prev => applyPriorityChanges(prev, reorderPriorities(entries, moved, inherited)));
        },
        onError: failure => setActionError(describeError(failure, t("common.requestFailed"))),
        disabled: confirm.busy,
    });

    const rules = useMemo(() => {
        const map = new Map<number, InheritedRule>();
        for (const entry of data.sizes) for (const group of entry.groups) map.set(group.groupId, inheritedRule(group));
        return map;
        // eslint-disable-next-line react-hooks/exhaustive-deps -- inheritedRule reads storedOverrides and generalById
    }, [data.sizes, storedOverrides, generalById]);

    const candidates = useMemo(
        () => (summaries ?? []).filter((group: ModifierGroupSummaryTO) => group.kind === "CHOICE" && group.enabled && !group.archived && !everyResolvedId.has(group.id) && !draft.itemGroupIds.includes(group.id)),
        [summaries, everyResolvedId, draft.itemGroupIds]
    );

    const inheritedDefault = (optionId: number, resolvedDefault: boolean): boolean => {
        // A stored default override is only kept when it differs from the group's own value.
        for (const override of storedOverrides.values()) {
            const stored = override.options.find(option => option.optionId === optionId);
            if (stored !== undefined && stored.isDefault !== null) return !stored.isDefault;
        }
        return resolvedDefault;
    };

    const openGroup = openId === null ? null : shownGroups.find(group => group.groupId === openId) ?? null;
    const openGroupId = openGroup?.groupId ?? null;
    const openOverride = openGroupId === null ? null : findGroupOverride(draft, openGroupId);
    const scroller = (): Element | null => rootRef.current?.closest(".MuiDrawer-paper, .MuiDialog-paper") ?? null;

    // The list and a group's changes share one scrolling sheet: the changes start at their top, and Back returns to the row left.
    useLayoutEffect(() => {
        const paper = scroller();
        if (openGroupId !== null) {
            if (paper !== null) paper.scrollTop = 0;
            backRef.current?.focus({ preventScroll: true });
            return;
        }
        const left = leftList.current;
        if (left === null) return;
        leftList.current = null;
        if (paper !== null) paper.scrollTop = left.scrollTop;
        rootRef.current?.querySelector<HTMLElement>(`[data-testid="item-group-open-${left.groupId}"]`)?.focus({ preventScroll: true });
    }, [openGroupId]);

    // A refusal is shown at the top, while Save is pressed at the bottom of however long a list.
    useEffect(() => {
        if (confirm.error === null && actionError === null) return;
        const paper = scroller();
        if (paper !== null) paper.scrollTop = 0;
    }, [confirm.error, actionError]);

    const openDetails = (groupId: number): void => {
        if (openGroupId === null) leftList.current = { groupId, scrollTop: scroller()?.scrollTop ?? 0 };
        setAdding(false);
        setOpenId(groupId);
    };

    /** Opens the first group with a mistake, at a size that shows it: the list itself has no place for the message. */
    const showFirstError = (): void => {
        const errorsOf = (override: GroupOverrideDraft) => itemGroupErrors(override, rules.get(override.groupId) ?? null);
        const bad = draft.overrides.find(override => hasItemGroupErrors(errorsOf(override)));
        if (bad === undefined) return;
        const badOptions = Object.entries(errorsOf(bad).options)
            .filter(([, option]) => option.sizeNeeded || option.priceNeeded || option.prices.some(row => row.price !== null || row.keetaPrice !== null))
            .map(([optionId]) => Number(optionId));
        const sizes = [...(shownSize === undefined ? [] : [shownSize]), ...data.sizes.filter(entry => entry !== shownSize)];
        const withGroup = sizes.filter(entry => entry.groups.some(group => group.groupId === bad.groupId));
        const target =
            withGroup.find(entry => entry.groups.some(group => group.groupId === bad.groupId && badOptions.every(id => group.options.some(option => option.optionId === id)))) ?? withGroup[0];
        if (target === undefined) {
            setActionError(t("validation.fixFields"));
            return;
        }
        setReorderMode(false);
        setSizeValue(sizeKey(target.size));
        openDetails(bad.groupId);
    };

    const update = (change: (prev: ItemModifiersDraft) => ItemModifiersDraft): void => setDraft(change);

    const submit = async (): Promise<void> => {
        if (confirm.busy) return;
        setAttempted(true);
        setActionError(null);
        if (itemDraftHasErrors(draft, rules)) {
            showFirstError();
            return;
        }
        const request = toItemModifiersRequest(draft);
        const saved = await confirm.run(
            () => item.preview(request),
            () => item.save(request)
        );
        if (saved === null) return;
        notify({ kind: "saved", name: saved.name, warnings: [] });
        onSaved?.(saved);
        onDone();
    };

    // A figure may reach the draft only on blur, so a close request commits the focused one first and decides on the
    // next render, when the comparison can see it.
    const requestClose = (): void => {
        if (confirm.busy) return;
        const focused = document.activeElement;
        if (focused instanceof HTMLInputElement && rootRef.current?.contains(focused)) focused.blur();
        setClosePending(true);
    };
    useEffect(() => {
        if (!closePending) return;
        setClosePending(false);
        if (sameItemDraft(initial, draft)) onDone();
        else setDiscarding(true);
    }, [closePending]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        closeGuard.current = requestClose;
        return () => {
            closeGuard.current = null;
        };
    });

    const warnings = useMemo(() => confirm.warnings.map(warning => warning.message), [confirm.warnings]);
    const sizeOptions = data.sizes.map((entry): AdminSegmentOption<SizeKey> => ({
        value: sizeKey(entry.size),
        label: t(sizeLabelKey(entry.size)),
        testId: `item-modifiers-size-${sizeKey(entry.size)}`,
    }));

    return (
        <Box ref={rootRef} sx={{ minWidth: 0 }} data-testid="menu-item-modifier-groups-form">
            {confirm.error !== null && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="item-modifiers-save-error">
                    {confirm.error}
                </Alert>
            )}
            {actionError !== null && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="item-modifiers-action-error">
                    {actionError}
                </Alert>
            )}

            {openGroup !== null ? (
                <ItemGroupOverrideCard
                    key={openGroup.groupId}
                    group={openGroup}
                    override={openOverride}
                    errors={itemGroupErrors(openOverride ?? blankGroupOverride(openGroup.groupId), rules.get(openGroup.groupId) ?? null)}
                    inherited={inheritedRule(openGroup)}
                    inheritedDefault={inheritedDefault}
                    item={data}
                    size={shownSize === undefined ? null : shownSize.size}
                    attempted={attempted}
                    removable={draft.itemGroupIds.includes(openGroup.groupId)}
                    disabled={confirm.busy}
                    backRef={backRef}
                    onBack={() => setOpenId(null)}
                    onUpdate={update}
                    onRemove={groupId => void removeGroup(groupId)}
                />
            ) : (
                <>
                    {data.sizes.length > 1 && (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
                            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                                <AdminSegmentedControl<SizeKey>
                                    fullWidth
                                    options={sizeOptions}
                                    value={shownSize === undefined ? null : sizeKey(shownSize.size)}
                                    onChange={setSizeValue}
                                    ariaLabel={t("modifierGroups.itemSheet.sizesLabel")}
                                />
                            </Box>
                            <InfoHint text={t("modifierGroups.itemSheet.sizesNote")} label={t("modifierGroups.itemSheet.sizesLabel")} />
                        </Box>
                    )}

                    <Box sx={ROW_LIST_SX}>
                        {shownGroups.length === 0 && pending.length === 0 && (
                            <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, px: 1.75, py: 2 }} data-testid="item-modifiers-empty">
                                {t("modifierGroups.itemSheet.noGroups")}
                            </Typography>
                        )}
                        {order.items.map(group => (
                            <Box key={group.groupId} ref={order.rowRef(group.groupId)} sx={{ minWidth: 0 }}>
                                <ItemGroupRow
                                    group={group}
                                    override={findGroupOverride(draft, group.groupId)}
                                    disabled={confirm.busy}
                                    handle={
                                        reorderMode ? (
                                            <DragHandle
                                                {...order.handleProps(group.groupId)}
                                                ariaLabel={t("common.dragHandle", { name: group.name })}
                                                testId={`item-group-handle-${group.groupId}`}
                                            />
                                        ) : null
                                    }
                                    onOpen={() => openDetails(group.groupId)}
                                    onVisible={visible => update(prev => updateGroupOverride(prev, group.groupId, current => ({ ...current, hidden: !visible })))}
                                />
                            </Box>
                        ))}
                        {pending.map(groupId => {
                            const name = generalById.get(groupId)?.name ?? String(groupId);
                            return (
                                <Box key={groupId} data-testid={`item-group-${groupId}`} sx={{ display: "flex", alignItems: "center", gap: 1, minHeight: 56, pl: 1.75, pr: 0.75, py: 0.5, minWidth: 0 }}>
                                    <Typography sx={{ flexGrow: 1, minWidth: 0, fontWeight: 700, color: ADMIN_TEXT, overflowWrap: "anywhere" }}>{name}</Typography>
                                    <IconButton
                                        onClick={() => void removeGroup(groupId)}
                                        disabled={confirm.busy}
                                        aria-label={t("modifierGroups.itemSheet.removeNamed", { name })}
                                        sx={{ width: 40, height: 40, flexShrink: 0, color: "error.main" }}
                                        data-testid={`item-group-remove-${groupId}`}
                                    >
                                        <DeleteOutlineRoundedIcon fontSize="small" />
                                    </IconButton>
                                </Box>
                            );
                        })}
                        {adding ? (
                            // Leaving the field folds it back into its row, unless it has a failed read to show.
                            <Box sx={{ p: 1 }} onBlur={() => item.groupsError === null && setAdding(false)}>
                                <Autocomplete<ModifierGroupSummaryTO, false, false, false>
                                    options={candidates}
                                    value={null}
                                    openOnFocus
                                    blurOnSelect
                                    autoHighlight
                                    disabled={confirm.busy}
                                    loading={summaries === null && item.groupsError === null}
                                    noOptionsText={t("modifierGroups.itemSheet.noMoreGroups")}
                                    onOpen={() => void ensureGroups()}
                                    getOptionLabel={group => group.name}
                                    isOptionEqualToValue={(option, value) => option.id === value.id}
                                    onChange={(_, group) => {
                                        if (group === null) return;
                                        setDraft(prev => addItemGroup(prev, group.id));
                                        setAdding(false);
                                    }}
                                    // A picker opened inside a sheet renders its list in a popper that defaults to BEHIND the sheet.
                                    slotProps={{ popper: { sx: SHEET_MENU_PROPS.sx } }}
                                    renderInput={params => (
                                        <TextField
                                            {...params}
                                            autoFocus
                                            placeholder={t("modifierGroups.itemSheet.addGroup")}
                                            error={item.groupsError !== null}
                                            helperText={item.groupsError ?? undefined}
                                            sx={{ ...ROUNDED_FIELD_SX, minWidth: 0 }}
                                            inputProps={{ ...params.inputProps, "aria-label": t("modifierGroups.itemSheet.addGroup"), "data-testid": "item-modifiers-add-group" }}
                                        />
                                    )}
                                />
                            </Box>
                        ) : (
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, minHeight: 56, px: 0.75 }}>
                                {reorderMode ? (
                                    <span />
                                ) : (
                                    <Button onClick={() => setAdding(true)} disabled={confirm.busy} sx={TEXT_BUTTON_SX} data-testid="item-modifiers-add-group-open">
                                        {`+ ${t("modifierGroups.itemSheet.addGroup")}`}
                                    </Button>
                                )}
                                {(reorderMode || shownGroups.length > 1) && (
                                    <Button onClick={() => setReorderMode(on => !on)} disabled={confirm.busy} sx={TEXT_BUTTON_SX} data-testid="item-modifiers-reorder">
                                        {reorderMode ? t("modifierGroups.itemSheet.reorderDone") : t("modifierGroups.itemSheet.reorder")}
                                    </Button>
                                )}
                            </Box>
                        )}
                    </Box>
                </>
            )}

            <SheetFooter
                summary={
                    openGroup !== null ? (
                        openOverride !== null && (
                            <Button
                                variant="outlined"
                                onClick={() => setDraft(prev => resetGroup(prev, openGroup.groupId))}
                                disabled={confirm.busy}
                                sx={{ ...ADMIN_PILL_BUTTON_SX, minHeight: 40 }}
                                data-testid={`item-group-reset-${openGroup.groupId}`}
                            >
                                {t("modifierGroups.itemSheet.resetGroup")}
                            </Button>
                        )
                    ) : (
                        draft.overrides.length > 0 && (
                            <Button variant="outlined" onClick={() => setConfirmingReset(true)} disabled={confirm.busy} sx={{ ...ADMIN_PILL_BUTTON_SX, minHeight: 40 }} data-testid="item-modifiers-reset-all">
                                {t("modifierGroups.itemSheet.resetAll")}
                            </Button>
                        )
                    )
                }
            >
                <Button
                    variant="contained"
                    disableElevation
                    onClick={() => void submit()}
                    disabled={confirm.busy}
                    startIcon={confirm.busy ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={{ ...ADMIN_PRIMARY_BUTTON_SX, minHeight: 40 }}
                    data-testid="item-modifiers-save"
                >
                    {t("common.save")}
                </Button>
            </SheetFooter>

            <ConfirmSheet
                open={confirm.open}
                title={t("modifierGroups.warn.title")}
                message={warnings.join(" ")}
                confirmLabel={t("modifierGroups.warn.confirm")}
                cancelLabel={t("modifierGroups.warn.back")}
                busy={confirm.busy}
                error={null}
                onConfirm={confirm.confirm}
                onCancel={confirm.cancel}
                testId="item-modifiers-warn-sheet"
            />
            <ConfirmSheet
                open={confirmingReset}
                title={t("modifierGroups.itemSheet.resetAllTitle")}
                message={t("modifierGroups.itemSheet.resetAllMessage")}
                confirmLabel={t("modifierGroups.itemSheet.resetAll")}
                cancelLabel={t("common.cancel")}
                busy={false}
                error={null}
                onConfirm={() => {
                    setDraft(prev => resetAll(prev));
                    setConfirmingReset(false);
                }}
                onCancel={() => setConfirmingReset(false)}
                testId="item-modifiers-reset-sheet"
            />
            <DiscardSheet open={discarding} onDiscard={onDone} onKeep={() => setDiscarding(false)} testId="item-modifiers-discard-sheet" />
        </Box>
    );
}
