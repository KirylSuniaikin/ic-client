import * as React from "react";
import { Box, Chip } from "@mui/material";
import { useTranslation } from "react-i18next";
import InfoHint from "../../../statistics/components/business/InfoHint";

interface BuiltInMarkProps {
    /** Why part of the sheet cannot be edited; read by tapping the ⓘ. */
    reason: string;
    testId: string;
}

/** Marks a built-in group or option, with the reason for its locked fields behind an ⓘ. */
export function BuiltInMark({ reason, testId }: BuiltInMarkProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 2 }} data-testid={testId}>
            <Chip size="small" label={t("categoryList.builtIn")} />
            <InfoHint text={reason} label={t("categoryList.builtIn")} />
        </Box>
    );
}
