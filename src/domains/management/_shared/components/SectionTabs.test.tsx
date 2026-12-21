import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, jest } from "@jest/globals";
import { SectionTabs } from "./SectionTabs";

type Section = "Menu" | "Schedule" | "Payroll";

const OPTIONS = [
    { value: "Menu", label: "Menu" },
    { value: "Schedule", label: "Schedule" },
    { value: "Payroll", label: "Payroll", visible: false },
] as const satisfies ReadonlyArray<{ value: Section; label: string; visible?: boolean }>;

describe("SectionTabs", () => {
    it("shows the visible sections as tabs and marks the open one", () => {
        render(<SectionTabs<Section> value="Schedule" options={OPTIONS} onChange={jest.fn()} ariaLabel="Sections" />);

        expect(screen.getAllByRole("tab").map(tab => tab.textContent)).toEqual(["Menu", "Schedule"]);
        expect(screen.getByRole("tab", { name: "Schedule" }).getAttribute("aria-selected")).toBe("true");
        expect(screen.getByRole("tab", { name: "Menu" }).getAttribute("aria-selected")).toBe("false");
        expect(screen.getByRole("tablist", { name: "Sections" })).toBeTruthy();
    });

    it("reports the section that was picked", () => {
        const onChange = jest.fn<void, [Section]>();
        render(<SectionTabs<Section> value="Menu" options={OPTIONS} onChange={onChange} ariaLabel="Sections" />);

        fireEvent.click(screen.getByRole("tab", { name: "Schedule" }));

        expect(onChange).toHaveBeenCalledWith("Schedule");
    });

    it("selects nothing when the open section is hidden", () => {
        render(<SectionTabs<Section> value="Payroll" options={OPTIONS} onChange={jest.fn()} ariaLabel="Sections" />);

        expect(screen.getAllByRole("tab").every(tab => tab.getAttribute("aria-selected") === "false")).toBe(true);
    });
});
