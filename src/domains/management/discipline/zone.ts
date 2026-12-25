import { amber, green, orange } from "@mui/material/colors";
import { BRAND_RED } from "../../../shared/utils/theme";
import type { DisciplineZone } from "./types";

// D-FE4: no invented hex. Yellow has no brand token, so it is MUI amber.
export const ZONE_STYLE: Record<DisciplineZone, { bg: string; fg: string; label: string }> = {
    GREEN: { bg: green[500], fg: "#FFFFFF", label: "Green zone" },
    YELLOW: { bg: amber[600], fg: "#FFFFFF", label: "Yellow zone" },
    ORANGE: { bg: orange[800], fg: "#FFFFFF", label: "Orange zone" },
    RED: { bg: BRAND_RED, fg: "#FFFFFF", label: "Red zone" },
};

// Display-only mirror of the backend ZonePolicy thresholds (85/65/41); the server decides the zone.
export const ZONE_BANDS: ReadonlyArray<{ zone: DisciplineZone; range: string }> = [
    { zone: "GREEN", range: "85+" },
    { zone: "YELLOW", range: "65-84" },
    { zone: "ORANGE", range: "41-64" },
    { zone: "RED", range: "Below 41" },
];

// Amber 600 on white is too faint for text, so YELLOW steps down to amber 800.
export function zoneTextColor(zone: DisciplineZone): string {
    return zone === "YELLOW" ? amber[800] : ZONE_STYLE[zone].bg;
}
