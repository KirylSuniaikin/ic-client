import { jest, describe, it, expect } from "@jest/globals";
import * as React from "react";
import { render, screen } from "@testing-library/react";
import ResponsiveSheet from "./ResponsiveSheet";
import { SheetFooter } from "./SheetFooter";

describe("SheetFooter", () => {
    it("should_keepSummaryAndButtonsPinned_when_insideASheet", () => {
        render(
            <ResponsiveSheet open onClose={jest.fn()} title="Marinara" titleAction={<button>Edit name</button>}>
                <SheetFooter testId="footer" summary="33.000 BD">
                    <button>Save</button>
                </SheetFooter>
            </ResponsiveSheet>
        );

        const footer = screen.getByTestId("footer");
        expect(getComputedStyle(footer).position).toBe("sticky");
        expect(footer.textContent).toContain("33.000 BD");
        expect(footer.contains(screen.getByRole("button", { name: "Save" }))).toBe(true);
        expect(footer.contains(screen.getByRole("button", { name: "Edit name" }))).toBe(false);
    });
});
