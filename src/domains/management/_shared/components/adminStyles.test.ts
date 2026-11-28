import { describe, it, expect } from "@jest/globals";
import { BRAND_RED } from "../../../../shared/utils/theme";
import {
    ADMIN_CARD_SX,
    ADMIN_CONTROL_HOVER,
    ADMIN_CONTROL_OFF,
    ADMIN_HAIRLINE,
    ADMIN_PILL_BORDER,
    ADMIN_PAGE_BG,
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TABS_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "./adminStyles";

// The values are the ones the Keeta screen used before these tokens moved here (DESIGN.md). The twin
// test in keetaStyles.test.ts only proves Keeta re-exports these, so it would pass for any value.
describe("adminStyles colours", () => {
    it.each([
        ["ADMIN_PAGE_BG", ADMIN_PAGE_BG, "#fbfaf6"],
        ["ADMIN_HAIRLINE", ADMIN_HAIRLINE, "#f1eae4"],
        ["ADMIN_TEXT", ADMIN_TEXT, "#3b352c"],
        ["ADMIN_TEXT_MUTED", ADMIN_TEXT_MUTED, "#8a807a"],
    ])("%s keeps the value it had before the move", (_name, actual, expected) => {
        expect(actual).toBe(expected);
    });
});

// The admin controls reuse greys already on screen rather than inventing new ones.
describe("adminStyles control tokens", () => {
    it.each([
        ["ADMIN_CONTROL_OFF (the rounded field's hover border)", ADMIN_CONTROL_OFF, "#d3cec1"],
        ["ADMIN_CONTROL_HOVER (the dropdown and neutral button hover ground)", ADMIN_CONTROL_HOVER, "#f7f5f0"],
        ["ADMIN_PILL_BORDER (the pill tabs' border)", ADMIN_PILL_BORDER, "#e0e0e0"],
    ])("%s keeps its value", (_name, actual, expected) => {
        expect(actual).toBe(expected);
    });
});

describe("adminStyles sx objects", () => {
    it("keeps the card a white surface with a hairline border, 16 px corners and 16 px padding", () => {
        expect(ADMIN_CARD_SX).toEqual({
            bgcolor: "#fff",
            borderRadius: 4,
            border: "1px solid #f1eae4",
            p: 2,
        });
    });

    it("keeps the pill button fully rounded, bold and not upper-cased", () => {
        expect(ADMIN_PILL_BUTTON_SX).toEqual({
            borderRadius: "999px",
            textTransform: "none",
            fontWeight: 700,
            px: 2.5,
        });
    });

    it("builds the primary button from the pill button, in the brand red and a darker red on hover", () => {
        expect(ADMIN_PRIMARY_BUTTON_SX).toEqual({
            ...ADMIN_PILL_BUTTON_SX,
            bgcolor: BRAND_RED,
            "&:hover": { bgcolor: "#D0393A" },
        });
    });

    it("keeps the tab strip as grey-outlined pills that turn the brand red when selected", () => {
        expect(ADMIN_TABS_SX).toEqual({
            columnGap: 1,
            "& .MuiToggleButtonGroup-grouped": {
                border: "1px solid #e0e0e0",
                borderRadius: 999,
                margin: 0,
                "&:not(:first-of-type)": { marginLeft: 0, borderLeft: "1px solid #e0e0e0" },
            },
            "& .MuiToggleButton-root": { textTransform: "none", px: 2 },
            "& .MuiToggleButton-root.Mui-selected": {
                backgroundColor: BRAND_RED,
                color: "#fff",
                borderColor: BRAND_RED,
                "&:hover": { backgroundColor: "#D0393A", borderColor: "#D0393A" },
            },
        });
    });
});
