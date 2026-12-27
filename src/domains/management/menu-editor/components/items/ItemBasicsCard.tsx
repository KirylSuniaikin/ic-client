import * as React from "react";
import { Box, MenuItem, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { FoldableCard } from "../../../_shared/components/FoldableCard";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_TEXT } from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX, roundedMenuProps } from "../../../_shared/components/roundedSelect";
import type { UseItemFormResult } from "../../hooks/useItemForm";
import type { CategoryTO } from "../../types";
import { shownError } from "../../utils/addonDraft";
import { NAME_MAX_LENGTH } from "../../utils/menuRules";
import { MenuHint } from "../MenuHint";
import { categoryLabel } from "./categoryLabel";
import { ItemSwitchRow } from "./ItemSwitchRow";

// The category list opens from inside the full-screen editor, whose sheets sit at SHEET_Z_INDEX.
const CATEGORY_MENU_PROPS = roundedMenuProps(SHEET_Z_INDEX + 10);

interface ItemBasicsCardProps {
    form: UseItemFormResult;
    /** The live categories in the owner's order; a new item may go into any creatable one. */
    categories: readonly CategoryTO[];
}

/** The names, the category, the descriptions and the best-seller flag of the item. */
export function ItemBasicsCard({ form, categories }: ItemBasicsCardProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { draft, errors, attempted, group } = form;
    const locked = form.readOnly || form.submitting;
    const nameLocked = group !== null && group.nameLocked;
    const creatable = categories.filter(category => category.creatable);

    // D3: "required" waits for the first Save; a name that is too long shows as typed.
    const shownName = shownError(errors.name, attempted);
    const nameText = form.nameServerError
        ?? (shownName !== null ? t(`validation.${shownName}`, { max: NAME_MAX_LENGTH }) : undefined);
    let nameHint: React.JSX.Element | undefined;
    if (nameLocked) nameHint = <MenuHint text={t("item.nameLocked")} label={t("item.name")} testId="menu-item-name-locked-hint" />;
    else if (form.renamed) nameHint = <MenuHint text={t("item.renameWarning")} label={t("item.name")} testId="menu-item-rename-hint" />;

    return (
        <FoldableCard title={t("item.basics")} testId="menu-item-basics">
            {group === null ? (
                <TextField
                    select
                    fullWidth
                    label={t("item.category")}
                    value={draft.category}
                    onChange={event => {
                        const next = event.target.value;
                        if (creatable.some(category => category.category === next)) form.setCategory(next);
                    }}
                    SelectProps={{ MenuProps: CATEGORY_MENU_PROPS }}
                    InputLabelProps={{ shrink: true }}
                    disabled={form.submitting}
                    sx={{ mb: 2, ...ROUNDED_FIELD_SX }}
                    data-testid="menu-item-category"
                >
                    {creatable.map(category => (
                        <MenuItem key={category.id} value={category.category}>
                            {categoryLabel(category.category, key => t(key))}
                        </MenuItem>
                    ))}
                </TextField>
            ) : (
                <Typography sx={{ fontWeight: 600, color: ADMIN_TEXT, mb: 2 }} data-testid="menu-item-category-fixed">
                    {t("item.categoryFixed", { category: categoryLabel(draft.category, key => t(key)) })}
                </Typography>
            )}

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <TextField
                    label={t("item.name")}
                    value={draft.name}
                    onChange={event => form.setField("name", event.target.value)}
                    error={nameText !== undefined}
                    helperText={nameText}
                    disabled={locked || nameLocked}
                    InputLabelProps={{ shrink: true }}
                    InputProps={{ endAdornment: nameHint }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ "data-testid": "menu-item-name" }}
                />
                <TextField
                    label={t("item.nameAr")}
                    value={draft.nameAr}
                    onChange={event => form.setField("nameAr", event.target.value)}
                    disabled={locked}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ dir: "rtl", "data-testid": "menu-item-name-ar" }}
                />
            </Box>

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <TextField
                    label={t("item.description")}
                    value={draft.description}
                    onChange={event => form.setField("description", event.target.value)}
                    multiline
                    minRows={2}
                    disabled={locked}
                    InputLabelProps={{ shrink: true }}
                    inputProps={{ "data-testid": "menu-item-description" }}
                />
                <TextField
                    label={t("item.descriptionAr")}
                    value={draft.descriptionAr}
                    onChange={event => form.setField("descriptionAr", event.target.value)}
                    multiline
                    minRows={2}
                    disabled={locked}
                    InputLabelProps={{ shrink: true }}
                    inputProps={{ dir: "rtl", "data-testid": "menu-item-description-ar" }}
                />
            </Box>

            <ItemSwitchRow
                label={t("items.bestSeller")}
                checked={draft.bestSeller}
                disabled={locked}
                onChange={checked => form.setField("bestSeller", checked)}
                testId="menu-item-best-seller"
            />
            <Box sx={{ mt: 1 }}>
                <ItemSwitchRow
                    label={t("items.isNew")}
                    checked={draft.isNew}
                    disabled={locked}
                    onChange={checked => form.setField("isNew", checked)}
                    testId="menu-item-is-new"
                />
            </Box>
        </FoldableCard>
    );
}
