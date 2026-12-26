import * as React from "react";
import { Box } from "@mui/material";
import { useTranslation } from "react-i18next";

/** The text colour of a value this item changes. */
export const CHANGED_COLOR = "#b45309";

/** Marks what an item changes compared with the general rule. */
export function ChangedMark({ testId }: { testId?: string }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <Box
            component="span"
            data-testid={testId}
            sx={{
                display: "inline-block",
                verticalAlign: "middle",
                bgcolor: "#fff1df",
                color: CHANGED_COLOR,
                fontWeight: 700,
                fontSize: "0.75rem",
                lineHeight: 1.35,
                borderRadius: 999,
                px: 1.125,
                py: 0.375,
                whiteSpace: "nowrap",
            }}
        >
            {t("modifierGroups.itemSheet.changed")}
        </Box>
    );
}
