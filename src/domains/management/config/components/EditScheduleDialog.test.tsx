import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import type { UseScheduleResult } from "../hooks/useSchedule";
import type { WorkingHoursSchedule, DaySchedule } from "../../../../shared/api/management";
import EditScheduleDialog from "./EditScheduleDialog";

const CLOSED: DaySchedule = { isOpen: false, shifts: [] };

function fullSchedule(overrides: Partial<WorkingHoursSchedule>): WorkingHoursSchedule {
    return {
        Sunday: CLOSED,
        Monday: CLOSED,
        Tuesday: CLOSED,
        Wednesday: CLOSED,
        Thursday: CLOSED,
        Friday: CLOSED,
        Saturday: CLOSED,
        ...overrides,
    };
}

function scheduleHookResult(
    localSchedule: WorkingHoursSchedule,
    setLocalSchedule: (s: WorkingHoursSchedule) => void
): UseScheduleResult {
    return {
        schedule: localSchedule,
        loading: false,
        error: null,
        localSchedule,
        setLocalSchedule,
        dirty: false,
        save: jest.fn(async () => {}),
        reset: jest.fn(),
    };
}

describe("EditScheduleDialog", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("defaults a newly-opened, previously-closed day's shift to [12:00, 23:59], never 24:00", () => {
        const localSchedule = fullSchedule({ Monday: CLOSED });
        const setLocalSchedule = jest.fn<void, [WorkingHoursSchedule]>();
        const scheduleHook = scheduleHookResult(localSchedule, setLocalSchedule);

        render(<EditScheduleDialog open={true} onClose={jest.fn()} scheduleHook={scheduleHook} />);

        // Toggle Monday's switch from closed to open.
        const switches = screen.getAllByRole("switch");
        // Day rows render Sunday..Saturday in order; Monday is index 1.
        fireEvent.click(switches[1]);

        expect(setLocalSchedule).toHaveBeenCalledWith({
            ...localSchedule,
            Monday: { isOpen: true, shifts: [["12:00", "23:59"]] },
        });
    });

    it("appends a new shift defaulting to [12:00, 23:59] when 'Add shift' is clicked on an already-open day", () => {
        const localSchedule = fullSchedule({
            Monday: { isOpen: true, shifts: [["09:00", "17:00"]] },
        });
        const setLocalSchedule = jest.fn<void, [WorkingHoursSchedule]>();
        const scheduleHook = scheduleHookResult(localSchedule, setLocalSchedule);

        render(<EditScheduleDialog open={true} onClose={jest.fn()} scheduleHook={scheduleHook} />);

        fireEvent.click(screen.getByRole("button", { name: /add shift/i }));

        expect(setLocalSchedule).toHaveBeenCalledWith({
            ...localSchedule,
            Monday: { isOpen: true, shifts: [["09:00", "17:00"], ["12:00", "23:59"]] },
        });
    });

    it("never mints a new 24:00 shift end for either the reopen-day or add-shift path", () => {
        const localSchedule = fullSchedule({ Monday: CLOSED });
        const setLocalSchedule = jest.fn<void, [WorkingHoursSchedule]>();
        const scheduleHook = scheduleHookResult(localSchedule, setLocalSchedule);

        render(<EditScheduleDialog open={true} onClose={jest.fn()} scheduleHook={scheduleHook} />);

        const switches = screen.getAllByRole("switch");
        fireEvent.click(switches[1]);

        const calls = setLocalSchedule.mock.calls;
        const anyShiftHas2400 = calls.some(([schedule]) =>
            Object.values(schedule).some(day =>
                day.shifts.some(([, end]) => end === "24:00")
            )
        );
        expect(anyShiftHas2400).toBe(false);
    });

    it("closes the day when its last shift is deleted", () => {
        const localSchedule = fullSchedule({
            Monday: { isOpen: true, shifts: [["09:00", "17:00"]] },
        });
        const setLocalSchedule = jest.fn<void, [WorkingHoursSchedule]>();
        render(<EditScheduleDialog open={true} onClose={jest.fn()} scheduleHook={scheduleHookResult(localSchedule, setLocalSchedule)} />);

        fireEvent.click(screen.getByRole("button", { name: /delete shift/i }));

        expect(setLocalSchedule).toHaveBeenCalledWith({
            ...localSchedule,
            Monday: { isOpen: false, shifts: [] },
        });
    });

    it("keeps the day open when other shifts remain", () => {
        const localSchedule = fullSchedule({
            Monday: { isOpen: true, shifts: [["09:00", "13:00"], ["17:00", "23:00"]] },
        });
        const setLocalSchedule = jest.fn<void, [WorkingHoursSchedule]>();
        render(<EditScheduleDialog open={true} onClose={jest.fn()} scheduleHook={scheduleHookResult(localSchedule, setLocalSchedule)} />);

        fireEvent.click(screen.getAllByRole("button", { name: /delete shift/i })[0]);

        expect(setLocalSchedule).toHaveBeenCalledWith({
            ...localSchedule,
            Monday: { isOpen: true, shifts: [["17:00", "23:00"]] },
        });
    });

    it("shows a day saved as open with no shifts as closed, and opening it adds the default shift", () => {
        const localSchedule = fullSchedule({ Monday: { isOpen: true, shifts: [] } });
        const setLocalSchedule = jest.fn<void, [WorkingHoursSchedule]>();
        render(<EditScheduleDialog open={true} onClose={jest.fn()} scheduleHook={scheduleHookResult(localSchedule, setLocalSchedule)} />);

        // Day rows render Sunday..Saturday in order; Monday is index 1.
        const monday = screen.getAllByRole("switch")[1];
        expect((monday as HTMLInputElement).checked).toBe(false);
        fireEvent.click(monday);

        expect(setLocalSchedule).toHaveBeenCalledWith({
            ...localSchedule,
            Monday: { isOpen: true, shifts: [["12:00", "23:59"]] },
        });
    });

    describe("layout", () => {
        const week = (): WorkingHoursSchedule => fullSchedule({
            Sunday: { isOpen: true, shifts: [["09:00", "21:00"]] },
            Tuesday: { isOpen: true, shifts: [["10:00", "14:00"], ["17:00", "23:00"]] },
        });

        function setPhoneWidth(isPhone: boolean): void {
            Object.defineProperty(window, "matchMedia", {
                configurable: true,
                writable: true,
                value: (query: string) => ({
                    matches: isPhone && query.includes("max-width"),
                    media: query,
                    onchange: null,
                    addListener: () => {},
                    removeListener: () => {},
                    addEventListener: () => {},
                    removeEventListener: () => {},
                    dispatchEvent: () => false,
                }),
            });
        }

        afterEach(() => {
            delete window.matchMedia;
        });

        it("on a PC shows every day as one row with all its shifts and no expanding", () => {
            setPhoneWidth(false);

            render(<EditScheduleDialog open={true} onClose={jest.fn()} scheduleHook={scheduleHookResult(week(), jest.fn())} />);

            expect(screen.queryByRole("button", { name: /expand|collapse/i })).toBeNull();
            expect(screen.getAllByLabelText("Start time")).toHaveLength(3);
            expect(within(screen.getByTestId("schedule-day-Monday")).getByText("Closed")).toBeTruthy();
            expect(within(screen.getByTestId("schedule-day-Tuesday")).getAllByLabelText("End time")).toHaveLength(2);
        });

        it("on a phone keeps the collapsible day sections", () => {
            setPhoneWidth(true);

            render(<EditScheduleDialog open={true} onClose={jest.fn()} scheduleHook={scheduleHookResult(week(), jest.fn())} />);

            expect(screen.queryByTestId("schedule-day-Monday")).toBeNull();
            expect(screen.getAllByRole("button", { name: "Collapse" })).toHaveLength(2);
        });
    });
});
