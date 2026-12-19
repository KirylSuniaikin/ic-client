import * as React from "react";
import { Alert, Autocomplete, Box, Button, CircularProgress, IconButton, MenuItem, TextField, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { useTranslation } from "react-i18next";
import { SHEET_MENU_PROPS, SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_HAIRLINE, ADMIN_PILL_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import type { UseModifierTargetsResult } from "../../hooks/useModifierTargets";
import type { ModifierTargetItemTO } from "../../modifierGroupTypes";
import type { MenuSize } from "../../types";
import { sizeLabelKey } from "../../utils/menuLabels";
import { PIZZA_SIZES } from "../../utils/menuRules";
import { offerableCategories, offerableItems } from "../../utils/modifierGroupDraft";
import type { AttachmentDraft } from "../../utils/modifierGroupDraft";

interface GroupAppliesToFieldProps {
    attachments: readonly AttachmentDraft[];
    targets: UseModifierTargetsResult;
    /** At least one size must stay on for a category with sizes. */
    sizeNeeded: boolean;
    disabled: boolean;
    onAddCategory: (id: number) => void;
    onAddItem: (itemGroupId: number) => void;
    onRemove: (index: number) => void;
    onToggleSize: (index: number, size: MenuSize) => void;
}

/** Where a group applies: the categories and items it is attached to, and the pickers that add more. */
export function GroupAppliesToField({
    attachments,
    targets,
    sizeNeeded,
    disabled,
    onAddCategory,
    onAddItem,
    onRemove,
    onToggleSize,
}: GroupAppliesToFieldProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const loaded = targets.targets;
    const categories = loaded === null ? [] : offerableCategories(loaded, attachments);
    const items = loaded === null ? [] : offerableItems(loaded, attachments);
    // The Autocomplete groups by consecutive runs, so the items sit together by category.
    const sortedItems = [...items].sort((first, second) => first.category.localeCompare(second.category));

    return (
        <Box data-testid="modifier-group-applies-to">
            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, mb: 0.75 }}>{t("modifierGroups.sheet.appliesTo")}</Typography>

            {attachments.length === 0 ? (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, mb: 1 }} data-testid="modifier-group-applies-none">
                    {t("modifierGroups.appliesTo.none")}
                </Typography>
            ) : (
                <Box sx={{ display: "grid", gap: 0.75, mb: 1 }}>
                    {attachments.map((row, index) => (
                        <Box
                            key={`${row.target}-${row.categoryId ?? row.itemGroupId}`}
                            data-testid={`modifier-group-attachment-${index}`}
                            sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, px: 1.25, py: 0.5, minWidth: 0 }}
                        >
                            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0 }}>
                                <Typography sx={{ flexGrow: 1, minWidth: 0, color: ADMIN_TEXT, wordBreak: "break-word" }}>{row.name}</Typography>
                                <IconButton
                                    size="small"
                                    disabled={disabled}
                                    aria-label={t("modifierGroups.sheet.removeAttachment", { name: row.name })}
                                    onClick={() => onRemove(index)}
                                    data-testid={`modifier-group-attachment-remove-${index}`}
                                >
                                    <CloseRoundedIcon fontSize="small" />
                                </IconButton>
                            </Box>
                            {row.categorySizes === "SML" && (
                                <Box
                                    role="group"
                                    aria-label={t("modifierGroups.sheet.sizesLegend", { name: row.name })}
                                    sx={{ display: "flex", gap: 0.75, flexWrap: "wrap", pb: 0.75 }}
                                >
                                    {PIZZA_SIZES.map(size => {
                                        const on = row.sizes.includes(size);
                                        return (
                                            <Button
                                                key={size}
                                                size="small"
                                                variant={on ? "contained" : "outlined"}
                                                disableElevation
                                                disabled={disabled}
                                                aria-pressed={on}
                                                onClick={() => onToggleSize(index, size)}
                                                sx={{ ...ADMIN_PILL_BUTTON_SX, minWidth: 44 }}
                                                data-testid={`modifier-group-attachment-${index}-size-${size}`}
                                            >
                                                {t(sizeLabelKey(size))}
                                            </Button>
                                        );
                                    })}
                                </Box>
                            )}
                        </Box>
                    ))}
                </Box>
            )}
            {sizeNeeded && (
                <Typography variant="caption" color="error" role="alert" sx={{ display: "block", mb: 1 }} data-testid="modifier-group-size-error">
                    {t("modifierGroups.validation.sizeNeeded")}
                </Typography>
            )}

            {targets.status === "error" && targets.error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1 }}
                    data-testid="modifier-group-targets-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void targets.reload()} data-testid="modifier-group-targets-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("modifierGroups.sheet.targetsFailed", { error: targets.error })}
                </Alert>
            )}
            {loaded === null && targets.status !== "error" && <CircularProgress size={18} data-testid="modifier-group-targets-loading" />}

            {loaded !== null && (
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.5 }}>
                    <TextField
                        select
                        label={t("modifierGroups.sheet.addCategory")}
                        value=""
                        disabled={disabled || categories.length === 0}
                        onChange={event => onAddCategory(Number(event.target.value))}
                        InputLabelProps={{ shrink: true }}
                        SelectProps={{ displayEmpty: true, MenuProps: SHEET_MENU_PROPS }}
                        sx={{ ...ROUNDED_FIELD_SX, minWidth: 0 }}
                        inputProps={{ "data-testid": "modifier-group-add-category" }}
                    >
                        {categories.map(category => (
                            <MenuItem key={category.id} value={category.id} data-testid={`modifier-group-category-option-${category.id}`}>
                                {category.name}
                            </MenuItem>
                        ))}
                    </TextField>
                    <Autocomplete<ModifierTargetItemTO, false, false, false>
                        options={sortedItems}
                        value={null}
                        blurOnSelect
                        autoHighlight
                        disabled={disabled || items.length === 0}
                        groupBy={item => item.category}
                        getOptionLabel={item => item.name}
                        isOptionEqualToValue={(option, value) => option.itemGroupId === value.itemGroupId}
                        onChange={(_, item) => {
                            if (item !== null) onAddItem(item.itemGroupId);
                        }}
                        // A picker opened inside a sheet renders its list in a popper that defaults to BEHIND the sheet.
                        slotProps={{ popper: { sx: { zIndex: SHEET_Z_INDEX + 10 } } }}
                        renderInput={params => (
                            <TextField
                                {...params}
                                label={t("modifierGroups.sheet.addItem")}
                                InputLabelProps={{ ...params.InputLabelProps, shrink: true }}
                                sx={{ ...ROUNDED_FIELD_SX, minWidth: 0 }}
                                inputProps={{ ...params.inputProps, "data-testid": "modifier-group-add-item" }}
                            />
                        )}
                    />
                </Box>
            )}
        </Box>
    );
}
