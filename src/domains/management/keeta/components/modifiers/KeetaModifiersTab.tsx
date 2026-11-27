import * as React from "react";
import { Box, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { MenuNoticeProvider } from "../../../menu-editor/context/MenuNoticeContext";

/**
 * The Modifiers sub-tab of the Keeta tab: Keeta's choice groups and their options. Its writes report through the
 * menu editor's notice snackbar, so the wording of "saved" and "deleted" is the same on both screens.
 */
export function KeetaModifiersTab(): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");

    return (
        <MenuNoticeProvider>
            <Box data-testid="keeta-modifiers" sx={{ display: "grid", gap: 2 }}>
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="keeta-modifiers-hint">
                    {t("modifiers.hint")}
                </Typography>
            </Box>
        </MenuNoticeProvider>
    );
}
