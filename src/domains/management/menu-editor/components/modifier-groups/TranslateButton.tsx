import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Box, Button, CircularProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { translateToArabic } from "../../../../../shared/api/modifierGroups";
import { ADMIN_PILL_BUTTON_SX } from "../../../_shared/components/adminStyles";
import { describeError } from "../../../_shared/utils/requestText";
import { NAME_MAX_LENGTH } from "../../utils/menuRules";

interface TranslateButtonProps {
    /** The English text to translate; the parent holds it. */
    source: string;
    /** The parent writes the answer into its Arabic field, where it stays editable. */
    onTranslated: (arabic: string) => void;
    /** The sheet is read-only or saving. */
    disabled?: boolean;
}

/** Fills the Arabic field from the English one. A failure is shown under the button and blocks nothing else. */
export function TranslateButton({ source, onTranslated, disabled = false }: TranslateButtonProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const text = source.trim();
    const blocked = disabled || pending || text === "" || text.length > NAME_MAX_LENGTH;

    const translate = async (): Promise<void> => {
        setPending(true);
        setError(null);
        try {
            const [arabic] = await translateToArabic([text]);
            if (mounted.current) onTranslated(arabic);
        } catch (failure) {
            if (mounted.current) setError(describeError(failure, t("common.requestFailed")));
        } finally {
            if (mounted.current) setPending(false);
        }
    };

    return (
        <Box sx={{ minWidth: 0 }}>
            <Button
                variant="outlined"
                size="small"
                onClick={() => void translate()}
                disabled={blocked}
                startIcon={pending ? <CircularProgress size={14} color="inherit" /> : undefined}
                sx={ADMIN_PILL_BUTTON_SX}
                data-testid="modifier-group-translate"
            >
                {pending ? t("modifierGroups.sheet.translating") : t("modifierGroups.sheet.translate")}
            </Button>
            {error !== null && (
                <Typography
                    variant="caption"
                    color="error"
                    role="alert"
                    sx={{ display: "block", mt: 0.5, wordBreak: "break-word" }}
                    data-testid="modifier-group-translate-error"
                >
                    {error}
                </Typography>
            )}
        </Box>
    );
}
