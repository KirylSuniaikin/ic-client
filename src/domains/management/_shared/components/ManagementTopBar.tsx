import * as React from "react";
import { AppBar, Box, IconButton, Toolbar, Typography } from "@mui/material";
import ArrowBackIosNewRoundedIcon from "@mui/icons-material/ArrowBackIosNewRounded";

interface ManagementTopBarProps {
    title: string;
    onBack?: () => void;
    actions?: React.ReactNode;
    branchSelector?: React.ReactNode;
    /** Replaces the default title Typography when present — e.g. an editable title field. */
    titleSlot?: React.ReactNode;
}

export function ManagementTopBar({ title, onBack, actions, branchSelector, titleSlot }: ManagementTopBarProps): React.JSX.Element {
    return (
        <AppBar
            elevation={0}
            color="inherit"
            position="sticky"
            sx={{ borderBottom: 1, borderColor: "divider", backgroundColor: "#fbfaf6" }}
        >
            <Toolbar sx={{ gap: 1 }}>
                {onBack && (
                    <IconButton edge="start" onClick={onBack} aria-label="back" size="small">
                        <ArrowBackIosNewRoundedIcon />
                    </IconButton>
                )}

                {titleSlot ? (
                    <>
                        {titleSlot}
                        <Box flex={1} />
                    </>
                ) : (
                    // One line, cut with an ellipsis: a long report name (dec-26-bh-al-hidd-salman)
                    // must not wrap over several lines on a phone and push the actions down.
                    <Typography variant="h6" noWrap title={title} sx={{ fontWeight: 700, flex: 1, minWidth: 0 }}>
                        {title}
                    </Typography>
                )}

                {branchSelector}
                {actions}
            </Toolbar>
        </AppBar>
    );
}
