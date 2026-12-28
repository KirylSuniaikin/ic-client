import * as React from "react";
import { useEffect, useState } from "react";
import { Alert, Box, Button, CircularProgress, TextField, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { useTranslation } from "react-i18next";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { DragHandle } from "../../../_shared/components/DragHandle";
import { ADMIN_PILL_BUTTON_SX, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import { useSortableList } from "../../../_shared/hooks/useSortableList";
import { describeError } from "../../../_shared/utils/requestText";
import type { UseModifierGroupsResult } from "../../hooks/useModifierGroups";
import { useModifierTargets } from "../../hooks/useModifierTargets";
import type { ModifierGroupSummaryTO } from "../../modifierGroupTypes";
import { groupMatches } from "../../utils/modifierGroupText";
import { SMALL_OUTLINED_INPUT_CENTRED_SX } from "../menuFieldSx";
import { ItemModifiersSheet } from "./ItemModifiersSheet";
import { ItemsPicker } from "./ItemsPicker";
import { ROW_LIST_SX } from "./itemRowStyles";
import { ModifierGroupRow } from "./ModifierGroupRow";
import { ModifierGroupSheet } from "./ModifierGroupSheet";

/** Which row opened the group sheet; the row outlives `open`, so the sheet keeps its content while it fades out. */
interface GroupSheetState {
    open: boolean;
    /** The group to edit; null for a new one. */
    groupId: number | null;
}

const TEXT_BUTTON_SX = { ...ADMIN_PILL_BUTTON_SX, minHeight: 40, px: 1.25 } as const;
// Outside the component so the sortable list gets the same function on every render.
const getGroupId = (group: ModifierGroupSummaryTO): number => group.id;

/** Menu → Modifiers → Groups: the modifier groups in priority order, with a search; each row opens its sheet. Reads the list when it mounts. */
export function ModifierGroupsPanel({ list }: { list: UseModifierGroupsResult }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { ensureLoaded, status, includeArchived, groups, reorder } = list;
    const [sheet, setSheet] = useState<GroupSheetState>({ open: false, groupId: null });
    const [actionError, setActionError] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [reorderMode, setReorderMode] = useState(false);
    const [pickerOpen, setPickerOpen] = useState(false);
    // The item whose sheet is open (or fading out); null until one was picked.
    const [itemSheet, setItemSheet] = useState<{ open: boolean; itemGroupId: number | null }>({ open: false, itemGroupId: null });
    const targets = useModifierTargets();
    const { ensureLoaded: ensureTargetsLoaded, reload: reloadTargets } = targets;
    // The server takes the whole live list, so an order can be changed only while exactly that list is on screen.
    const reordering = reorderMode && !includeArchived;
    const canReorder = !includeArchived && search.trim() === "" && groups.length > 1;
    const order = useSortableList({
        items: groups,
        getId: getGroupId,
        onReorder: ids => {
            setActionError(null);
            return reorder(ids);
        },
        onError: failure => setActionError(describeError(failure, t("common.requestFailed"))),
        disabled: !reordering,
    });

    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);

    const shown = order.items.filter(group => groupMatches(group, search, targets.targets));

    return (
        <Box data-testid="menu-modifier-groups" data-sheet-open={sheet.open} data-sheet-group={sheet.groupId ?? ""}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <TextField
                    size="small"
                    type="search"
                    value={search}
                    // An item is found through its category, which only this list knows.
                    onFocus={ensureTargetsLoaded}
                    onChange={event => setSearch(event.target.value)}
                    placeholder={t("modifierGroups.search")}
                    disabled={reordering}
                    sx={{ ...ROUNDED_FIELD_SX, ...SMALL_OUTLINED_INPUT_CENTRED_SX, flexGrow: 1, minWidth: 0, "& input::placeholder": { fontWeight: 400 } }}
                    inputProps={{ "aria-label": t("modifierGroups.search"), "data-testid": "menu-modifier-groups-search" }}
                />
                <Button
                    variant="contained"
                    disableElevation
                    startIcon={<AddRoundedIcon />}
                    onClick={() => setSheet({ open: true, groupId: null })}
                    disabled={reordering}
                    sx={{ ...ADMIN_PRIMARY_BUTTON_SX, minHeight: 40, px: 2, flexShrink: 0 }}
                    data-testid="menu-modifier-groups-add"
                >
                    {t("common.add")}
                </Button>
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", minHeight: 40, my: 0.5 }}>
                {!reordering && (
                    <Box component="label" sx={{ display: "flex", alignItems: "center", gap: 1, minHeight: 40, cursor: "pointer" }}>
                        <AdminSwitch
                            size="small"
                            checked={includeArchived}
                            onChange={on => list.setIncludeArchived(on)}
                            ariaLabel={t("common.showArchived")}
                            testId="menu-modifier-groups-show-archived"
                        />
                        <Typography variant="body2" sx={{ color: ADMIN_TEXT }}>{t("common.showArchived")}</Typography>
                    </Box>
                )}
                <Box sx={{ flexGrow: 1 }} />
                {!reordering && (
                    <Button
                        onClick={() => {
                            ensureTargetsLoaded();
                            setPickerOpen(true);
                        }}
                        sx={TEXT_BUTTON_SX}
                        data-testid="menu-modifier-groups-items"
                    >
                        {t("modifierGroups.itemsPicker.button")}
                    </Button>
                )}
                <Button
                    onClick={() => setReorderMode(!reordering)}
                    disabled={!reordering && !canReorder}
                    sx={TEXT_BUTTON_SX}
                    data-testid="menu-modifier-groups-reorder"
                >
                    {reordering ? t("modifierGroups.done") : t("modifierGroups.reorder")}
                </Button>
            </Box>

            {status === "error" && list.error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1.5 }}
                    data-testid="menu-modifier-groups-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void list.reload()} data-testid="menu-modifier-groups-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("modifierGroups.loadFailed", { error: list.error })}
                </Alert>
            )}
            {actionError !== null && (
                <Alert severity="error" sx={{ mb: 1.5 }} data-testid="menu-modifier-groups-action-error">
                    {actionError}
                </Alert>
            )}
            {groups.length === 0 && (status === "idle" || status === "loading") && (
                <CircularProgress size={22} data-testid="menu-modifier-groups-loading" />
            )}
            {groups.length === 0 && status === "ready" && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-modifier-groups-empty">
                    {t("modifierGroups.empty")}
                </Typography>
            )}

            {groups.length > 0 && shown.length === 0 && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-modifier-groups-no-match">
                    {t("modifierGroups.noMatch")}
                </Typography>
            )}

            {shown.length > 0 && (
                <Box sx={ROW_LIST_SX}>
                    {shown.map(group => (
                        <ModifierGroupRow
                            key={group.id}
                            group={group}
                            rowRef={order.rowRef(group.id)}
                            rowProps={order.rowProps(group.id)}
                            handle={
                                reordering ? (
                                    <DragHandle
                                        {...order.handleProps(group.id)}
                                        ariaLabel={t("common.dragHandle", { name: group.name })}
                                        testId={`modifier-group-handle-${group.id}`}
                                    />
                                ) : null
                            }
                            onOpen={() => setSheet({ open: true, groupId: group.id })}
                        />
                    ))}
                </Box>
            )}

            <ItemsPicker
                open={pickerOpen}
                targets={targets}
                onClose={() => setPickerOpen(false)}
                onPick={itemGroupId => {
                    setPickerOpen(false);
                    setItemSheet({ open: true, itemGroupId });
                }}
            />
            {itemSheet.itemGroupId !== null && (
                <ItemModifiersSheet
                    open={itemSheet.open}
                    itemGroupId={itemSheet.itemGroupId}
                    onClose={() => setItemSheet(prev => ({ ...prev, open: false }))}
                    // So the picker's "Customised" mark follows the save.
                    onSaved={() => void reloadTargets()}
                />
            )}

            <ModifierGroupSheet
                open={sheet.open}
                groupId={sheet.groupId}
                list={list}
                onClose={() => setSheet(prev => ({ ...prev, open: false }))}
            />
        </Box>
    );
}
