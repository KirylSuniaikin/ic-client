import * as React from "react";
import { Box, Chip, IconButton, MenuItem, TextField, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import { useTranslation } from "react-i18next";
import { MenuHint } from "../../../menu-editor/components/MenuHint";
import { DragHandle, SORTABLE_ROW_SX } from "../../../_shared/components/DragHandle";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_HAIRLINE, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX, roundedMenuProps } from "../../../_shared/components/roundedSelect";
import { useSortableList } from "../../../_shared/hooks/useSortableList";
import type { KeetaGroupSummaryTO } from "../../types";

interface GroupLinkPickerProps {
    /** Every choice group there is, to name the linked ones and to offer the rest. */
    groups: KeetaGroupSummaryTO[];
    /** The linked groups' ids, in the order they are offered. */
    linkedIds: number[];
    onChange: (ids: number[]) => void;
    /** A locked link cannot be removed here (K2), only moved. */
    isLocked: (group: KeetaGroupSummaryTO) => boolean;
    /** Groups never offered for linking. */
    excludeIds?: number[];
    disabled?: boolean;
    /** Prefixes the test ids, so two pickers on one screen stay apart. */
    testId: string;
}

// The ids are the items. Outside the component so the sortable list gets the same function on every render.
const getLinkedId = (id: number): number => id;

/** An ordered list of linked choice groups with drag handles and remove, and a select to link another. */
export function GroupLinkPicker({
    groups,
    linkedIds,
    onChange,
    isLocked,
    excludeIds = [],
    disabled = false,
    testId,
}: GroupLinkPickerProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const available = groups.filter(group => !linkedIds.includes(group.id) && !excludeIds.includes(group.id));
    // `onChange` edits the sheet's draft and returns nothing, so the hook counts a move as done at once and never locks on it.
    const order = useSortableList({ items: linkedIds, getId: getLinkedId, onReorder: onChange, disabled });
    // A group the list does not know (withdrawn) is never locked: nothing on screen says it was built from the menu.
    const lockedShown = linkedIds.some(id => {
        const group = groups.find(candidate => candidate.id === id);
        return group !== undefined && isLocked(group);
    });

    return (
        <Box data-testid={testId}>
            {linkedIds.length === 0 && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, mb: 1 }} data-testid={`${testId}-empty`}>
                    {t("modifiers.groupLinks.empty")}
                </Typography>
            )}
            <Box sx={{ display: "grid", gap: 1, mb: 1 }}>
                {order.items.map(id => {
                    const group = groups.find(candidate => candidate.id === id);
                    const name = group === undefined ? t("modifiers.groupLinks.unknown", { id }) : group.displayName ?? group.code;
                    const locked = group !== undefined && isLocked(group);
                    return (
                        <Box
                            key={id}
                            ref={order.rowRef(id)}
                            {...order.rowProps(id)}
                            data-testid={`${testId}-row-${id}`}
                            sx={{ display: "flex", alignItems: "center", gap: 0.5, border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, pl: 1.5, pr: 0.5, py: 0.75, ...SORTABLE_ROW_SX }}
                        >
                            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }}>{name}</Typography>
                                {group !== undefined && (
                                    <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                                        <Chip size="small" label={t(`modifiers.roles.${group.role}`)} />
                                        {locked && (
                                            <Chip
                                                size="small"
                                                icon={<LockRoundedIcon />}
                                                label={t("modifiers.builtFromMenu")}
                                                data-testid={`${testId}-locked-${id}`}
                                            />
                                        )}
                                    </Box>
                                )}
                            </Box>
                            <DragHandle
                                {...order.handleProps(id)}
                                ariaLabel={t("modifiers.dragHandle", { name })}
                                testId={`${testId}-row-${id}-handle`}
                            />
                            {!locked && (
                                <IconButton
                                    size="small"
                                    disabled={disabled}
                                    aria-label={t("modifiers.groupLinks.remove", { name })}
                                    onClick={() => onChange(linkedIds.filter(linked => linked !== id))}
                                    data-testid={`${testId}-remove-${id}`}
                                >
                                    <CloseRoundedIcon fontSize="small" />
                                </IconButton>
                            )}
                        </Box>
                    );
                })}
            </Box>
            {lockedShown && (
                <Box sx={{ mb: 1.5 }}>
                    <MenuHint text={t("modifiers.lockedReason")} label={t("modifiers.builtFromMenu")} testId={`${testId}-lock-hint`} />
                </Box>
            )}
            <TextField
                select
                fullWidth
                label={t("modifiers.groupLinks.add")}
                value=""
                disabled={disabled || available.length === 0}
                onChange={event => onChange([...linkedIds, Number(event.target.value)])}
                InputLabelProps={{ shrink: true }}
                SelectProps={{ MenuProps: roundedMenuProps(SHEET_Z_INDEX + 10) }}
                sx={ROUNDED_FIELD_SX}
                data-testid={`${testId}-add`}
            >
                {available.map(group => (
                    <MenuItem key={group.id} value={group.id}>
                        {t("modifiers.groupLinks.option", { name: group.displayName ?? group.code, role: t(`modifiers.roles.${group.role}`) })}
                    </MenuItem>
                ))}
            </TextField>
        </Box>
    );
}
