import * as React from "react";
import { useId, useState } from "react";
import { Box, ButtonBase, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { readSectionExpanded, writeSectionExpanded } from "../utils/sectionMemory";
import type { KeetaSectionKey } from "../utils/sectionMemory";
import { KEETA_CARD_SX, KEETA_PAGE_BG, KEETA_TEXT, KEETA_TEXT_MUTED } from "./keetaStyles";

interface KeetaCardProps {
    title: string;
    subtitle?: string;
    actions?: React.ReactNode;
    testId?: string;
    /** Turns folding on: the title row becomes a toggle, remembered per browser under this key. Stable for the card's life. */
    sectionKey?: KeetaSectionKey;
    /** Shown as "(N)" after the title, folding or not. 0 shows as "(0)"; undefined shows nothing. */
    count?: number;
    children: React.ReactNode;
}

// Block-level flex rather than ButtonBase's inline-flex, so the button adds no line box and the title row keeps
// its height. The padding widens the hit area and the equal negative margins give the room back.
const TOGGLE_SX = {
    display: "flex",
    // ButtonBase centres its content unless told otherwise.
    justifyContent: "flex-start",
    textAlign: "left",
    font: "inherit",
    color: "inherit",
    borderRadius: 2,
    px: 0.5,
    py: 0.5,
    mx: -0.5,
    my: -0.5,
    "&:hover": { bgcolor: KEETA_PAGE_BG },
} satisfies SxProps<Theme>;

function suffixed(testId: string | undefined, suffix: string): string | undefined {
    return testId === undefined ? undefined : `${testId}-${suffix}`;
}

/**
 * One white card of the Keeta screens: a title row (with optional actions) over its content. With a
 * `sectionKey` the title row folds the card; without one the card renders as it always has.
 */
export function KeetaCard({ title, subtitle, actions, testId, sectionKey, count, children }: KeetaCardProps): React.JSX.Element {
    const bodyId = useId();
    const foldable = sectionKey !== undefined;
    // Read once at mount: this key is only ever written by this card's own toggle.
    const [expanded, setExpanded] = useState<boolean>(() => sectionKey === undefined || readSectionExpanded(sectionKey));

    const toggle = (): void => {
        if (sectionKey === undefined) return;
        const next = !expanded;
        setExpanded(next);
        writeSectionExpanded(sectionKey, next);
    };

    // A space, not a gap: the heading and the toggle's accessible name read "Categories (6)".
    const titleAndCount = (
        <>
            {title}
            {count !== undefined && (
                <>
                    {" "}
                    <Box component="span" data-testid={suffixed(testId, "count")} sx={{ color: KEETA_TEXT_MUTED }}>
                        {`(${count})`}
                    </Box>
                </>
            )}
        </>
    );

    const content = (
        <>
            {subtitle && (
                <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED, mb: 1.5 }}>
                    {subtitle}
                </Typography>
            )}
            {children}
        </>
    );

    return (
        <Box component="section" data-testid={testId} sx={KEETA_CARD_SX}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mb: expanded ? (subtitle ? 0.5 : 1.5) : 0 }}>
                <Typography
                    component="h2"
                    sx={{ fontWeight: 700, fontSize: "1rem", color: KEETA_TEXT, flexGrow: 1, ...(foldable ? { minWidth: 0 } : {}) }}
                >
                    {foldable ? (
                        <ButtonBase
                            onClick={toggle}
                            focusRipple
                            aria-expanded={expanded}
                            aria-controls={bodyId}
                            data-testid={suffixed(testId, "toggle")}
                            sx={TOGGLE_SX}
                        >
                            {/* One span, so the space before the count survives the button's flex layout. */}
                            <span>{titleAndCount}</span>
                            <ExpandMoreRoundedIcon
                                fontSize="small"
                                sx={{ color: KEETA_TEXT_MUTED, transform: expanded ? "rotate(180deg)" : "none", transition: "transform 150ms" }}
                            />
                        </ButtonBase>
                    ) : (
                        titleAndCount
                    )}
                </Typography>
                {expanded && actions}
            </Box>
            {foldable ? (
                // Stays mounted while folded so the toggle's aria-controls always resolves.
                <Box id={bodyId} hidden={!expanded} data-testid={suffixed(testId, "body")}>
                    {content}
                </Box>
            ) : (
                content
            )}
        </Box>
    );
}

interface KeetaFactProps {
    label: string;
    testId?: string;
    children: React.ReactNode;
}

/** A label over its value, for the fact grids inside a card. */
export function KeetaFact({ label, testId, children }: KeetaFactProps): React.JSX.Element {
    return (
        <Box data-testid={testId} sx={{ minWidth: 0 }}>
            <Typography variant="caption" sx={{ color: KEETA_TEXT_MUTED, display: "block", lineHeight: 1.3 }}>
                {label}
            </Typography>
            <Typography variant="body2" component="div" sx={{ color: KEETA_TEXT, fontWeight: 600, wordBreak: "break-word" }}>
                {children}
            </Typography>
        </Box>
    );
}

/** Responsive grid for a card's facts. */
export function KeetaFactGrid({ children }: { children: React.ReactNode }): React.JSX.Element {
    return (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(3, 1fr)" }, gap: 1.5 }}>
            {children}
        </Box>
    );
}
