import * as React from "react";
import { Box, alpha } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import ListAltRoundedIcon from "@mui/icons-material/ListAltRounded";
import PlayCircleOutlineRoundedIcon from "@mui/icons-material/PlayCircleOutlineRounded";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import { ADMIN_TEXT_MUTED } from "../../management/_shared/components/adminStyles";
import { fetchLearningImage } from "../api";
import { useLearningImageUrl } from "../hooks/useLearningImageUrl";
import type { LessonCoverKind } from "../utils/lessonCover";

interface LearningImageProps {
    path: string | null;
    alt: string;
    sx?: SxProps<Theme>;
    /** Reads an API path with the session that may see it; the staff session by default. */
    fetchImage?: (path: string) => Promise<Blob>;
    /** A lesson cover: with no picture (or a failed fetch) show the kind tile instead of the grey placeholder. */
    kind?: LessonCoverKind;
}

/** A lesson picture: straight from the media CDN, or for an API path fetched with the session (see useLearningImageUrl). */
export function LearningImage({ path, alt, sx, fetchImage = fetchLearningImage, kind }: LearningImageProps): React.JSX.Element {
    const { url, onError } = useLearningImageUrl(path, fetchImage);
    if (url === null && kind !== undefined) {
        const Icon = kind === "video" ? PlayCircleOutlineRoundedIcon : ListAltRoundedIcon;
        return (
            <Box
                aria-hidden
                data-testid="learning-cover-tile"
                data-kind={kind}
                sx={[
                    (theme) => {
                        const accent = theme.palette.primary.main;
                        return {
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: accent,
                            overflow: "hidden",
                            background: `linear-gradient(135deg, ${alpha(accent, 0.22)}, ${alpha(accent, 0.08)})`,
                        };
                    },
                    ...(Array.isArray(sx) ? sx : [sx]),
                ]}
            >
                <Icon />
            </Box>
        );
    }
    if (url === null) {
        return (
            <Box
                aria-hidden
                data-testid="learning-image-placeholder"
                sx={[
                    {
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        bgcolor: "action.hover",
                        color: ADMIN_TEXT_MUTED,
                        overflow: "hidden",
                    },
                    ...(Array.isArray(sx) ? sx : [sx]),
                ]}
            >
                <ImageOutlinedIcon fontSize="small" />
            </Box>
        );
    }
    return <Box component="img" src={url} alt={alt} onError={onError} data-testid="learning-image" sx={sx} />;
}
