import * as React from "react";
import { useEffect, useState } from "react";
import { Alert, Box, Button, CircularProgress, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { useTranslation } from "react-i18next";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { DragHandle } from "../../../_shared/components/DragHandle";
import { ADMIN_PILL_BUTTON_SX, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { useSortableList } from "../../../_shared/hooks/useSortableList";
import { describeError } from "../../../_shared/utils/requestText";
import type { UseModifierGroupsResult } from "../../hooks/useModifierGroups";
import { useModifierTargets } from "../../hooks/useModifierTargets";
import type { ModifierGroupSummaryTO } from "../../modifierGroupTypes";
import { ItemModifiersSheet } from "./ItemModifiersSheet";
import { ItemsPicker } from "./ItemsPicker";
import { ModifierGroupRow } from "./ModifierGroupRow";
import { ModifierGroupSheet } from "./ModifierGroupSheet";

/** Which row opened the group sheet; the row outlives `open`, so the sheet keeps its content while it fades out. */
interface GroupSheetState {
    open: boolean;
    /** The group to edit; null for a new one. */
    groupId: number | null;
}

// Outside the component so the sortable list gets the same function on every render.
const getGroupId = (group: ModifierGroupSummaryTO): number => group.id;

/** Menu → Modifiers → Groups: the modifier groups in priority order, each row opening its sheet. Reads the list when it mounts. */
export function ModifierGroupsPanel({ list }: { list: UseModifierGroupsResult }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { ensureLoaded, status, includeArchived, groups, reorder } = list;
    const [sheet, setSheet] = useState<GroupSheetState>({ open: false, groupId: null });
    const [actionError, setActionError] = useState<string | null>(null);
    const [pickerOpen, setPickerOpen] = useState(false);
    // The item whose sheet is open (or fading out); null until one was picked.
    const [itemSheet, setItemSheet] = useState<{ open: boolean; itemGroupId: number | null }>({ open: false, itemGroupId: null });
    const targets = useModifierTargets();
    const { ensureLoaded: ensureTargetsLoaded, reload: reloadTargets } = targets;
    // A reorder is possible only while the list is the live one, so the list locks (and the handles
    // disappear) while archived rows are shown.
    const order = useSortableList({
        items: groups,
        getId: getGroupId,
        onReorder: ids => {
            setActionError(null);
            return reorder(ids);
        },
        onError: failure => setActionError(describeError(failure, t("common.requestFailed"))),
        disabled: includeArchived,
    });

    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);

    return (
        <Box data-testid="menu-modifier-groups" data-sheet-open={sheet.open} data-sheet-group={sheet.groupId ?? ""}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap", mb: 1.5 }}>
                <Box component="label" sx={{ display: "flex", alignItems: "center", gap: 1, cursor: "pointer", flexGrow: 1 }}>
                    <AdminSwitch
                        size="small"
                        checked={includeArchived}
                        onChange={on => list.setIncludeArchived(on)}
                        ariaLabel={t("common.showArchived")}
                        testId="menu-modifier-groups-show-archived"
                    />
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT }}>{t("common.showArchived")}</Typography>
                </Box>
                <Button
                    variant="outlined"
                    onClick={() => {
                        ensureTargetsLoaded();
                        setPickerOpen(true);
                    }}
                    sx={ADMIN_PILL_BUTTON_SX}
                    data-testid="menu-modifier-groups-items"
                >
                    {t("modifierGroups.itemsPicker.button")}
                </Button>
                <Button
                    variant="contained"
                    disableElevation
                    startIcon={<AddRoundedIcon />}
                    onClick={() => setSheet({ open: true, groupId: null })}
                    sx={ADMIN_PRIMARY_BUTTON_SX}
                    data-testid="menu-modifier-groups-add"
                >
                    {t("modifierGroups.add")}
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

            <Box sx={{ display: "grid", gap: 1 }}>
                {order.items.map(group => (
                    <ModifierGroupRow
                        key={group.id}
                        group={group}
                        rowRef={order.rowRef(group.id)}
                        handle={
                            includeArchived ? null : (
                                <DragHandle
                                    {...order.handleProps(group.id)}
                                    ariaLabel={t("common.dragHandle", { name: group.name })}
                                    testId={`modifier-group-handle-${group.id}`}
                                />
                            )
                        }
                        onOpen={() => setSheet({ open: true, groupId: group.id })}
                    />
                ))}
            </Box>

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
