import React from "react";
import { Box } from "@mui/material";
import { useTranslation } from "react-i18next";
import { BRAND_RED } from "../../../shared/utils/theme";

/**
 * The "NEW" pill, styled like the Bestseller pill on the menu card. Positions itself absolutely in
 * the top-left corner, so the parent must be `position: relative`. Top-left because the card's
 * Bestseller and Ramadan pills already use the top-right.
 */
export const NewBadge: React.FC = () => {
    const { t } = useTranslation("menu");
    return (
        <Box
            data-testid="new-badge"
            sx={{
                position: "absolute",
                top: 8,
                left: 8,
                backgroundColor: BRAND_RED,
                color: "#fff",
                fontSize: "0.75rem",
                fontWeight: 700,
                px: 1.2,
                py: 0.3,
                borderRadius: "999px",
                zIndex: 2,
                letterSpacing: 0.5,
            }}
        >
            {t("card.new")}
        </Box>
    );
};
