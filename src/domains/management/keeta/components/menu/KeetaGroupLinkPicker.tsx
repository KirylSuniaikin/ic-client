import * as React from "react";
import { Box, Chip, IconButton, MenuItem, TextField, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { useTranslation } from "react-i18next";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { ROUNDED_FIELD_SX, roundedMenuProps } from "../../../_shared/components/roundedSelect";
import type { KeetaGroupSummaryTO } from "../../types";
import { moveItem } from "../../utils/listOrder";
import { KeetaMoveButtons } from "../KeetaMoveButtons";
import { KEETA_HAIRLINE, KEETA_TEXT, KEETA_TEXT_MUTED } from "../keetaStyles";

interface KeetaGroupLinkPickerProps {
    /** Every choice group there is, to name the linked ones and to offer the rest. */
    groups: KeetaGroupSummaryTO[];
    /** The linked groups' ids, in the order they are offered. */
    linkedIds: number[];
    onChange: (ids: number[]) => void;
    disabled?: boolean;
    /** Prefixes the test ids, so two pickers on one screen stay apart. */
    testId?: string;
}

/** An ordered list of linked choice groups with arrows and remove, and a select to link another. */
export function KeetaGroupLinkPicker({
    groups,
    linkedIds,
    onChange,
    disabled = false,
    testId = "keeta-group-links",
}: KeetaGroupLinkPickerProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const available = groups.filter(group => !linkedIds.includes(group.id));

    return (
        <Box data-testid={testId}>
            {linkedIds.length === 0 && (
                <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED, mb: 1 }} data-testid={`${testId}-empty`}>
                    {t("catalog.groupLinks.empty")}
                </Typography>
            )}
            <Box sx={{ display: "grid", gap: 0.75, mb: 1 }}>
                {linkedIds.map((id, index) => {
                    const group = groups.find(candidate => candidate.id === id);
                    const name = group?.displayName ?? t("catalog.groupLinks.unknown", { id });
                    return (
                        <Box
                            key={id}
                            data-testid={`${testId}-row-${id}`}
                            sx={{ display: "flex", alignItems: "center", gap: 0.5, border: `1px solid ${KEETA_HAIRLINE}`, borderRadius: 3, pl: 1.5, pr: 0.5, py: 0.5 }}
                        >
                            <Typography variant="body2" sx={{ flexGrow: 1, minWidth: 0, color: KEETA_TEXT, fontWeight: 600, wordBreak: "break-word" }}>
                                {name}
                            </Typography>
                            {group && <Chip size="small" label={t(`catalog.roles.${group.role}`)} />}
                            <KeetaMoveButtons
                                index={index}
                                count={linkedIds.length}
                                label={name}
                                disabled={disabled}
                                onMove={delta => onChange(moveItem(linkedIds, index, delta))}
                                testIdPrefix={`${testId}-row-${id}`}
                            />
                            <IconButton
                                size="small"
                                disabled={disabled}
                                aria-label={t("catalog.groupLinks.remove", { name })}
                                onClick={() => onChange(linkedIds.filter(linked => linked !== id))}
                                data-testid={`${testId}-remove-${id}`}
                            >
                                <CloseRoundedIcon fontSize="small" />
                            </IconButton>
                        </Box>
                    );
                })}
            </Box>
            <TextField
                select
                size="small"
                fullWidth
                label={t("catalog.groupLinks.add")}
                value=""
                disabled={disabled || available.length === 0}
                onChange={event => onChange([...linkedIds, Number(event.target.value)])}
                SelectProps={{ MenuProps: roundedMenuProps(SHEET_Z_INDEX + 10) }}
                sx={ROUNDED_FIELD_SX}
                data-testid={`${testId}-add`}
            >
                {available.map(group => (
                    <MenuItem key={group.id} value={group.id}>
                        {t("catalog.groupLinks.option", { name: group.displayName ?? group.code, role: t(`catalog.roles.${group.role}`) })}
                    </MenuItem>
                ))}
            </TextField>
        </Box>
    );
}
