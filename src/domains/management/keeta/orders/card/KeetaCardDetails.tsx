import * as React from "react";
import { Box, Chip } from "@mui/material";
import { BRAND_RED } from "../../../../../shared/utils/theme";
import type { KeetaOrderStateTO } from "../types";
import { riderChipFor } from "./riderStatus";
import type { RiderChipTone } from "./riderStatus";

// Every chip is white under its text, so it still reads on the yellow Keeta card, as the card's print and
// delete circles are. The neutral one takes the card's own text colour.
const CHIP_COLORS: Record<RiderChipTone, { color: string; borderColor: string }> = {
    neutral: { color: "text.primary", borderColor: "divider" },
    success: { color: "success.main", borderColor: "success.main" },
    danger: { color: BRAND_RED, borderColor: BRAND_RED },
};

interface KeetaCardDetailsProps {
    state: KeetaOrderStateTO;
}

/**
 * The row an Open-API Keeta order adds to its card's info block: where the rider is. Nothing when Keeta has told
 * us nothing about the rider. Keeta's own reference (`seqNoStr`) is deliberately not shown: the order number
 * already carries the last digits of the Keeta id, so the reference was noise on the card.
 */
export function KeetaCardDetails({ state }: KeetaCardDetailsProps): React.JSX.Element | null {
    const chip = riderChipFor(state.riderStatus, state.riderName);
    if (chip === null) return null;

    return (
        <Box
            data-testid="keeta-card-details"
            sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 1, rowGap: 0.5, mt: 0.5 }}
        >
            <Chip
                size="small"
                variant="outlined"
                label={chip.label}
                data-testid="keeta-rider-chip"
                sx={{ bgcolor: "#fff", fontWeight: 700, ...CHIP_COLORS[chip.tone] }}
            />
        </Box>
    );
}
