import * as React from "react";
import { useMemo, useState } from "react";
import { Alert, Autocomplete, Box, Button, Chip, CircularProgress, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { AdminSegmentedControl } from "../../../_shared/components/AdminSegmentedControl";
import type { AdminSegmentOption } from "../../../_shared/components/AdminSegmentedControl";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import { DragHandle } from "../../../_shared/components/DragHandle";
import ResponsiveSheet, { SHEET_MENU_PROPS } from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_HAIRLINE, ADMIN_PILL_BUTTON_SX, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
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
    itemDraftHasErrors,
    itemGroupErrors,
    movedGroupId,
    removeItemGroup,
    reorderPriorities,
    resetAll,
    resetGroup,
    toItemModifiersRequest,
} from "../../utils/itemOverrideDraft";
import type { ItemModifiersDraft } from "../../utils/itemOverrideDraft";
import { sizeLabelKey } from "../../utils/menuLabels";
import { sizeKey } from "../../utils/menuRules";
import type { SizeKey } from "../../utils/menuRules";
import { ItemGroupOverrideCard } from "./ItemGroupOverrideCard";
import type { InheritedRule } from "./ItemGroupOverrideCard";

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
    return (
        <ResponsiveSheet open={open} onClose={onClose} title={t("modifierGroups.itemSheet.title")} maxWidth={720} testId="menu-item-modifier-groups-sheet">
            {/* The sheet mounts its body only while open, so every opening reads the item afresh. */}
            <ItemModifiersBody itemGroupId={itemGroupId} onSaved={onSaved} onDone={onClose} />
        </ResponsiveSheet>
    );
}

interface BodyProps {
    itemGroupId: number;
    onSaved?: (saved: ItemModifiersTO) => void;
    onDone: () => void;
}

function ItemModifiersBody({ itemGroupId, onSaved, onDone }: BodyProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const item = useItemModifiers(itemGroupId);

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
                <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                    <Button onClick={onDone} sx={ADMIN_PILL_BUTTON_SX} data-testid="item-modifiers-cancel">
                        {t("common.cancel")}
                    </Button>
                    <Button variant="contained" disableElevation disabled sx={ADMIN_PRIMARY_BUTTON_SX} data-testid="item-modifiers-save">
                        {t("common.save")}
                    </Button>
                </Box>
            </Box>
        ) : (
            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
                <CircularProgress size={28} />
            </Box>
        );
    }
    return <ItemForm data={item.data} item={item} onSaved={onSaved} onDone={onDone} />;
}

interface FormProps {
    data: ItemModifiersTO;
    item: UseItemModifiersResult;
    onSaved?: (saved: ItemModifiersTO) => void;
    onDone: () => void;
}

function ItemForm({ data, item, onSaved, onDone }: FormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const notify = useMenuNotice();
    const confirm = useDryRunConfirm<ItemModifiersTO>();
    const [draft, setDraft] = useState<ItemModifiersDraft>(() => draftFromItemModifiers(data));
    const [attempted, setAttempted] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const [confirmingReset, setConfirmingReset] = useState(false);
    const [sizeValue, setSizeValue] = useState<SizeKey>(() => (data.sizes.length > 0 ? sizeKey(data.sizes[0].size) : "single"));
    const { groups: summaries, ensureGroups, lastGroupsFailure } = item;

    // The groups the item had before this form: a group stored with an override carries that override's values in the
    // resolved data, so its general rule has to come from the group list. The list also says which groups the item's
    // category attaches, which decides whether Remove takes a directly attached group off the item.
    const storedOverrides = useMemo(() => new Map(data.overrides.map(override => [override.groupId, override])), [data.overrides]);
    const needsGeneral = data.overrides.length > 0 || data.itemGroupIds.length > 0;
    React.useEffect(() => {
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

    const update = (change: (prev: ItemModifiersDraft) => ItemModifiersDraft): void => setDraft(change);

    const submit = async (): Promise<void> => {
        if (confirm.busy) return;
        setAttempted(true);
        setActionError(null);
        if (itemDraftHasErrors(draft, rules)) return;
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

    const warnings = useMemo(() => confirm.warnings.map(warning => warning.message), [confirm.warnings]);
    const sizeOptions = data.sizes.map((entry): AdminSegmentOption<SizeKey> => ({
        value: sizeKey(entry.size),
        label: t(sizeLabelKey(entry.size)),
        testId: `item-modifiers-size-${sizeKey(entry.size)}`,
    }));

    return (
        <Box sx={{ minWidth: 0 }} data-testid="menu-item-modifier-groups-form">
            <Box sx={{ mb: 1.5, minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }} data-testid="item-modifiers-name">
                    {data.name}
                </Typography>
                {data.nameAr && (
                    <Typography variant="body2" dir="rtl" sx={{ color: ADMIN_TEXT_MUTED, textAlign: "left", wordBreak: "break-word" }}>
                        {data.nameAr}
                    </Typography>
                )}
                <Chip size="small" variant="outlined" label={data.category} sx={{ mt: 0.5, maxWidth: "100%" }} />
            </Box>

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

            {data.sizes.length > 1 && (
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
                    <AdminSegmentedControl<SizeKey>
                        options={sizeOptions}
                        value={shownSize === undefined ? null : sizeKey(shownSize.size)}
                        onChange={setSizeValue}
                        ariaLabel={t("modifierGroups.itemSheet.sizesLabel")}
                    />
                    <InfoHint text={t("modifierGroups.itemSheet.sizesNote")} label={t("modifierGroups.itemSheet.sizesLabel")} />
                </Box>
            )}

            {shownGroups.length === 0 && pending.length === 0 && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, mb: 1.5 }} data-testid="item-modifiers-empty">
                    {t("modifierGroups.itemSheet.noGroups")}
                </Typography>
            )}
            <Box sx={{ display: "grid", gap: 0.75, mb: 2 }}>
                {order.items.map(group => (
                    <Box key={group.groupId} ref={order.rowRef(group.groupId)} sx={{ minWidth: 0 }}>
                        <ItemGroupOverrideCard
                            group={group}
                            override={findGroupOverride(draft, group.groupId)}
                            errors={itemGroupErrors(findGroupOverride(draft, group.groupId) ?? blankGroupOverride(group.groupId), rules.get(group.groupId) ?? null)}
                            inherited={inheritedRule(group)}
                            inheritedDefault={inheritedDefault}
                            item={data}
                            attempted={attempted}
                            removable={draft.itemGroupIds.includes(group.groupId)}
                            disabled={confirm.busy}
                            handle={
                                <DragHandle
                                    {...order.handleProps(group.groupId)}
                                    ariaLabel={t("common.dragHandle", { name: group.name })}
                                    testId={`item-group-handle-${group.groupId}`}
                                />
                            }
                            onUpdate={update}
                            onReset={groupId => setDraft(prev => resetGroup(prev, groupId))}
                            onRemove={groupId => void removeGroup(groupId)}
                        />
                    </Box>
                ))}
                {pending.map(groupId => (
                    <Box
                        key={groupId}
                        data-testid={`item-group-${groupId}`}
                        sx={{ display: "flex", alignItems: "center", gap: 1, border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.25, minWidth: 0 }}
                    >
                        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }}>{generalById.get(groupId)?.name ?? groupId}</Typography>
                            <Chip size="small" variant="outlined" label={t("modifierGroups.itemSheet.itemOnly")} sx={{ mt: 0.5 }} />
                        </Box>
                        <Button size="small" color="error" onClick={() => void removeGroup(groupId)} sx={ADMIN_PILL_BUTTON_SX} data-testid={`item-group-remove-${groupId}`}>
                            {t("modifierGroups.itemSheet.removeGroup")}
                        </Button>
                    </Box>
                ))}
            </Box>

            <Box sx={{ mb: 2 }}>
                <Autocomplete<ModifierGroupSummaryTO, false, false, false>
                    options={candidates}
                    value={null}
                    blurOnSelect
                    autoHighlight
                    disabled={confirm.busy}
                    loading={summaries === null && item.groupsError === null}
                    noOptionsText={t("modifierGroups.itemSheet.noMoreGroups")}
                    onOpen={() => void ensureGroups()}
                    getOptionLabel={group => group.name}
                    isOptionEqualToValue={(option, value) => option.id === value.id}
                    onChange={(_, group) => {
                        if (group !== null) setDraft(prev => addItemGroup(prev, group.id));
                    }}
                    // A picker opened inside a sheet renders its list in a popper that defaults to BEHIND the sheet.
                    slotProps={{ popper: { sx: SHEET_MENU_PROPS.sx } }}
                    renderInput={params => (
                        <TextField
                            {...params}
                            label={t("modifierGroups.itemSheet.addGroup")}
                            error={item.groupsError !== null}
                            helperText={item.groupsError ?? undefined}
                            InputLabelProps={{ ...params.InputLabelProps, shrink: true }}
                            sx={{ ...ROUNDED_FIELD_SX, minWidth: 0 }}
                            inputProps={{ ...params.inputProps, "data-testid": "item-modifiers-add-group" }}
                        />
                    )}
                />
            </Box>

            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
                <Box>
                    {draft.overrides.length > 0 && (
                        <Button onClick={() => setConfirmingReset(true)} disabled={confirm.busy} sx={ADMIN_PILL_BUTTON_SX} data-testid="item-modifiers-reset-all">
                            {t("modifierGroups.itemSheet.resetAll")}
                        </Button>
                    )}
                </Box>
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Button onClick={onDone} disabled={confirm.busy} sx={ADMIN_PILL_BUTTON_SX} data-testid="item-modifiers-cancel">
                        {t("common.cancel")}
                    </Button>
                    <Button
                        variant="contained"
                        disableElevation
                        onClick={() => void submit()}
                        disabled={confirm.busy}
                        startIcon={confirm.busy ? <CircularProgress size={16} color="inherit" /> : undefined}
                        sx={ADMIN_PRIMARY_BUTTON_SX}
                        data-testid="item-modifiers-save"
                    >
                        {t("common.save")}
                    </Button>
                </Box>
            </Box>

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
        </Box>
    );
}
