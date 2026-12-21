import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

import DoughWidgetSwitch from "./DoughWidgetSwitch";
import { putDoughWidgetEnabled } from "../../../../shared/api/management";

jest.mock("../../../../shared/api/management");

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

const mockPut = jest.mocked(putDoughWidgetEnabled);

beforeEach(() => {
    mockPut.mockReset();
    mockPut.mockResolvedValue({ branchId: "b1", doughWidgetEnabled: false });
});

const SWITCH = "Dough widget for this branch";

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

describe("DoughWidgetSwitch", () => {
    it("reflects the branch's current state and shows the helper text", () => {
        render(<DoughWidgetSwitch branchId="b1" doughWidgetEnabled={true} />);

        expect(switchInput().checked).toBe(true);
        expect(screen.getByText("Dough widget")).toBeTruthy();
        expect(screen.getByText(
            "Shows the dough count on the Dough station of the kitchen tablets.")).toBeTruthy();
    });

    it("sends the new state for this branch", async () => {
        render(<DoughWidgetSwitch branchId="b1" doughWidgetEnabled={true} />);

        fireEvent.click(switchInput());

        await waitFor(() => expect(mockPut).toHaveBeenCalledWith("b1", false));
    });

    it("puts the switch back and shows an error when the server refuses", async () => {
        mockPut.mockRejectedValue(new Error("HTTP 403"));
        render(<DoughWidgetSwitch branchId="b1" doughWidgetEnabled={true} />);

        fireEvent.click(switchInput());

        expect(await screen.findByText(/Could not change the dough widget/)).toBeTruthy();
        await waitFor(() => expect(switchInput().checked).toBe(true));
    });

    it("says so rather than guessing when the state is unknown", () => {
        render(<DoughWidgetSwitch branchId="b1" doughWidgetEnabled={undefined} />);

        expect(switchInput().disabled).toBe(true);
        expect(screen.getByText(/was not reported/)).toBeTruthy();
    });

    it("re-seeds when the scoped branch changes", () => {
        const { rerender } = render(<DoughWidgetSwitch branchId="b1" doughWidgetEnabled={true} />);
        expect(switchInput().checked).toBe(true);

        rerender(<DoughWidgetSwitch branchId="b2" doughWidgetEnabled={false} />);

        expect(switchInput().checked).toBe(false);
    });

    it("tells the parent what the server settled on", async () => {
        const onChanged = jest.fn<void, [string, boolean]>();
        render(<DoughWidgetSwitch branchId="b1" doughWidgetEnabled={true} onChanged={onChanged} />);

        fireEvent.click(switchInput());

        await waitFor(() => expect(onChanged).toHaveBeenCalledWith("b1", false));
    });

    it.each([
        ["phone", 390],
        ["desktop", 1280],
    ])("renders and toggles at %s width", async (_label, width) => {
        setViewport(width);
        render(<DoughWidgetSwitch branchId="b1" doughWidgetEnabled={true} />);

        expect(screen.getByText("Dough widget")).toBeTruthy();
        fireEvent.click(switchInput());

        await waitFor(() => expect(mockPut).toHaveBeenCalledWith("b1", false));
    });
});
