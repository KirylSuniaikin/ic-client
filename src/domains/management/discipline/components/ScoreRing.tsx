import React, { useEffect, useState } from "react";
import { Box, Typography, useMediaQuery } from "@mui/material";
import { grey } from "@mui/material/colors";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import PriorityHighRoundedIcon from "@mui/icons-material/PriorityHighRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { useScoreRingAnimation } from "../hooks/useScoreRingAnimation";
import type { DisciplineZone } from "../types";
import { ZONE_STYLE, zoneTextColor } from "../zone";

export type ScoreRingProps = {
    score: number;
    zone: DisciplineZone;
    size: "lg" | "sm";
    animate?: boolean;
    testId?: string;
};

const GEOMETRY = {
    lg: { box: 210, stroke: 16, font: 64, longFont: 46 },
    sm: { box: 40, stroke: 4, font: 13, longFont: 10 },
} as const;

const clampScore = (score: number): number => Math.min(100, Math.max(0, score));

const BadgeMark: React.FC<{ zone: DisciplineZone }> = ({ zone }) => {
    const sx = { fontSize: 22, color: ZONE_STYLE[zone].bg };
    if (zone === "GREEN") return <CheckRoundedIcon sx={sx} />;
    if (zone === "RED") return <CloseRoundedIcon sx={sx} />;
    return <PriorityHighRoundedIcon sx={sx} />;
};

type RingGraphicProps = {
    score: number;
    zone: DisciplineZone;
    size: "lg" | "sm";
    fraction: number;
    shownScore: number;
    transition: string | undefined;
    testId: string;
};

const RingGraphic: React.FC<RingGraphicProps> = ({ zone, size, fraction, shownScore, transition, testId, score }) => {
    const { box, stroke, font, longFont } = GEOMETRY[size];
    const radius = (box - stroke) / 2;
    const circumference = 2 * Math.PI * radius;
    const long = String(score).length >= 3;
    return (
        <Box sx={{ position: "relative", width: box, height: box, flexShrink: 0 }}>
            <svg width={box} height={box} viewBox={`0 0 ${box} ${box}`} aria-hidden="true" style={{ transform: "rotate(-90deg)" }}>
                <circle cx={box / 2} cy={box / 2} r={radius} fill="none" stroke={grey[200]} strokeWidth={stroke} />
                <circle
                    data-testid={`${testId}-arc`}
                    cx={box / 2}
                    cy={box / 2}
                    r={radius}
                    fill="none"
                    stroke={ZONE_STYLE[zone].bg}
                    strokeWidth={stroke}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - fraction)}
                    style={transition ? { transition } : undefined}
                />
            </svg>
            <Typography
                component="span"
                data-testid={`${testId}-value`}
                sx={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: size === "lg" ? 800 : 700,
                    fontSize: long ? longFont : font,
                    lineHeight: 1,
                    color: "#3b352c",
                }}
            >
                {shownScore}
            </Typography>
        </Box>
    );
};

// The badge sits where the arc ends, so its position reads as the score (top = 100, right = 25).
const BADGE_SIZE = 36;
export const badgePosition = (score: number): { left: number; top: number } => {
    const { box, stroke } = GEOMETRY.lg;
    const radius = (box - stroke) / 2;
    const angle = 2 * Math.PI * (clampScore(score) / 100);
    return {
        left: box / 2 + radius * Math.sin(angle) - BADGE_SIZE / 2,
        top: box / 2 - radius * Math.cos(angle) - BADGE_SIZE / 2,
    };
};

const LargeRing: React.FC<ScoreRingProps & { testId: string }> = ({ score, zone, animate = true, testId }) => {
    const { eased, displayScore, settled } = useScoreRingAnimation(score, animate);
    const badge = badgePosition(score);
    return (
        <Box data-testid={testId} data-zone={zone} sx={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <Box sx={{ position: "relative" }}>
                <RingGraphic
                    score={score}
                    zone={zone}
                    size="lg"
                    fraction={(clampScore(score) / 100) * eased}
                    shownScore={displayScore}
                    transition={undefined}
                    testId={testId}
                />
                {settled && (
                    <Box
                        data-testid={`${testId}-badge`}
                        sx={{
                            position: "absolute",
                            left: badge.left,
                            top: badge.top,
                            width: BADGE_SIZE,
                            height: BADGE_SIZE,
                            borderRadius: "50%",
                            bgcolor: "#fff",
                            boxShadow: "0 2px 8px rgba(0,0,0,0.18)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            "@keyframes ringBadgePop": {
                                "0%": { transform: "scale(0)" },
                                "70%": { transform: "scale(1.15)" },
                                "100%": { transform: "scale(1)" },
                            },
                            animation: "ringBadgePop 300ms ease-out",
                            "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                        }}
                    >
                        <BadgeMark zone={zone} />
                    </Box>
                )}
            </Box>
            {settled && (
                <Typography
                    data-testid={`${testId}-label`}
                    sx={{
                        mt: 1.5,
                        fontWeight: 700,
                        fontSize: 18,
                        color: zoneTextColor(zone),
                        "@keyframes ringLabelFade": { from: { opacity: 0 }, to: { opacity: 1 } },
                        animation: "ringLabelFade 400ms ease-out",
                        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                    }}
                >
                    {ZONE_STYLE[zone].label}
                </Typography>
            )}
        </Box>
    );
};

const SmallRing: React.FC<ScoreRingProps & { testId: string }> = ({ score, zone, testId }) => {
    const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)", { noSsr: true });
    // Starts empty and flips after mount so the CSS transition has something to run from.
    const [filled, setFilled] = useState<boolean>(reduceMotion);
    useEffect(() => setFilled(true), []);
    return (
        <Box data-testid={testId} data-zone={zone} sx={{ display: "inline-flex" }}>
            <RingGraphic
                score={score}
                zone={zone}
                size="sm"
                fraction={filled ? clampScore(score) / 100 : 0}
                shownScore={score}
                transition={reduceMotion ? undefined : "stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1)"}
                testId={testId}
            />
        </Box>
    );
};

const ScoreRing: React.FC<ScoreRingProps> = (props) => {
    const testId = props.testId ?? "score-ring";
    return props.size === "lg" ? <LargeRing {...props} testId={testId} /> : <SmallRing {...props} testId={testId} />;
};

export default ScoreRing;
