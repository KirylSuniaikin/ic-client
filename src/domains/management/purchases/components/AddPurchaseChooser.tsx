import React, { useRef, useState } from "react";
import { Alert, Box, Button, ButtonBase, Stack, Typography } from "@mui/material";
import CameraAltRoundedIcon from "@mui/icons-material/CameraAltRounded";
import PhotoLibraryRoundedIcon from "@mui/icons-material/PhotoLibraryRounded";
import EditNoteRoundedIcon from "@mui/icons-material/EditNoteRounded";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import { BRAND, FlowSheet, plainButtonSx, useIsPhone } from "./FlowSheet";

type Props = {
    open: boolean;
    onClose: () => void;
    onTakePhoto: () => void;
    onFile: (file: File) => void;
    onManual: () => void;
    /** Why the last file was refused (not an image, undecodable...). */
    message?: string | null;
};

function OptionButton({
    icon, title, subtitle, primary, onClick, testId,
}: { icon: React.ReactNode; title: string; subtitle: string; primary?: boolean; onClick: () => void; testId: string }) {
    return (
        <ButtonBase
            onClick={onClick}
            data-testid={testId}
            sx={{
                width: "100%", minHeight: 64, borderRadius: 4, px: 2, py: 1.5, gap: 1.75, textAlign: "left",
                justifyContent: "flex-start", bgcolor: "background.paper", border: "1px solid rgba(0,0,0,0.08)",
                "&:hover": { bgcolor: "rgba(0,0,0,0.02)" },
            }}
        >
            <Box
                sx={{
                    width: 44, height: 44, borderRadius: "50%", display: "grid", placeItems: "center", flexShrink: 0,
                    bgcolor: primary ? `${BRAND}1f` : "rgba(0,0,0,0.05)", color: primary ? BRAND : "text.secondary",
                }}
            >
                {icon}
            </Box>
            <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
                <Typography variant="body2" color="text.secondary">{subtitle}</Typography>
            </Box>
        </ButtonBase>
    );
}

/**
 * "Add purchase" entry point: photo-first (camera / upload, read by the AI) with manual entry as
 * the plain third option. Bottom drawer on a phone; on desktop a dialog that also takes a dropped
 * file and offers the webcam.
 */
export function AddPurchaseChooser({ open, onClose, onTakePhoto, onFile, onManual, message }: Props) {
    const phone = useIsPhone();
    const inputRef = useRef<HTMLInputElement>(null);
    const [dragging, setDragging] = useState(false);

    const pick = () => inputRef.current?.click();

    return (
        <FlowSheet open={open} onClose={onClose} testId="add-purchase-chooser" ariaLabel="Add purchase">
            <Stack gap={1.5} sx={{ p: 2.5 }}>
                <Typography variant="h6" component="h2" sx={{ fontWeight: 800 }}>Add purchase</Typography>
                {message && <Alert severity="warning" sx={{ borderRadius: 3 }} data-testid="chooser-message">{message}</Alert>}

                {!phone && (
                    <Box
                        data-testid="drop-zone"
                        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={(e) => {
                            e.preventDefault();
                            setDragging(false);
                            const f = e.dataTransfer?.files?.[0];
                            if (f) onFile(f);
                        }}
                        sx={{
                            border: "2px dashed", borderColor: dragging ? BRAND : "rgba(0,0,0,0.2)", borderRadius: 4, p: 3,
                            textAlign: "center", bgcolor: dragging ? `${BRAND}0f` : "background.paper",
                        }}
                    >
                        <CloudUploadOutlinedIcon sx={{ fontSize: 36, color: "text.secondary" }} />
                        <Typography sx={{ fontWeight: 700 }}>Drop a photo here</Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>JPG, PNG or WebP</Typography>
                        <Button onClick={pick} variant="outlined" sx={{ ...plainButtonSx, minHeight: 44 }}>Choose file</Button>
                    </Box>
                )}

                <OptionButton
                    primary
                    testId="chooser-camera"
                    icon={<CameraAltRoundedIcon />}
                    title={phone ? "Take a photo" : "Use webcam"}
                    subtitle="The AI reads the receipt for you"
                    onClick={onTakePhoto}
                />
                {phone && (
                    <OptionButton
                        primary
                        testId="chooser-upload"
                        icon={<PhotoLibraryRoundedIcon />}
                        title="Upload a photo"
                        subtitle="Pick a receipt from your gallery"
                        onClick={pick}
                    />
                )}
                <OptionButton
                    testId="chooser-manual"
                    icon={<EditNoteRoundedIcon />}
                    title="Enter manually"
                    subtitle="Type the invoice in yourself"
                    onClick={onManual}
                />

                <input
                    ref={inputRef}
                    type="file"
                    accept="image/*"
                    hidden
                    data-testid="chooser-file-input"
                    onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) onFile(f);
                    }}
                />
            </Stack>
        </FlowSheet>
    );
}
