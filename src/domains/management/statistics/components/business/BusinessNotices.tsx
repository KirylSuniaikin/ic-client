import React, {useMemo, useState} from "react";
import {Alert, Box, Button, IconButton, Typography, useMediaQuery, useTheme} from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ErrorSnackbar from "../../../../../shared/components/ErrorSnackbar";
import {isNoticeHidden} from "../../hooks/useNoticeDismissals";
import type {UseNoticeDismissals} from "../../hooks/useNoticeDismissals";
import type {BusinessNotice} from "../../types";

type Props = {
    /** Keyed notices, as reportNotices() gives them. */
    notices: BusinessNotice[];
    dismissals: UseNoticeDismissals;
};

const LINK_SX = {
    minWidth: 0, p: 0, verticalAlign: "baseline", textTransform: "none",
    fontSize: 13, fontWeight: 600, textDecoration: "underline",
} as const;

/**
 * The report's info notices. Each can be hidden for every owner, and comes back by itself once its
 * number goes up (60 uncosted lines hidden, 61 shows again).
 */
export default function BusinessNotices({notices, dismissals}: Props): React.JSX.Element | null {
    const theme = useTheme();
    const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
    const [showHidden, setShowHidden] = useState<boolean>(false);

    const items = useMemo(() => notices.map(notice => ({
        ...notice, hidden: isNoticeHidden(dismissals.dismissals, notice.key, notice.count),
    })), [notices, dismissals.dismissals]);

    if (!dismissals.settled) return null;
    const shown = items.filter(n => !n.hidden);
    const hidden = items.filter(n => n.hidden);
    const canUndo = dismissals.lastHidden !== null && hidden.some(n => n.key === dismissals.lastHidden);

    return (
        <Box sx={{mb: 1.5}} data-testid="business-notices">
            {shown.map(notice => (
                <Alert
                    key={notice.key}
                    severity="info"
                    sx={{mb: 1, borderRadius: 2, alignItems: "center", "& .MuiAlert-action": {pt: 0, mr: 0}}}
                    action={isPhone ? (
                        <IconButton
                            aria-label="Hide this note for all owners"
                            onClick={() => dismissals.hide(notice.key, notice.count)}
                            sx={{width: 44, height: 44, color: "inherit"}}
                        >
                            <CloseRoundedIcon fontSize="small"/>
                        </IconButton>
                    ) : (
                        <Button
                            aria-label="Hide this note for all owners"
                            onClick={() => dismissals.hide(notice.key, notice.count)}
                            endIcon={<CloseRoundedIcon fontSize="small"/>}
                            sx={{color: "inherit", textTransform: "none", fontWeight: 500, whiteSpace: "nowrap", borderRadius: 4}}
                        >
                            Hide for everyone
                        </Button>
                    )}
                >
                    {notice.text}
                </Alert>
            ))}

            {hidden.length > 0 && (
                <Typography component="div" sx={{fontSize: 13, color: "text.secondary", px: 0.5}} data-testid="hidden-notes-line">
                    {hidden.length === 1
                        ? "1 note hidden for all owners. It comes back if its number goes up."
                        : `${hidden.length} notes hidden for all owners. They come back if their number goes up.`}
                    {canUndo && <>{" "}<Button onClick={dismissals.undo} sx={LINK_SX}>Undo</Button></>}
                    {" "}
                    <Button onClick={() => setShowHidden(v => !v)} aria-expanded={showHidden} sx={LINK_SX}>
                        {showHidden ? "Close hidden notes" : "Show hidden notes"}
                    </Button>
                </Typography>
            )}

            {showHidden && hidden.length > 0 && (
                <Box component="ul" aria-label="Hidden notes" sx={{listStyle: "none", m: 0, mt: 1, p: 0}}>
                    {hidden.map(notice => (
                        <Box
                            component="li"
                            key={notice.key}
                            sx={{
                                display: "flex", alignItems: "center", gap: 1, mb: 0.75, px: 1.5, py: 0.5,
                                border: "1px dashed #d6d3d1", borderRadius: 2, fontSize: 13, color: "text.secondary",
                            }}
                        >
                            <Box sx={{flex: 1}}>{notice.text}</Box>
                            <Button
                                size="small"
                                onClick={() => dismissals.unhide(notice.key)}
                                aria-label={`Show again for all owners: ${notice.text}`}
                                sx={{textTransform: "none", whiteSpace: "nowrap", minHeight: 44, flex: "none"}}
                            >
                                Show again
                            </Button>
                        </Box>
                    ))}
                </Box>
            )}

            <ErrorSnackbar
                open={dismissals.error !== null}
                severity="error"
                message={dismissals.error ?? ""}
                handleClose={dismissals.clearError}
                duration={6000}
            />
        </Box>
    );
}
