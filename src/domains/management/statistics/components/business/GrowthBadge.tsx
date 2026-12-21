import React from "react";
import {Typography} from "@mui/material";
import {BRAND_RED} from "../../../../../shared/utils/theme";
import type {Growth} from "./businessFormat";

const GOOD = "#2e7d32";
const NEUTRAL = "#8a807a";

type Props = {
    growth: Growth | null;
    /** Costs and fees: a rise is the bad direction, so it must not be painted green. */
    lowerIsBetter?: boolean;
    testId?: string;
};

/**
 * The change against the previous month, small, under the figure it belongs to. Always occupies
 * its line (a dash when there is no comparison) so rows keep one height whether or not a month has
 * a predecessor.
 */
export default function GrowthBadge({growth, lowerIsBetter = false, testId}: Props): React.JSX.Element {
    const good = growth !== null && growth.direction !== "flat"
        && (growth.direction === "up") !== lowerIsBetter;
    const color = growth === null || growth.direction === "flat" ? NEUTRAL : good ? GOOD : BRAND_RED;
    return (
        <Typography
            variant="caption"
            component="div"
            data-testid={testId}
            sx={{color, lineHeight: 1.2, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap"}}
        >
            {growth === null ? "—" : growth.text}
        </Typography>
    );
}
