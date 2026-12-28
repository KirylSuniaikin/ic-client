import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Box, Button, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ADMIN_TEXT_MUTED } from "../../management/_shared/components/adminStyles";
import { fetchLearningImage } from "../api";
import { useLearningImageUrl } from "../hooks/useLearningImageUrl";
import { formatDuration, resumePosition } from "../utils/lessonProgress";
import type { LessonProgressTO, LessonVideoTO } from "../types";

interface LessonVideoProps {
    video: LessonVideoTO;
    posterPath: string | null;
    progress: LessonProgressTO;
    onPosition: (seconds: number, flush: boolean) => void;
    /** The element failed (an expired URL): the player re-fetches the lesson once. */
    onError: () => void;
    /** Playing → true; paused, ended or unmounted → false. */
    onPlayingChange?: (playing: boolean) => void;
    fetchImage?: (path: string) => Promise<Blob>;
}

export function LessonVideo({
    video,
    posterPath,
    progress,
    onPosition,
    onError,
    onPlayingChange,
    fetchImage = fetchLearningImage,
}: LessonVideoProps): React.JSX.Element {
    const { t } = useTranslation("learning");
    const element = useRef<HTMLVideoElement>(null);
    const firstLoad = useRef(true);
    const restoreAt = useRef<number | null>(null);
    const [resumedAt, setResumedAt] = useState<number | null>(null);
    const { url: poster } = useLearningImageUrl(posterPath, fetchImage);

    const playingChange = useRef(onPlayingChange);
    playingChange.current = onPlayingChange;
    useEffect(() => () => playingChange.current?.(false), []);

    const onLoadedMetadata = (): void => {
        const el = element.current;
        if (el === null) return;
        if (restoreAt.current !== null) {
            el.currentTime = restoreAt.current;
            restoreAt.current = null;
            return;
        }
        if (!firstLoad.current) return;
        firstLoad.current = false;
        const position = resumePosition(progress, video.durationSeconds);
        if (position > 0) {
            el.currentTime = position;
            setResumedAt(position);
        }
    };

    const startOver = (): void => {
        if (element.current !== null) element.current.currentTime = 0;
        setResumedAt(null);
    };

    return (
        <Box>
            <Box
                component="video"
                ref={element}
                data-testid="learn-video"
                src={video.url}
                poster={poster ?? undefined}
                controls
                playsInline
                preload="metadata"
                onLoadedMetadata={onLoadedMetadata}
                onTimeUpdate={() => onPosition(element.current?.currentTime ?? 0, false)}
                onPlay={() => onPlayingChange?.(true)}
                onPause={() => {
                    onPlayingChange?.(false);
                    onPosition(element.current?.currentTime ?? 0, true);
                }}
                onEnded={() => {
                    onPlayingChange?.(false);
                    onPosition(Math.ceil(video.durationSeconds), true);
                }}
                onError={() => {
                    restoreAt.current = element.current?.currentTime ?? null;
                    onError();
                }}
                sx={{
                    display: "block",
                    width: "100%",
                    bgcolor: "#000",
                    borderRadius: "12px",
                    maxHeight: "56dvh",
                    "@media (max-height: 640px) and (orientation: landscape)": { maxHeight: "calc(100dvh - 180px)" },
                }}
            />
            {resumedAt !== null && (
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 0.5 }} data-testid="learn-resumed">
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                        {t("player.resumedAt", { time: formatDuration(resumedAt) })}
                    </Typography>
                    <Button size="small" sx={{ textTransform: "none", fontWeight: 600 }} onClick={startOver}>
                        {t("player.startOver")}
                    </Button>
                </Box>
            )}
        </Box>
    );
}
