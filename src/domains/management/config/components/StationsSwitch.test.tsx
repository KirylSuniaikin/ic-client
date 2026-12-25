import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

import StationsSwitch from "./StationsSwitch";
import { putStationsEnabled } from "../../../../shared/api/management";

jest.mock("../../../../shared/api/management");

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

const mockPut = jest.mocked(putStationsEnabled);

beforeEach(() => {
    mockPut.mockReset();
    mockPut.mockResolvedValue({ branchId: "b1", stationsEnabled: false });
});

const SWITCH = "Stations for this branch";

function switchInput(): HTMLInputElement {
    return screen.getByLabelText(SWITCH) as HTMLInputElement;
}

/** jsdom has no matchMedia; the switch has no breakpoint logic, so both widths must render alike. */
function setViewport(width: number): void {
    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: width });
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches: width < 600,
            media: query,
            onchange: null,
            addListener: (): void => {},
            removeListener: (): void => {},
            addEventListener: (): void => {},
            removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

describe("StationsSwitch", () => {
    it("reflects the branch's current state and shows the helper text", () => {
        render(<StationsSwitch branchId="b1" stationsEnabled={true} />);

        expect(switchInput().checked).toBe(true);
        expect(screen.getByText("Stations")).toBeTruthy();
        expect(screen.getByText(
            "Turns the kitchen station screens on for this branch's tablets. Off: tablets show the order board. Reload the tablets after changing.")).toBeTruthy();
    });

    it("sends the new state for this branch", async () => {
        render(<StationsSwitch branchId="b1" stationsEnabled={true} />);

        fireEvent.click(switchInput());

        await waitFor(() => expect(mockPut).toHaveBeenCalledWith("b1", false));
    });

    it("toggles optimistically and settles on the saved response", async () => {
        mockPut.mockResolvedValue({ branchId: "b1", stationsEnabled: true });
        render(<StationsSwitch branchId="b1" stationsEnabled={false} />);

        fireEvent.click(switchInput());

        await waitFor(() => expect(mockPut).toHaveBeenCalledWith("b1", true));
        await waitFor(() => expect(switchInput().checked).toBe(true));
    });

    it("puts the switch back and shows an error when the server refuses", async () => {
        mockPut.mockRejectedValue(new Error("HTTP 403"));
        render(<StationsSwitch branchId="b1" stationsEnabled={true} />);

        fireEvent.click(switchInput());

        expect(await screen.findByText("Could not change stations for this branch.")).toBeTruthy();
        await waitFor(() => expect(switchInput().checked).toBe(true));
    });

    it("says so rather than guessing when the state is unknown", () => {
        render(<StationsSwitch branchId="b1" stationsEnabled={undefined} />);

        expect(switchInput().disabled).toBe(true);
        expect(screen.getByText("Stations state was not reported for this branch.")).toBeTruthy();
    });

    it("re-seeds when the scoped branch changes", () => {
        const { rerender } = render(<StationsSwitch branchId="b1" stationsEnabled={true} />);
        expect(switchInput().checked).toBe(true);

        rerender(<StationsSwitch branchId="b2" stationsEnabled={false} />);

        expect(switchInput().checked).toBe(false);
    });

    it("tells the parent what the server settled on", async () => {
        const onChanged = jest.fn<void, [string, boolean]>();
        render(<StationsSwitch branchId="b1" stationsEnabled={true} onChanged={onChanged} />);

        fireEvent.click(switchInput());

        await waitFor(() => expect(onChanged).toHaveBeenCalledWith("b1", false));
    });

    it.each([
        ["phone", 390],
        ["desktop", 1280],
    ])("renders and toggles at %s width", async (_label, width) => {
        setViewport(width);
        render(<StationsSwitch branchId="b1" stationsEnabled={true} />);

        expect(screen.getByText("Stations")).toBeTruthy();
        fireEvent.click(switchInput());

        await waitFor(() => expect(mockPut).toHaveBeenCalledWith("b1", false));
    });
});
