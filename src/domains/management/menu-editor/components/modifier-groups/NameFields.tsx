import * as React from "react";
import { Box, TextField } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import { TranslateButton } from "./TranslateButton";

interface NameFieldsProps {
    name: string;
    nameAr: string;
    /** Why the name is refused, shown under it. */
    nameError: string | undefined;
    disabled: boolean;
    onName: (value: string) => void;
    onNameAr: (value: string) => void;
    /** Prefix of the fields' test ids: `{prefix}-name`, `{prefix}-name-ar`. */
    testIdPrefix: string;
}

/** The English and Arabic name of a group or an option, with Translate. */
export function NameFields({ name, nameAr, nameError, disabled, onName, onNameAr, testIdPrefix }: NameFieldsProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        // The top padding keeps the floating labels clear of the header above.
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2, pt: 0.75 }}>
            <TextField
                label={t("modifierGroups.sheet.name")}
                value={name}
                onChange={event => onName(event.target.value)}
                error={nameError !== undefined}
                helperText={nameError}
                disabled={disabled}
                InputLabelProps={{ shrink: true }}
                sx={{ ...ROUNDED_FIELD_SX, minWidth: 0 }}
                inputProps={{ "data-testid": `${testIdPrefix}-name` }}
            />
            <Box sx={{ minWidth: 0 }}>
                <TextField
                    label={t("modifierGroups.sheet.nameAr")}
                    value={nameAr}
                    onChange={event => onNameAr(event.target.value)}
                    disabled={disabled}
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ dir: "rtl", "data-testid": `${testIdPrefix}-name-ar` }}
                />
                <Box sx={{ mt: 0.75 }}>
                    <TranslateButton source={name} onTranslated={onNameAr} disabled={disabled} />
                </Box>
            </Box>
        </Box>
    );
}
