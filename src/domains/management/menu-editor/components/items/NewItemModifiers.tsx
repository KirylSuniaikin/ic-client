import * as React from "react";
import { useEffect, useState } from "react";
import { Alert, Box, Button, CircularProgress, IconButton, Typography } from "@mui/material";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { useTranslation } from "react-i18next";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { ADMIN_PILL_BUTTON_SX, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import type { UseModifierGroupsResult } from "../../hooks/useModifierGroups";
import type { ModifierGroupSummaryTO } from "../../modifierGroupTypes";
import { describeRule } from "../../utils/modifierGroupText";
import { addableGroups, isFromCategory, newItemGroupRows, setGroupAdded, setGroupHidden } from "../../utils/newItemModifiers";
import type { NewItemModifiers as Chosen } from "../../utils/newItemModifiers";
import { AddGroupField } from "../modifier-groups/AddGroupField";
import { ModifierGroupSheet } from "../modifier-groups/ModifierGroupSheet";
import { SheetRow } from "../modifier-groups/SheetRow";
import { ROW_LIST_SX, SWITCH_TARGET_SX } from "../modifier-groups/itemRowStyles";

const TEXT_BUTTON_SX = { ...ADMIN_PILL_BUTTON_SX, minHeight: 40, px: 1 } as const;

interface NewItemModifiersProps {
    /** The live groups; read when this mounts. */
    list: UseModifierGroupsResult;
    category: string;
    chosen: Chosen;
    disabled: boolean;
    onChange: (change: (chosen: Chosen) => Chosen) => void;
}

/**
 * The modifier groups of an item that is still being created: its category's, each with a switch, then the ones
 * picked or made for it here. Nothing about the item is written until the item is saved; a new group is.
 */
export function NewItemModifiers({ list, category, chosen, disabled, onChange }: NewItemModifiersProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { ensureLoaded, groups, status } = list;
    const [adding, setAdding] = useState(false);
    /** `groupId` null makes a new group; it outlives `open`, so the sheet keeps its content while it fades out. */
    const [sheet, setSheet] = useState<{ open: boolean; groupId: number | null }>({ open: false, groupId: null });
    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);

    const rows = newItemGroupRows(chosen, groups, category);

    // Every write of the sheet lands here: a group made for this item joins it.
    const adopt = (saved: ModifierGroupSummaryTO): void => {
        list.patch(saved);
        onChange(prev => setGroupAdded(prev, saved.id, !saved.archived && !isFromCategory(saved, category)));
    };

    return (
        <>
            {status === "error" && (
                <Alert
                    severity="error"
                    sx={{ mb: 1.5 }}
                    action={
                        <Button color="inherit" size="small" onClick={() => void list.reload()} data-testid="new-item-modifiers-retry">
                            {t("common.retry")}
                        </Button>
                    }
                    data-testid="new-item-modifiers-error"
                >
                    {t("modifierGroups.loadFailed", { error: list.error ?? "" })}
                </Alert>
            )}
            <Box sx={{ ...ROW_LIST_SX, "&:not(:last-child)": { mb: 1.5 } }} data-testid="new-item-modifiers">
                {groups.length === 0 && (status === "idle" || status === "loading") && (
                    <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
                        <CircularProgress size={22} data-testid="new-item-modifiers-loading" />
                    </Box>
                )}
                {status === "ready" && rows.length === 0 && (
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, px: 1.75, py: 2 }} data-testid="new-item-modifiers-empty">
                        {t("modifierGroups.itemSheet.noGroups")}
                    </Typography>
                )}
                {rows.map(({ group, source, hidden }) => {
                    const rule = describeRule(group);
                    // A group other items use is edited in Menu → Modifiers, not in passing from here.
                    const ownGroup = source === "ITEM" && group.attachments.length === 0 && !disabled;
                    return (
                        <Box key={group.id} data-testid={`new-item-group-${group.id}`} sx={{ display: "flex", alignItems: "center", minWidth: 0, pr: 0.75 }}>
                            <SheetRow
                                title={group.name}
                                summary={t(rule.key, rule.values)}
                                muted={hidden}
                                onOpen={ownGroup ? () => setSheet({ open: true, groupId: group.id }) : undefined}
                                testId={`new-item-group-open-${group.id}`}
                            />
                            {source === "CATEGORY" ? (
                                <Box component="label" sx={SWITCH_TARGET_SX}>
                                    <AdminSwitch
                                        checked={!hidden}
                                        disabled={disabled}
                                        onChange={on => onChange(prev => setGroupHidden(prev, group.id, !on))}
                                        ariaLabel={t("modifierGroups.itemSheet.optionVisible", { name: group.name })}
                                        testId={`new-item-group-switch-${group.id}`}
                                    />
                                </Box>
                            ) : (
                                <IconButton
                                    onClick={() => onChange(prev => setGroupAdded(prev, group.id, false))}
                                    disabled={disabled}
                                    aria-label={t("modifierGroups.itemSheet.removeNamed", { name: group.name })}
                                    sx={{ width: 40, height: 40, flexShrink: 0, color: "error.main" }}
                                    data-testid={`new-item-group-remove-${group.id}`}
                                >
                                    <DeleteOutlineRoundedIcon fontSize="small" />
                                </IconButton>
                            )}
                        </Box>
                    );
                })}
                {adding ? (
                    <AddGroupField
                        options={addableGroups(chosen, groups, category)}
                        loading={status === "loading"}
                        error={null}
                        disabled={disabled}
                        onOpen={ensureLoaded}
                        onPick={group => onChange(prev => setGroupAdded(prev, group.id, true))}
                        onClose={() => setAdding(false)}
                    />
                ) : (
                    <Box sx={{ display: "flex", flexWrap: "wrap", px: 0.75, py: 1 }}>
                        <Button onClick={() => setAdding(true)} disabled={disabled} sx={TEXT_BUTTON_SX} data-testid="new-item-add-group">
                            {`+ ${t("modifierGroups.itemSheet.addGroup")}`}
                        </Button>
                        <Button onClick={() => setSheet({ open: true, groupId: null })} disabled={disabled} sx={TEXT_BUTTON_SX} data-testid="new-item-new-group">
                            {`+ ${t("modifierGroups.itemSheet.newGroup")}`}
                        </Button>
                    </Box>
                )}
            </Box>
            <ModifierGroupSheet open={sheet.open} groupId={sheet.groupId} list={{ patch: adopt }} onClose={() => setSheet(prev => ({ ...prev, open: false }))} />
        </>
    );
}
