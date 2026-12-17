import { describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
import { TextField } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import { ROUNDED_FIELD_SX } from "../../_shared/components/roundedSelect";
import { ROUNDED_SMALL_FIELD_SX, SMALL_STANDARD_INPUT_CENTRED_SX } from "./menuFieldSx";
import { smallInputPaddingTop } from "./menuFieldSx.testutil";

function renderSmallField(sx: SxProps<Theme>, variant: "outlined" | "standard" = "outlined"): HTMLElement {
    render(<TextField size="small" variant={variant} sx={sx} inputProps={{ "data-testid": "field" }} />);
    return screen.getByTestId("field");
}

describe("menuFieldSx", () => {
    it("pads a small pill field's text 8.5px from the top, as OutlinedInput's own inset", () => {
        expect(smallInputPaddingTop(renderSmallField(ROUNDED_SMALL_FIELD_SX))).toBe("8.5px");
    });

    it("keeps the rest of the pill style", () => {
        expect(Reflect.get(Object(ROUNDED_SMALL_FIELD_SX), "& .MuiOutlinedInput-root")).toEqual(
            Reflect.get(Object(ROUNDED_FIELD_SX), "& .MuiOutlinedInput-root")
        );
    });

    it("pads a small underline field's text 4px from the top, as InputBase's own padding", () => {
        expect(smallInputPaddingTop(renderSmallField(SMALL_STANDARD_INPUT_CENTRED_SX, "standard"))).toBe("4px");
    });

    // The admin top bar's Selects are sized around MUI's 1px, so the shared pill style must not take the fix.
    it("leaves the shared pill style without the fix", () => {
        expect(smallInputPaddingTop(renderSmallField(ROUNDED_FIELD_SX))).toBeUndefined();
    });
});
