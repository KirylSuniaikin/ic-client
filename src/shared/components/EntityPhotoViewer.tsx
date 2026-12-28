import React, { useState } from "react";
import { Box, CircularProgress, Dialog, Drawer, IconButton, Typography, useMediaQuery } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import CloseIcon from "@mui/icons-material/Close";
import { useAuthImageUrl } from "../hooks/useAuthImageUrl";
import { desktopDialogPaperSx } from "../utils/desktopDialog";

type Props = {
    open: boolean;
    onClose: () => void;
    /** Not yet uploaded — shown straight from memory, no request. */
    blob: Blob | null;
    /** Server-side row id; only fetched when there is no local blob. */
    serverId: number | null;
    /** Fetches the stored photo. Returns null when the row has none. */
    fetchImage: (serverId: number) => Promise<Blob | null>;
    /** Heading, e.g. "Invoice photo". */
    title: string;
    /** Prefix for the rendered image's data-testid, e.g. "invoice-image". */
    testIdPrefix: string;
};

/**
 * Full-size view of one stored photo, for any entity that has one.
 *
 * The image cannot be loaded with a plain <img src="/api/...">: the JWT lives in localStorage and
 * is attached by authFetch, so a browser-issued image request carries no credential and gets a
 * 401. Bytes are fetched, turned into an object URL, and revoked on cleanup.
 */
export function EntityPhotoViewer({ open, onClose, blob, serverId, fetchImage, title, testIdPrefix }: Props) {
    const { url, loading, error } = useAuthImageUrl(open, blob, serverId, fetchImage);
    // Tablet and PC: a dialog sized to the viewport, so an invoice can actually be read — the
    // 500px bottom sheet shrank it to a thumbnail. From `sm` (600px), like ResponsiveSheet, so a
    // portrait iPad gets it too; a phone keeps the bottom sheet.
    const isDesktop = useMediaQuery(useTheme().breakpoints.up("sm"), { noSsr: true });
    // Fit-to-window can still be too small for a dense invoice: a click shows the photo at its real
    // pixel size, scrollable, and a second click fits it again. Every opening starts fitted.
    const [zoomed, setZoomed] = useState(false);
    const close = (): void => {
        setZoomed(false);
        onClose();
    };

    if (isDesktop) {
        return (
            <Dialog
                open={open}
                onClose={close}
                maxWidth={false}
                aria-labelledby={`${testIdPrefix}-viewer-title`}
                sx={{ zIndex: 1400 }}
                slotProps={{ paper: { elevation: 0, sx: desktopDialogPaperSx(1600, "90vh") } }}
            >
                <Box sx={{ display: "flex", alignItems: "center", px: 3, pt: 2, pb: 1 }}>
                    <Typography id={`${testIdPrefix}-viewer-title`} variant="h6" fontWeight="bold" sx={{ flex: 1 }}>
                        {title}
                    </Typography>
                    <IconButton aria-label="Close" onClick={close} sx={{ color: "#8a8f98" }}>
                        <CloseIcon />
                    </IconButton>
                </Box>

                <Box
                    data-testid={`${testIdPrefix}-viewer-area`}
                    sx={{
                        position: "relative", flex: 1, minHeight: 0, mx: 3, mb: 3,
                        display: zoomed ? "block" : "grid", placeItems: "center", overflow: zoomed ? "auto" : "hidden",
                    }}
                >
                    {loading && <CircularProgress />}

                    {error && !loading && (
                        <Typography color="error" sx={{ textAlign: "center" }}>{error}</Typography>
                    )}

                    {url && !loading && (
                        <Box
                            component="img"
                            src={url}
                            alt={title}
                            data-testid={`${testIdPrefix}-full`}
                            aria-pressed={zoomed}
                            onClick={() => setZoomed(z => !z)}
                            // Fitted: pinned to the area rather than sized by its content, so contain
                            // scales a tall phone photo of an invoice down to the viewport, never past it.
                            sx={zoomed
                                ? { display: "block", maxWidth: "none", cursor: "zoom-out" }
                                : { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", display: "block", cursor: "zoom-in" }}
                        />
                    )}
                </Box>
            </Dialog>
        );
    }

    return (
        <Drawer
            anchor="bottom"
            open={open}
            onClose={onClose}
            sx={{ zIndex: 1400 }}
            PaperProps={{
                sx: {
                    borderTopLeftRadius: 16,
                    borderTopRightRadius: 16,
                    maxWidth: { sm: 500 },
                    mx: { sm: "auto" },
                    maxHeight: "90vh",
                    overflowY: "auto",
                },
            }}
        >
            {/* Sticky: a tall screenshot is longer than the sheet, and Close must stay in reach
                without scrolling to the end of it. */}
            <Box
                data-testid={`${testIdPrefix}-viewer-header`}
                sx={{ position: "sticky", top: 0, zIndex: 1, bgcolor: "background.paper", px: 3, pt: 3, pb: 1 }}
            >
                <Box sx={{ width: 40, height: 4, bgcolor: "grey.300", borderRadius: 2, mx: "auto", mb: 1 }} />
                <Box sx={{ display: "flex", alignItems: "center" }}>
                    <Typography variant="h6" fontWeight="bold" sx={{ flex: 1 }}>
                        {title}
                    </Typography>
                    <IconButton aria-label="Close" onClick={onClose} sx={{ width: 44, height: 44, mr: -1.5, color: "#8a8f98" }}>
                        <CloseIcon />
                    </IconButton>
                </Box>
            </Box>

            <Box sx={{ px: 3, pb: 4 }}>

                {loading && (
                    <Box sx={{ display: "grid", placeItems: "center", py: 4 }}>
                        <CircularProgress />
                    </Box>
                )}

                {error && !loading && (
                    <Typography color="error" sx={{ textAlign: "center", py: 2 }}>{error}</Typography>
                )}

                {url && !loading && (
                    <Box
                        component="img"
                        src={url}
                        alt={title}
                        data-testid={`${testIdPrefix}-full`}
                        sx={{ width: "100%", maxWidth: "100%", borderRadius: 2, display: "block" }}
                    />
                )}
            </Box>
        </Drawer>
    );
}
