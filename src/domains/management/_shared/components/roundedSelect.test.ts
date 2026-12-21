import { describe, it, expect } from "@jest/globals";
import { ROUNDED_FIELD_SX } from "./roundedSelect";

const LABELLED_INPUT = "& .MuiInputLabel-root + .MuiOutlinedInput-root:not(.MuiInputBase-adornedStart) .MuiOutlinedInput-input";
const LABELLED_SELECT = "& .MuiInputLabel-root + .MuiOutlinedInput-root:not(.MuiInputBase-adornedStart) .MuiSelect-select";

/** ROUNDED_FIELD_SX is a plain object; read one selector's rules without a cast. */
function rulesFor(selector: string): unknown {
    return Reflect.get(Object(ROUNDED_FIELD_SX), selector);
}

// MUI starts the floating label and its notch ~14 px in, which on a 28 px pill curve is still on the curve: the
// owner's screenshot showed the notch cut into it. These insets put both on the straight top edge.
describe("ROUNDED_FIELD_SX notch inset", () => {
    it("moves the floating label 12 px further in, keeping its colour", () => {
        expect(rulesFor("& .MuiInputLabel-root")).toEqual({ color: "#8a8f98", left: "12px" });
    });

    it("moves the notch with it: MUI's 8 px plus the 12 px", () => {
        expect(rulesFor("& .MuiOutlinedInput-notchedOutline")).toEqual({ paddingLeft: "20px" });
    });

    it("lines the typed text of a labelled input up under the label", () => {
        expect(rulesFor(LABELLED_INPUT)).toEqual({ paddingLeft: "26px" });
    });

    it("lines the value of a labelled select up under the label", () => {
        expect(rulesFor(LABELLED_SELECT)).toEqual({ paddingLeft: "26px" });
    });

    it("lines a labelled Autocomplete's text up under the label: 9 px root padding plus 17 px", () => {
        const selector = "& .MuiInputLabel-root + .MuiAutocomplete-inputRoot:not(.MuiInputBase-adornedStart) .MuiAutocomplete-input";
        expect(rulesFor(selector)).toEqual({ paddingLeft: "17px" });
        // Equal specificity to the generic input rule, so it must come after it to win.
        const keys = Object.keys(Object(ROUNDED_FIELD_SX));
        expect(keys.indexOf(selector)).toBeGreaterThan(keys.indexOf(LABELLED_INPUT));
    });

    it("keeps the unlabelled select padding as it was", () => {
        expect(rulesFor("& .MuiSelect-select")).toEqual({ pl: 2 });
    });
});
