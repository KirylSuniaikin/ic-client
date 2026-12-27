import React from "react";
import {Box, Typography} from "@mui/material";
import ArrowDropUpIcon from "@mui/icons-material/ArrowDropUp";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import {describeChange, type ChangeTone, type ChangeUnit} from "../../utils/dashboardMath";

type Props = {
    current: number;
    previous: number;
    /** How the change is expressed; defaults to a relative percentage. */
    unit?: ChangeUnit;
    /** False where a rise is bad news (prep time, no-courier share), so it is coloured red. */
    higherIsBetter?: boolean;
};

const TONE_COLOR: Record<ChangeTone, string> = {
    good: "success.main",
    bad: "error.main",
    neutral: "text.disabled",
};

// ▲/▼ delta vs the previous comparable period. Green when better, red when worse; "new" when a
// percentage has no baseline (previous === 0). Renders nothing when both periods are empty.
export function TrendChip({current, previous, unit = "percent", higherIsBetter = true}: Props): JSX.Element | null {
    const change = describeChange(current, previous, unit, higherIsBetter);
    if (change === null) return null;

    const down = change.direction === "down";
    const word = change.direction === "flat" ? "no change" : change.direction;

    return (
        <Box
            component="span"
            aria-label={`${word} ${change.label}`}
            data-tone={change.tone}
            sx={{display: "inline-flex", alignItems: "center", color: TONE_COLOR[change.tone], lineHeight: 1}}
        >
            {down ? <ArrowDropDownIcon sx={{fontSize: 18}}/> : <ArrowDropUpIcon sx={{fontSize: 18}}/>}
            <Typography component="span" variant="caption" sx={{fontWeight: 700, color: "inherit"}}>
                {change.label}
            </Typography>
        </Box>
    );
}
