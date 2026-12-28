import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Box, Button, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useTranslation } from "react-i18next";
import { ADMIN_TEXT_MUTED } from "../../management/_shared/components/adminStyles";
import { localizedName } from "../utils/localizedName";
import type { LessonStepTO } from "../types";
import { LearningImage } from "./LearningImage";

const SWIPE_DISTANCE = 48;

interface LessonStepsProps {
    steps: LessonStepTO[];
    startIndex: number;
    /** Called when a step becomes visible, the first one included. */
    onStepShown: (index: number) => void;
    fetchImage?: (path: string) => Promise<Blob>;
}

/** One step at a time. The text is rendered as text (never HTML); it carries `dir="auto"` so English-only content reads left to right inside the Arabic UI. */
export function LessonSteps({ steps, startIndex, onStepShown, fetchImage }: LessonStepsProps): React.JSX.Element {
    const { t, i18n } = useTranslation("learning");
    const rtl = useTheme().direction === "rtl";
    const last = steps.length - 1;
    const [index, setIndex] = useState(Math.max(0, Math.min(startIndex, last)));
    const swipeStart = useRef<{ x: number; y: number } | null>(null);
    const step = steps[index];

    useEffect(() => {
        onStepShown(index);
    }, [index, onStepShown]);

    const go = (delta: number): void => setIndex((i) => Math.max(0, Math.min(last, i + delta)));
    // In RTL the "forward" direction points left, so a left swipe goes back and ArrowLeft goes forward.
    const forwardSign = rtl ? 1 : -1;

    const onKeyDown = (e: React.KeyboardEvent): void => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        const rightward = e.key === "ArrowRight";
        go(rightward === !rtl ? 1 : -1);
    };

    const onPointerUp = (e: React.PointerEvent): void => {
        const start = swipeStart.current;
        swipeStart.current = null;
        if (start === null) return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) <= Math.abs(dy)) return;
        go(Math.sign(dx) === forwardSign ? 1 : -1);
    };

    if (step === undefined) return <></>;
    const text = localizedName(step.text, step.textAr, i18n.language);

    return (
        <Box
            data-testid="learn-steps"
            tabIndex={0}
            aria-label={t("player.steps")}
            onKeyDown={onKeyDown}
            onPointerDown={(e) => {
                swipeStart.current = { x: e.clientX, y: e.clientY };
            }}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
                swipeStart.current = null;
            }}
            sx={{ touchAction: "pan-y", outline: "none" }}
        >
            {step.imagePath !== null && (
                <LearningImage
                    path={step.imagePath}
                    alt=""
                    fetchImage={fetchImage}
                    sx={{
                        display: "block",
                        width: "100%",
                        aspectRatio: "16 / 9",
                        objectFit: "contain",
                        bgcolor: "action.hover",
                        borderRadius: "12px",
                        mb: 1.5,
                    }}
                />
            )}
            <Typography
                data-testid="learn-step-text"
                dir="auto"
                sx={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}
            >
                {text}
            </Typography>
            <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, mt: 1.5 }} data-testid="learn-step-counter">
                {t("player.stepOf", { step: index + 1, total: steps.length })}
            </Typography>
            <Box sx={{ display: "flex", gap: 1, mt: 1 }}>
                <Button
                    variant="outlined"
                    color="inherit"
                    disabled={index === 0}
                    onClick={() => go(-1)}
                    sx={{ textTransform: "none", fontWeight: 600 }}
                >
                    {t("player.previous")}
                </Button>
                <Button
                    variant="contained"
                    onClick={() => (index === last ? onStepShown(last) : go(1))}
                    sx={{ textTransform: "none", fontWeight: 700 }}
                >
                    {index === last ? t("player.finish") : t("player.next")}
                </Button>
            </Box>
        </Box>
    );
}
