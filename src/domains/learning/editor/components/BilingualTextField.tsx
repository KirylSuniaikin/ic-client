import * as React from "react";
import { Box, TextField } from "@mui/material";
import { useTranslation } from "react-i18next";

interface BilingualTextFieldProps {
    label: string;
    value: string;
    valueAr: string;
    onChange: (value: string) => void;
    onChangeAr: (value: string) => void;
    /** Resolved messages, not keys. */
    error?: string;
    errorAr?: string;
    required?: boolean;
    multiline?: boolean;
    minRows?: number;
    maxRows?: number;
    disabled?: boolean;
    /** Names the two inputs: `<testId>` and `<testId>-ar`. */
    testId: string;
}

/** An English field and its optional Arabic twin: English reads left to right, Arabic right to left. */
export function BilingualTextField({
    label,
    value,
    valueAr,
    onChange,
    onChangeAr,
    error,
    errorAr,
    required = false,
    multiline = false,
    minRows,
    maxRows,
    disabled = false,
    testId,
}: BilingualTextFieldProps): React.JSX.Element {
    const { t } = useTranslation("learning");
    const shared = { fullWidth: true, size: "small" as const, multiline, minRows, maxRows, disabled };
    return (
        <Box sx={{ display: "grid", gap: 1.5 }}>
            <TextField
                {...shared}
                label={label}
                required={required}
                value={value}
                error={error !== undefined}
                helperText={error}
                onChange={(e) => onChange(e.target.value)}
                inputProps={{ dir: "ltr", "data-testid": testId }}
            />
            <TextField
                {...shared}
                label={t("editor.form.arabicOf", { label })}
                value={valueAr}
                error={errorAr !== undefined}
                helperText={errorAr}
                onChange={(e) => onChangeAr(e.target.value)}
                inputProps={{ dir: "rtl", lang: "ar", "data-testid": `${testId}-ar` }}
            />
        </Box>
    );
}
