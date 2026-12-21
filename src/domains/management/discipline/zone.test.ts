import { describe, it, expect } from "@jest/globals";
import { amber } from "@mui/material/colors";
import { ZONE_BANDS, ZONE_STYLE, zoneTextColor } from "./zone";

describe("ZONE_BANDS", () => {
    it("lists the four bands best to worst with their ranges", () => {
        expect(ZONE_BANDS).toEqual([
            { zone: "GREEN", range: "85+" },
            { zone: "YELLOW", range: "65-84" },
            { zone: "ORANGE", range: "41-64" },
            { zone: "RED", range: "Below 41" },
        ]);
    });
});

describe("zoneTextColor", () => {
    it("uses the zone background, except amber 800 for yellow", () => {
        expect(zoneTextColor("GREEN")).toBe(ZONE_STYLE.GREEN.bg);
        expect(zoneTextColor("YELLOW")).toBe(amber[800]);
        expect(zoneTextColor("ORANGE")).toBe(ZONE_STYLE.ORANGE.bg);
        expect(zoneTextColor("RED")).toBe(ZONE_STYLE.RED.bg);
    });
});

describe("ZONE_STYLE", () => {
    it("labels the four zones", () => {
        expect(ZONE_STYLE.GREEN.label).toBe("Green zone");
        expect(ZONE_STYLE.YELLOW.label).toBe("Yellow zone");
        expect(ZONE_STYLE.ORANGE.label).toBe("Orange zone");
        expect(ZONE_STYLE.RED.label).toBe("Red zone");
    });

    it("gives every zone a distinct background and a foreground", () => {
        const bgs = new Set(Object.values(ZONE_STYLE).map((z) => z.bg));
        expect(bgs.size).toBe(4);
        Object.values(ZONE_STYLE).forEach((z) => expect(z.fg).toBeTruthy());
    });
});
