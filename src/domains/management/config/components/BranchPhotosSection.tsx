import React, { useEffect, useRef, useState } from "react";
import { Box, Button, CircularProgress, IconButton, Typography } from "@mui/material";
import AddPhotoAlternateRoundedIcon from "@mui/icons-material/AddPhotoAlternateRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";

import {
    deleteBranchPhoto,
    fetchBranchPhotos,
    reorderBranchPhotos,
    uploadBranchPhoto,
} from "../../../../shared/api/management";
import type { BranchPhotoTO } from "../../../../shared/api/management";
import { downscaleImage } from "../../../../shared/utils/imageCompress";
import { logger } from "../../../../shared/utils/logger";
import { BRAND_RED } from "../../../../shared/utils/theme";
import InfoHint from "../../statistics/components/business/InfoHint";

interface BranchPhotosSectionProps {
    branchId: string;
}

/** Mirrors the backend's limit, so the button stops offering what the server would refuse. */
export const MAX_BRANCH_PHOTOS = 10;

const ACCEPTED_TYPES = "image/jpeg,image/png,image/webp";

const TILE_BUTTON_SX = {
    bgcolor: "rgba(255,255,255,0.92)",
    color: "#3b352c",
    boxShadow: "0 2px 10px rgba(0,0,0,0.05)",
    "&:hover": { bgcolor: "#fff" },
    "&.Mui-disabled": { bgcolor: "rgba(255,255,255,0.6)" },
} as const;

function messageOf(error: unknown): string {
    return error instanceof Error ? error.message : "unknown error";
}

/**
 * The photos customers see for the scoped branch (branch list thumbnail, branch details), in the
 * order they are shown. Every change is saved at once: there is nothing to submit, so the Config
 * page's unsaved-changes guard is not involved.
 *
 * Laid out as a wrapping grid of 4:5 tiles, the shape the storefront shows them in: two across on a
 * phone, more on a PC. No popup is used; a delete is confirmed on the tile itself.
 */
export default function BranchPhotosSection({ branchId }: BranchPhotosSectionProps): JSX.Element {
    const [photos, setPhotos] = useState<BranchPhotoTO[] | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [confirmingId, setConfirmingId] = useState<number | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Switching branches must show that branch's photos, never leave the previous branch's on screen.
    useEffect(() => {
        let cancelled = false;
        setPhotos(null);
        setError(null);
        setConfirmingId(null);
        fetchBranchPhotos(branchId)
            .then((loaded) => {
                if (!cancelled) setPhotos(loaded);
            })
            .catch((e: unknown) => {
                if (cancelled) return;
                setError(`Could not load the photos: ${messageOf(e)}`);
                logger.error("fetchBranchPhotos failed:", e);
            });
        return () => {
            cancelled = true;
        };
    }, [branchId]);

    async function handleFilePicked(event: React.ChangeEvent<HTMLInputElement>): Promise<void> {
        const file = event.target.files?.[0];
        // Cleared so picking the same file again still fires a change.
        event.target.value = "";
        if (file === undefined) return;

        setBusy(true);
        setError(null);
        try {
            const compressed = await downscaleImage(file);
            const added = await uploadBranchPhoto(branchId, compressed);
            setPhotos((prev) => [...(prev ?? []), added]);
        } catch (e) {
            setError(`Could not add the photo: ${messageOf(e)}`);
            logger.error("uploadBranchPhoto failed:", e);
        } finally {
            setBusy(false);
        }
    }

    async function handleDelete(photoId: number): Promise<void> {
        setBusy(true);
        setError(null);
        setConfirmingId(null);
        try {
            await deleteBranchPhoto(branchId, photoId);
            setPhotos((prev) => (prev ?? []).filter((photo) => photo.id !== photoId));
        } catch (e) {
            setError(`Could not delete the photo: ${messageOf(e)}`);
            logger.error("deleteBranchPhoto failed:", e);
        } finally {
            setBusy(false);
        }
    }

    async function handleMove(index: number, offset: -1 | 1): Promise<void> {
        if (photos === null) return;
        const target = index + offset;
        if (target < 0 || target >= photos.length) return;
        const reordered = [...photos];
        [reordered[index], reordered[target]] = [reordered[target], reordered[index]];

        setBusy(true);
        setError(null);
        setConfirmingId(null);
        // Optimistic, then reverted on failure: the tiles moving is the only feedback there is.
        setPhotos(reordered);
        try {
            setPhotos(await reorderBranchPhotos(branchId, reordered.map((photo) => photo.id)));
        } catch (e) {
            setPhotos(photos);
            setError(`Could not change the order: ${messageOf(e)}`);
            logger.error("reorderBranchPhotos failed:", e);
        } finally {
            setBusy(false);
        }
    }

    const full = photos !== null && photos.length >= MAX_BRANCH_PHOTOS;

    return (
        <Box
            sx={{
                backgroundColor: "#fff",
                borderRadius: 2,
                boxShadow: "0 1px 4px rgba(0,0,0,0.1)",
                p: 2,
                mb: 2,
            }}
        >
            {/* Wraps, so the button drops under the title on a narrow phone instead of squeezing it. */}
            <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, mb: 2 }}>
                <Typography variant="h6" fontWeight="bold">
                    Branch photos
                </Typography>
                <InfoHint
                    label="branch photos"
                    text="Customers see these in the branch list and the branch details. The first photo is the cover. Portrait photos (4:5) fit best."
                />
                {photos !== null && (
                    <Typography variant="body2" color="text.secondary" data-testid="branch-photos-count">
                        {photos.length}/{MAX_BRANCH_PHOTOS}
                    </Typography>
                )}
                <Box sx={{ flex: 1 }} />
                {busy && <CircularProgress size={20} aria-label="Saving photos" />}
                <Button
                    variant="outlined"
                    size="small"
                    startIcon={<AddPhotoAlternateRoundedIcon />}
                    disabled={photos === null || busy || full}
                    onClick={() => fileInputRef.current?.click()}
                    sx={{ textTransform: "none", fontWeight: 700, borderRadius: 999, flexShrink: 0 }}
                >
                    Add photo
                </Button>
                <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_TYPES}
                    hidden
                    data-testid="branch-photo-input"
                    onChange={(event) => { void handleFilePicked(event); }}
                />
            </Box>

            {error !== null && (
                <Typography role="alert" variant="body2" sx={{ mb: 2, color: BRAND_RED }}>
                    {error}
                </Typography>
            )}

            {photos === null && error === null && (
                <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
                    <CircularProgress size={24} aria-label="Loading photos" />
                </Box>
            )}

            {photos !== null && photos.length === 0 && (
                <Typography variant="body2" color="text.secondary">
                    No photos yet
                </Typography>
            )}

            {photos !== null && photos.length > 0 && (
                <Box
                    component="ul"
                    aria-label="Branch photos"
                    sx={{
                        listStyle: "none",
                        m: 0,
                        p: 0,
                        display: "grid",
                        gap: 1.5,
                        gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(auto-fill, 160px)" },
                    }}
                >
                    {photos.map((photo, index) => {
                        const n = index + 1;
                        return (
                            <Box
                                component="li"
                                key={photo.id}
                                data-testid={`branch-photo-${photo.id}`}
                                sx={{
                                    position: "relative",
                                    aspectRatio: "4 / 5",
                                    borderRadius: 4,
                                    overflow: "hidden",
                                    border: "1px solid #f1eae4",
                                    bgcolor: "#f4ede8",
                                }}
                            >
                                <Box
                                    component="img"
                                    src={photo.url}
                                    alt={`Photo ${n}`}
                                    loading="lazy"
                                    sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                                />
                                {index === 0 && (
                                    <Typography
                                        variant="caption"
                                        sx={{
                                            position: "absolute", top: 8, insetInlineStart: 8, px: 1, py: 0.25,
                                            borderRadius: 999, bgcolor: BRAND_RED, color: "#fff", fontWeight: 700,
                                        }}
                                    >
                                        Cover
                                    </Typography>
                                )}
                                <Box
                                    sx={{
                                        position: "absolute", bottom: 8, insetInline: 8,
                                        display: "flex", justifyContent: "space-between", gap: 0.5,
                                    }}
                                >
                                    {confirmingId === photo.id ? (
                                        <>
                                            <IconButton
                                                size="small"
                                                aria-label={`Confirm deleting photo ${n}`}
                                                disabled={busy}
                                                onClick={() => { void handleDelete(photo.id); }}
                                                sx={{ ...TILE_BUTTON_SX, bgcolor: BRAND_RED, color: "#fff", "&:hover": { bgcolor: BRAND_RED } }}
                                            >
                                                <CheckRoundedIcon fontSize="small" />
                                            </IconButton>
                                            <IconButton
                                                size="small"
                                                aria-label={`Keep photo ${n}`}
                                                onClick={() => setConfirmingId(null)}
                                                sx={TILE_BUTTON_SX}
                                            >
                                                <CloseRoundedIcon fontSize="small" />
                                            </IconButton>
                                        </>
                                    ) : (
                                        <>
                                            <Box sx={{ display: "flex", gap: 0.5 }}>
                                                <IconButton
                                                    size="small"
                                                    aria-label={`Move photo ${n} earlier`}
                                                    disabled={busy || index === 0}
                                                    onClick={() => { void handleMove(index, -1); }}
                                                    sx={TILE_BUTTON_SX}
                                                >
                                                    <ChevronLeftRoundedIcon fontSize="small" />
                                                </IconButton>
                                                <IconButton
                                                    size="small"
                                                    aria-label={`Move photo ${n} later`}
                                                    disabled={busy || index === photos.length - 1}
                                                    onClick={() => { void handleMove(index, 1); }}
                                                    sx={TILE_BUTTON_SX}
                                                >
                                                    <ChevronRightRoundedIcon fontSize="small" />
                                                </IconButton>
                                            </Box>
                                            <IconButton
                                                size="small"
                                                aria-label={`Delete photo ${n}`}
                                                disabled={busy}
                                                onClick={() => setConfirmingId(photo.id)}
                                                sx={{ ...TILE_BUTTON_SX, color: BRAND_RED }}
                                            >
                                                <DeleteOutlineRoundedIcon fontSize="small" />
                                            </IconButton>
                                        </>
                                    )}
                                </Box>
                            </Box>
                        );
                    })}
                </Box>
            )}
        </Box>
    );
}
