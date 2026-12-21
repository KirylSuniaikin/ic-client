import { jest, describe, it, expect, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import StationSelect from "./StationSelect";

function stubMatchMedia(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches, media: query, onchange: null,
            addListener: (): void => {}, removeListener: (): void => {},
            addEventListener: (): void => {}, removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

afterEach(() => {
    Reflect.deleteProperty(window, "matchMedia");
});

describe("StationSelect", () => {
    it("shows the current station", () => {
        render(<StationSelect value="PACKING" onChange={jest.fn()} />);

        expect(screen.getByRole("combobox").textContent).toBe("Packing");
    });

    it("offers the four stations", () => {
        render(<StationSelect value="DOUGH" onChange={jest.fn()} />);

        fireEvent.mouseDown(screen.getByRole("combobox"));

        const options = within(screen.getByRole("listbox")).getAllByRole("option").map(o => o.textContent);
        expect(options).toEqual(["Dough", "Makeline", "Packing", "Handoff"]);
    });

    it("reports the chosen station", () => {
        const onChange = jest.fn<void, [string]>();
        render(<StationSelect value="DOUGH" onChange={onChange} />);

        fireEvent.mouseDown(screen.getByRole("combobox"));
        fireEvent.click(within(screen.getByRole("listbox")).getByText("Handoff"));

        expect(onChange).toHaveBeenCalledWith("HANDOFF");
    });

    it.each([true, false])("renders at phone and desktop widths (phone=%s)", phone => {
        stubMatchMedia(phone);

        render(<StationSelect value="MAKELINE" onChange={jest.fn()} />);

        expect(screen.getByRole("combobox").textContent).toBe("Makeline");
    });
});
