import { jest, describe, it, expect } from "@jest/globals";
import React, { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaTimeWindowField } from "./KeetaTimeWindowField";
import type { KeetaAvailableTimeTO } from "../../types";

const WEEKLY: KeetaAvailableTimeTO = { code: 1, values: ["09:00-17:00", "", "", "", "", "", "10:00-12:00"] };

interface HarnessProps {
    initial: KeetaAvailableTimeTO | null;
    onChange: (next: KeetaAvailableTimeTO | null) => void;
    disabled?: boolean;
}

/** The form the field sits in: it owns the value, as the product and category sheets do. */
function Harness({ initial, onChange, disabled }: HarnessProps): React.JSX.Element {
    const [value, setValue] = useState<KeetaAvailableTimeTO | null>(initial);
    return (
        <KeetaTimeWindowField
            value={value}
            onChange={next => {
                onChange(next);
                setValue(next);
            }}
            disabled={disabled}
        />
    );
}

function renderField(initial: KeetaAvailableTimeTO | null, disabled?: boolean) {
    const onChange = jest.fn<void, [KeetaAvailableTimeTO | null]>();
    render(<Harness initial={initial} onChange={onChange} disabled={disabled} />);
    return { onChange };
}

/** The seven day switches of the open hours dialog, Sunday first (the dialog's own order). */
async function daySwitches(): Promise<HTMLInputElement[]> {
    const switches = await screen.findAllByRole("switch");
    expect(switches).toHaveLength(7);
    return switches.map(day => day as HTMLInputElement);
}

async function expectDialogClosed(): Promise<void> {
    await waitFor(() => expect(screen.queryAllByRole("switch")).toHaveLength(0));
}

describe("KeetaTimeWindowField: all day", () => {
    it("starts as All day with no weekly summary", () => {
        renderField(null);

        expect(screen.getByTestId("keeta-time-window-all").getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByTestId("keeta-time-window-weekly").getAttribute("aria-pressed")).toBe("false");
        expect(screen.queryByTestId("keeta-time-window-summary")).toBeNull();
    });
});

describe("KeetaTimeWindowField: a weekly window", () => {
    it("lists each day's periods and says Not sold for the days without any", () => {
        renderField(WEEKLY);

        const summary = screen.getByTestId("keeta-time-window-summary");
        expect(screen.getByTestId("keeta-time-window-weekly").getAttribute("aria-pressed")).toBe("true");
        expect(within(summary).getByText("09:00-17:00")).toBeTruthy();
        expect(within(summary).getByText("10:00-12:00")).toBeTruthy();
        expect(within(summary).getAllByText("Not sold")).toHaveLength(5);
        expect(within(summary).getByText("Monday")).toBeTruthy();
        expect(within(summary).getByText("Sunday")).toBeTruthy();
    });

    it("opens the hours dialog with the title Selling hours when Weekly hours is chosen", async () => {
        renderField(null);

        fireEvent.click(screen.getByTestId("keeta-time-window-weekly"));

        expect(await screen.findByRole("heading", { name: "Selling hours" })).toBeTruthy();
        expect(screen.queryByText("Edit regular schedule")).toBeNull();
    });

    it("hands the converted week to the form, Monday first, and closes the dialog on Save", async () => {
        const { onChange } = renderField(null);
        fireEvent.click(screen.getByTestId("keeta-time-window-weekly"));
        const days = await daySwitches();

        fireEvent.click(days[1]);
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        await expectDialogClosed();
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith({ code: 1, values: ["12:00-23:59", "", "", "", "", "", ""] });
        expect(screen.getByTestId("keeta-time-window-summary").textContent).toContain("12:00-23:59");
    });

    it("keeps the dialog open and names the day when the end is not after the start", async () => {
        const { onChange } = renderField(null);
        fireEvent.click(screen.getByTestId("keeta-time-window-weekly"));
        const days = await daySwitches();
        fireEvent.click(days[0]);
        fireEvent.change(await screen.findByLabelText("End time"), { target: { value: "02:00" } });

        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(await screen.findByText("Sunday: the end must be later than the start. Split a window that passes midnight in two.")).toBeTruthy();
        expect(screen.getByRole("heading", { name: "Selling hours" })).toBeTruthy();
        expect(onChange).not.toHaveBeenCalled();
    });

    it("saves once the day is corrected after a refusal", async () => {
        const { onChange } = renderField(null);
        fireEvent.click(screen.getByTestId("keeta-time-window-weekly"));
        const days = await daySwitches();
        fireEvent.click(days[0]);
        fireEvent.change(await screen.findByLabelText("End time"), { target: { value: "02:00" } });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await screen.findByText(/the end must be later than the start/);

        fireEvent.change(screen.getByLabelText("End time"), { target: { value: "22:00" } });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        await expectDialogClosed();
        expect(onChange).toHaveBeenCalledWith({ code: 1, values: ["", "", "", "", "", "", "12:00-22:00"] });
    });

    it("words a start that is not a time with what was typed", async () => {
        const { onChange } = renderField(null);
        fireEvent.click(screen.getByTestId("keeta-time-window-weekly"));
        const days = await daySwitches();
        fireEvent.click(days[2]);
        fireEvent.change(await screen.findByLabelText("Start time"), { target: { value: "noon" } });

        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(await screen.findByText("Tuesday: “noon” is not a time. Use HH:mm, for example 09:00.")).toBeTruthy();
        expect(onChange).not.toHaveBeenCalled();
    });

    it("drops an edit that was not saved when the dialog is closed", async () => {
        const { onChange } = renderField(null);
        fireEvent.click(screen.getByTestId("keeta-time-window-weekly"));
        const days = await daySwitches();
        fireEvent.click(days[1]);

        fireEvent.click(screen.getByRole("button", { name: "Close" }));
        await expectDialogClosed();
        fireEvent.click(screen.getByTestId("keeta-time-window-weekly"));

        const reopened = await daySwitches();
        expect(reopened.every(day => !day.checked)).toBe(true);
        expect(onChange).not.toHaveBeenCalled();
    });

    it("returns the dialog to the saved window on Reset", async () => {
        renderField(WEEKLY);
        fireEvent.click(screen.getByTestId("keeta-time-window-edit"));
        const days = await daySwitches();
        expect(days[1].checked).toBe(true);
        fireEvent.click(days[1]);
        expect(days[1].checked).toBe(false);

        fireEvent.click(screen.getByRole("button", { name: "Reset" }));

        await waitFor(() => expect(days[1].checked).toBe(true));
    });

    it("edits the saved window from the Edit hours button, starting from what is saved", async () => {
        const { onChange } = renderField(WEEKLY);

        fireEvent.click(screen.getByTestId("keeta-time-window-edit"));
        const days = await daySwitches();
        expect(days.map(day => day.checked)).toEqual([true, true, false, false, false, false, false]);
        fireEvent.click(days[2]);
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        await expectDialogClosed();
        expect(onChange).toHaveBeenCalledWith({ code: 1, values: ["09:00-17:00", "12:00-23:59", "", "", "", "", "10:00-12:00"] });
    });

    it("clears a weekly window with All day", () => {
        const { onChange } = renderField(WEEKLY);

        fireEvent.click(screen.getByTestId("keeta-time-window-all"));

        expect(onChange).toHaveBeenCalledWith(null);
        expect(screen.queryByTestId("keeta-time-window-summary")).toBeNull();
        expect(screen.getByTestId("keeta-time-window-all").getAttribute("aria-pressed")).toBe("true");
    });

    it("cannot be changed while the form is saving", () => {
        renderField(WEEKLY, true);

        expect((screen.getByTestId("keeta-time-window-all") as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByTestId("keeta-time-window-weekly") as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByTestId("keeta-time-window-edit") as HTMLButtonElement).disabled).toBe(true);
    });
});

describe("KeetaTimeWindowField: a window set as date ranges", () => {
    const RANGES: KeetaAvailableTimeTO = {
        code: 2,
        available: [
            { startTimestamp: Date.UTC(2026, 9, 23, 5, 44), endTimestamp: Date.UTC(2026, 9, 24, 5, 44) },
            { startTimestamp: Date.UTC(2026, 10, 1, 9, 0), endTimestamp: null },
        ],
    };

    it("shows each range in Bahrain time, bounded or open-ended, with no editor", () => {
        renderField(RANGES);

        const ranges = screen.getByTestId("keeta-time-window-ranges");
        expect(within(ranges).getByText("2026-10-23 08:44 to 2026-10-24 08:44")).toBeTruthy();
        expect(within(ranges).getByText("From 2026-11-01 12:00")).toBeTruthy();
        expect(screen.queryByTestId("keeta-time-window-weekly")).toBeNull();
        expect(screen.queryByTestId("keeta-time-window-edit")).toBeNull();
    });

    it("clears them with All day, after which the window is a plain all-day one", () => {
        const { onChange } = renderField(RANGES);

        fireEvent.click(screen.getByTestId("keeta-time-window-reset"));

        expect(onChange).toHaveBeenCalledWith(null);
        expect(screen.queryByTestId("keeta-time-window-ranges")).toBeNull();
        expect(screen.getByTestId("keeta-time-window-all").getAttribute("aria-pressed")).toBe("true");
    });

    it("cannot be cleared while the form is saving", () => {
        renderField(RANGES, true);

        expect((screen.getByTestId("keeta-time-window-reset") as HTMLButtonElement).disabled).toBe(true);
    });
});
