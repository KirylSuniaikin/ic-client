import * as React from "react";
import { Card, CardHeader, Stack } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";

type ReportListCardProps = {
    /** The report's name, read out as "Open <name>". */
    name: string;
    title: React.ReactNode;
    subheader?: React.ReactNode;
    /** Icons beside the chevron (a download); their own clicks must stop propagation. */
    actions?: React.ReactNode;
    onOpen: () => void;
    testId?: string;
    sx?: SxProps<Theme>;
};

/**
 * One report in a list page (purchases, accounting, inventory, shifts, spoilage months): the whole
 * card opens it, by tap, click, Enter or Space, and a chevron on the right says so. Other actions on
 * the card (download) keep working: their clicks stop before the card, and a key pressed on them is
 * theirs, not the card's.
 */
export function ReportListCard({ name, title, subheader, actions, onOpen, testId, sx }: ReportListCardProps): React.JSX.Element {
    return (
        <Card
            variant="outlined"
            role="button"
            tabIndex={0}
            aria-label={`Open ${name}`}
            data-testid={testId}
            onClick={onOpen}
            onKeyDown={e => {
                if (e.target !== e.currentTarget) return;
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpen();
                }
            }}
            sx={[
                {
                    borderRadius: 4,
                    borderColor: "divider",
                    cursor: "pointer",
                    "&:hover": { bgcolor: "#fffdf9" },
                    "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 },
                },
                ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]}
        >
            <CardHeader
                title={title}
                subheader={subheader}
                action={
                    <Stack direction="row" alignItems="center" gap={0.5}>
                        {actions}
                        <ChevronRightRoundedIcon sx={{ color: "text.disabled" }} />
                    </Stack>
                }
                sx={{
                    alignItems: "center",
                    // Every card in a list is the same height: each title and subheader line stays on
                    // one line and ends in "..." when too long, so a long name or a badge cannot wrap
                    // one card taller than its neighbours.
                    minHeight: 88,
                    "& .MuiCardHeader-content": { minWidth: 0 },
                    "& .MuiCardHeader-content .MuiTypography-root": {
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                    },
                    "& .MuiCardHeader-action": { alignSelf: "center", m: 0 },
                }}
            />
        </Card>
    );
}
