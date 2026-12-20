import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
import type { UseScheduleResult } from "../hooks/useSchedule";
import type { DaySchedule, WorkingHoursSchedule } from "../../../../shared/api/management";
import EditScheduleDialog from "./EditScheduleDialog";

const CLOSED: DaySchedule = { isOpen: false, shifts: [] };
const SCHEDULE: WorkingHoursSchedule = {
    Sunday: CLOSED,
    Monday: CLOSED,
    Tuesday: CLOSED,
    Wednesday: CLOSED,
    Thursday: CLOSED,
    Friday: CLOSED,
    Saturday: CLOSED,
};

function scheduleHook(): UseScheduleResult {
    return {
        schedule: SCHEDULE,
        loading: false,
        error: null,
        localSchedule: SCHEDULE,
        setLocalSchedule: jest.fn(),
        dirty: false,
        save: jest.fn(async () => {}),
        reset: jest.fn(),
    };
}

// The Keeta selling-hours editor reuses this dialog under its own heading; the branch store-hours
// screens pass no title and must keep the wording they always had.
describe("EditScheduleDialog: heading", () => {
    it("keeps the branch store-hours heading when no title is given", () => {
        render(<EditScheduleDialog open onClose={jest.fn()} scheduleHook={scheduleHook()} />);

        expect(screen.getByRole("heading", { name: "Edit regular schedule" })).toBeTruthy();
    });

    it("shows the title it is given in place of the default", () => {
        render(<EditScheduleDialog open onClose={jest.fn()} scheduleHook={scheduleHook()} title="Selling hours" />);

        expect(screen.getByRole("heading", { name: "Selling hours" })).toBeTruthy();
        expect(screen.queryByText("Edit regular schedule")).toBeNull();
    });
});
