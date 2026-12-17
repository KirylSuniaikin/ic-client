import React, { useCallback, useEffect, useRef, useState } from "react";
import { Box, Button, Dialog, Drawer, IconButton, Menu, MenuItem, Typography } from "@mui/material";
import ArrowBackIosNewRoundedIcon from "@mui/icons-material/ArrowBackIosNewRounded";
import MoreHorizRoundedIcon from "@mui/icons-material/MoreHorizRounded";
import { logger } from "../../../../shared/utils/logger";
import { PURCHASE_DRAWER_Z, useIsPhone } from "./FlowSheet";

type Props = {
    open: boolean;
    onClose: () => void;
    /** A photo was taken, or picked from the gallery / the system camera fallback. */
    onCapture: (file: Blob) => void;
};

const glass = {
    width: 48, height: 48, color: "#fff", bgcolor: "rgba(255,255,255,0.22)", backdropFilter: "blur(10px)",
    border: "1px solid rgba(255,255,255,0.28)", "&:hover": { bgcolor: "rgba(255,255,255,0.34)" },
} as const;

type TorchTrack = Omit<MediaStreamTrack, "getCapabilities"> & {
    getCapabilities?: () => { torch?: boolean };
};

function CameraBody({ onClose, onCapture }: Omit<Props, "open">) {
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const fallbackInput = useRef<HTMLInputElement>(null);
    const galleryInput = useRef<HTMLInputElement>(null);
    const [ready, setReady] = useState(false);
    const [unavailable, setUnavailable] = useState(false);
    const [torchSupported, setTorchSupported] = useState(false);
    const [torchOn, setTorchOn] = useState(false);
    const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

    const stop = useCallback(() => {
        streamRef.current?.getTracks().forEach(t => t.stop());
        streamRef.current = null;
    }, []);

    useEffect(() => {
        let alive = true;
        const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
        if (!md?.getUserMedia) { setUnavailable(true); return; }
        md.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })
            .then(stream => {
                if (!alive) { stream.getTracks().forEach(t => t.stop()); return; }
                streamRef.current = stream;
                const track = stream.getVideoTracks()[0] as unknown as TorchTrack | undefined;
                setTorchSupported(Boolean(track?.getCapabilities?.().torch));
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                    void videoRef.current.play?.().catch(() => undefined);
                }
                setReady(true);
            })
            .catch(e => {
                logger.warn(e instanceof Error ? e.message : "camera unavailable");
                if (alive) setUnavailable(true);
            });
        return () => { alive = false; stop(); };
    }, [stop]);

    const shoot = () => {
        const v = videoRef.current;
        if (!v || !v.videoWidth) return;
        const c = document.createElement("canvas");
        c.width = v.videoWidth;
        c.height = v.videoHeight;
        c.getContext("2d")?.drawImage(v, 0, 0);
        c.toBlob(b => { if (b) { stop(); onCapture(b); } }, "image/jpeg", 0.92);
    };

    const toggleTorch = async () => {
        const track = streamRef.current?.getVideoTracks()[0];
        setMenuAnchor(null);
        try {
            await track?.applyConstraints({ advanced: [{ torch: !torchOn } as MediaTrackConstraintSet] });
            setTorchOn(on => !on);
        } catch (e) {
            logger.warn(e instanceof Error ? e.message : "torch failed");
        }
    };

    const fileChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (f) { stop(); onCapture(f); }
    };

    return (
        <Box data-testid="camera-body" sx={{ position: "relative", flex: 1, minHeight: 0, bgcolor: "#111", overflow: "hidden", borderRadius: "inherit" }}>
            <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                data-testid="camera-video"
                style={{ width: "100%", height: "100%", objectFit: "cover", display: unavailable ? "none" : "block" }}
            />

            {unavailable && (
                <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", p: 3, textAlign: "center", color: "#fff" }}>
                    <Box>
                        <Typography sx={{ fontWeight: 700, mb: 0.5 }}>We can't open the camera here</Typography>
                        <Typography variant="body2" sx={{ opacity: 0.8, mb: 2 }}>
                            Camera access is blocked or not available on this device. You can take the photo with your
                            camera app or pick one from your gallery instead.
                        </Typography>
                        <Button
                            variant="contained"
                            disableElevation
                            onClick={() => fallbackInput.current?.click()}
                            sx={{ borderRadius: 4, textTransform: "none", fontWeight: 700, bgcolor: "#fff", color: "#111", minHeight: 48, "&:hover": { bgcolor: "#eee" } }}
                        >
                            Open camera app
                        </Button>
                    </Box>
                </Box>
            )}

            {!unavailable && (
                <Box
                    sx={{
                        position: "absolute", top: 28, left: "50%", transform: "translateX(-50%)", px: 1.75, py: 0.75,
                        borderRadius: 99, color: "#fff", bgcolor: "rgba(0,0,0,0.45)", backdropFilter: "blur(8px)",
                        fontSize: 13, fontWeight: 600, whiteSpace: "nowrap",
                    }}
                >
                    Fit the whole receipt in the frame
                </Box>
            )}

            <Box sx={{ position: "absolute", left: 0, right: 0, bottom: 20, px: 3, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <IconButton aria-label="Close camera" data-testid="camera-close" onClick={onClose} sx={glass}>
                    <ArrowBackIosNewRoundedIcon fontSize="small" />
                </IconButton>
                <IconButton
                    aria-label="Take photo"
                    data-testid="camera-shutter"
                    onClick={shoot}
                    disabled={!ready}
                    sx={{
                        width: 72, height: 72, bgcolor: "#fff", border: "5px solid rgba(255,255,255,0.55)", backgroundClip: "padding-box",
                        "&:hover": { bgcolor: "#f1f1f1" }, "&.Mui-disabled": { bgcolor: "rgba(255,255,255,0.4)" },
                    }}
                />
                <IconButton aria-label="More camera options" data-testid="camera-more" onClick={(e) => setMenuAnchor(e.currentTarget)} sx={glass}>
                    <MoreHorizRoundedIcon />
                </IconButton>
            </Box>

            <Menu anchorEl={menuAnchor} open={menuAnchor !== null} onClose={() => setMenuAnchor(null)}>
                <MenuItem onClick={() => { setMenuAnchor(null); galleryInput.current?.click(); }}>Choose from gallery</MenuItem>
                {torchSupported && <MenuItem onClick={toggleTorch}>{torchOn ? "Turn flash off" : "Turn flash on"}</MenuItem>}
            </Menu>

            <input ref={galleryInput} type="file" accept="image/*" hidden data-testid="camera-gallery-input" onChange={fileChosen} />
            <input ref={fallbackInput} type="file" accept="image/*" capture="environment" hidden data-testid="camera-fallback-input" onChange={fileChosen} />
        </Box>
    );
}

/**
 * Live camera as a bottom drawer on phones (about 60% of the screen, inset from the sides, big
 * rounded corners, no header) and as a centred dialog on desktop ("Use webcam"). The video stream
 * is only opened while mounted, and every track is stopped on close/unmount.
 */
export function CameraDrawer({ open, onClose, onCapture }: Props) {
    const phone = useIsPhone();
    if (phone) {
        return (
            <Drawer
                anchor="bottom"
                open={open}
                onClose={onClose}
                // Above the full-screen purchase page (a Dialog, z 1300); a Drawer defaults to 1200 and would open behind it.
                sx={{ zIndex: PURCHASE_DRAWER_Z }}
                PaperProps={{
                    "aria-label": "Camera",
                    "data-testid": "camera-drawer",
                    sx: {
                        left: 6, right: 6, bottom: 6, width: "auto", height: "60dvh", borderRadius: "40px",
                        bgcolor: "#111", overflow: "hidden", display: "flex", flexDirection: "column",
                    },
                } as object}
            >
                <Box sx={{ position: "absolute", top: 8, left: "50%", transform: "translateX(-50%)", width: 40, height: 5, borderRadius: 3, bgcolor: "rgba(255,255,255,0.55)", zIndex: 2 }} />
                {open && <CameraBody onClose={onClose} onCapture={onCapture} />}
            </Drawer>
        );
    }
    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullWidth
            maxWidth="sm"
            aria-label="Camera"
            PaperProps={{ sx: { borderRadius: 4, overflow: "hidden", height: 520, display: "flex", flexDirection: "column" }, "data-testid": "camera-drawer" } as object}
        >
            {open && <CameraBody onClose={onClose} onCapture={onCapture} />}
        </Dialog>
    );
}

