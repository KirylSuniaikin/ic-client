import * as React from "react";
import { Box, ButtonBase, Typography } from "@mui/material";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";

interface SheetRowProps {
    title: string;
    /** Marks after the title. */
    chips?: React.ReactNode;
    summary: string;
    /** A problem behind this row, shown under its summary. */
    error?: string;
    muted?: boolean;
    /** Left out: the row is only shown, e.g. while its list is being reordered. */
    onOpen?: () => void;
    testId: string;
    summaryTestId?: string;
}

/** Points where the row leads: right, and left in Arabic. */
function RowChevron(): React.JSX.Element {
    return (
        <ChevronRightRoundedIcon
            fontSize="small"
            sx={theme => ({ color: ADMIN_TEXT_MUTED, flexShrink: 0, ...(theme.direction === "rtl" ? { transform: "scaleX(-1)" } : {}) })}
        />
    );
}

/** One row of a list: a title, one line about it, and a chevron. The whole row opens what is behind it. */
export function SheetRow({ title, chips, summary, error, muted = false, onOpen, testId, summaryTestId }: SheetRowProps): React.JSX.Element {
    return (
        <ButtonBase
            onClick={onOpen}
            disabled={onOpen === undefined}
            focusRipple
            data-testid={testId}
            sx={{ display: "flex", width: "100%", minHeight: 56, minWidth: 0, justifyContent: "flex-start", textAlign: "start", gap: 1, px: 1.75, py: 1 }}
        >
            <Box component="span" sx={{ display: "block", flexGrow: 1, minWidth: 0 }}>
                <Box component="span" sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 0.75, rowGap: 0.25 }}>
                    <Typography component="span" sx={{ minWidth: 0, fontWeight: 700, lineHeight: 1.3, color: muted ? ADMIN_TEXT_MUTED : ADMIN_TEXT, overflowWrap: "anywhere" }}>
                        {title}
                    </Typography>
                    {chips}
                </Box>
                <Typography component="span" variant="body2" sx={{ display: "block", color: ADMIN_TEXT_MUTED, overflowWrap: "anywhere" }} data-testid={summaryTestId}>
                    {summary}
                </Typography>
                {error !== undefined && (
                    <Typography component="span" variant="caption" color="error" role="alert" sx={{ display: "block" }} data-testid={`${testId}-error`}>
                        {error}
                    </Typography>
                )}
            </Box>
            {onOpen !== undefined && <RowChevron />}
        </ButtonBase>
    );
}
