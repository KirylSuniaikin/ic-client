import * as React from "react";
import { Box, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { MenuHint } from "../MenuHint";

interface NoKeetaProductProps {
    /** What the missing product keeps the owner from setting here, and how it comes to exist. */
    hint: string;
    testId: string;
}

/** Stands in for what the item's Keeta product would show, until there is one. */
export function NoKeetaProduct({ hint, testId }: NoKeetaProductProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const text = t("item.noKeetaProduct");
    return (
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }} data-testid={testId}>
            <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                {text}
            </Typography>
            <MenuHint text={hint} label={text} testId={`${testId}-hint`} />
        </Box>
    );
}
