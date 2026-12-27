import * as React from "react";
import { Autocomplete, Box, TextField } from "@mui/material";
import { useTranslation } from "react-i18next";
import { SHEET_MENU_PROPS } from "../../../_shared/components/ResponsiveSheet";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import type { ModifierGroupSummaryTO } from "../../modifierGroupTypes";

interface AddGroupFieldProps {
    options: ModifierGroupSummaryTO[];
    loading: boolean;
    /** A failed read of the groups; it keeps the field open. */
    error: string | null;
    disabled: boolean;
    /** The list opened: the moment to read the groups. */
    onOpen: () => void;
    onPick: (group: ModifierGroupSummaryTO) => void;
    /** Picked or left: the field folds back into its row. */
    onClose: () => void;
}

/** The picker of an existing group, in place of the row that opened it. */
export function AddGroupField({ options, loading, error, disabled, onOpen, onPick, onClose }: AddGroupFieldProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        // Leaving the field folds it back into its row, unless it has a failed read to show.
        <Box sx={{ p: 1 }} onBlur={() => error === null && onClose()}>
            <Autocomplete<ModifierGroupSummaryTO, false, false, false>
                options={options}
                value={null}
                openOnFocus
                blurOnSelect
                autoHighlight
                disabled={disabled}
                loading={loading}
                noOptionsText={t("modifierGroups.itemSheet.noMoreGroups")}
                onOpen={onOpen}
                getOptionLabel={group => group.name}
                isOptionEqualToValue={(option, value) => option.id === value.id}
                onChange={(_, group) => {
                    if (group === null) return;
                    onPick(group);
                    onClose();
                }}
                // A picker opened inside a sheet renders its list in a popper that defaults to BEHIND the sheet.
                slotProps={{ popper: { sx: SHEET_MENU_PROPS.sx } }}
                renderInput={params => (
                    <TextField
                        {...params}
                        autoFocus
                        placeholder={t("modifierGroups.itemSheet.addGroup")}
                        error={error !== null}
                        helperText={error ?? undefined}
                        sx={{ ...ROUNDED_FIELD_SX, minWidth: 0 }}
                        inputProps={{ ...params.inputProps, "aria-label": t("modifierGroups.itemSheet.addGroup"), "data-testid": "item-modifiers-add-group" }}
                    />
                )}
            />
        </Box>
    );
}
