import * as React from "react";
import { Box, Typography } from "@mui/material";
import { FoldableCard } from "../../_shared/components/FoldableCard";
import { KEETA_TEXT, KEETA_TEXT_MUTED } from "./keetaStyles";

/** One key per card of the Keeta screen that folds. */
export type KeetaSectionKey = "syncHistory";

interface KeetaCardProps {
    title: string;
    /** The card's explanation, behind an ⓘ beside the title. */
    subtitle?: string;
    actions?: React.ReactNode;
    testId?: string;
    /** Turns folding on: the title row becomes a toggle, remembered per browser under this key. Stable for the card's life. */
    sectionKey?: KeetaSectionKey;
    /** Shown as "(N)" after the title, folding or not. 0 shows as "(0)"; undefined shows nothing. */
    count?: number;
    children: React.ReactNode;
}

const STORAGE_PREFIX = "keetaAdmin.section.";

/**
 * One white card of the Keeta screens: the shared foldable card, with the Keeta prefix on the key its fold
 * is remembered under. Without a `sectionKey` the card does not fold.
 */
export function KeetaCard({ title, subtitle, actions, testId, sectionKey, count, children }: KeetaCardProps): React.JSX.Element {
    return (
        <FoldableCard
            title={title}
            info={subtitle}
            actions={actions}
            testId={testId}
            memoryKey={sectionKey === undefined ? undefined : `${STORAGE_PREFIX}${sectionKey}`}
            count={count}
        >
            {children}
        </FoldableCard>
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
