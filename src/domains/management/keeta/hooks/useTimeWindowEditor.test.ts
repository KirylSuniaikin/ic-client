import { jest, describe, it, expect } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import "../../../../shared/i18n";
import type { DaySchedule, WorkingHoursSchedule } from "../../../../shared/api/management";
import type { KeetaAvailableTimeTO } from "../types";
import { useTimeWindowEditor } from "./useTimeWindowEditor";

const CLOSED: DaySchedule = { isOpen: false, shifts: [] };

function week(overrides: Partial<WorkingHoursSchedule>): WorkingHoursSchedule {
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

const WEEKLY: KeetaAvailableTimeTO = { code: 1, values: ["09:00-17:00", "", "", "", "", "", ""] };

/** The form the hook lives in: it owns the value and gives the hook a way to change it, as a sheet does. */
function renderEditor(initial: KeetaAvailableTimeTO | null, onChange: (next: KeetaAvailableTimeTO) => void = () => undefined) {
    return renderHook(() => {
        const [value, setValue] = useState<KeetaAvailableTimeTO | null>(initial);
        const editor = useTimeWindowEditor(value, next => {
            onChange(next);
            setValue(next);
        });
        return { value, editor };
    });
}

describe("useTimeWindowEditor", () => {
    it("starts from the saved weekly window, with nothing unsaved", () => {
        const { result } = renderEditor(WEEKLY);

        expect(result.current.editor.dirty).toBe(false);
        expect(result.current.editor.localSchedule?.Monday).toEqual({ isOpen: true, shifts: [["09:00", "17:00"]] });
        expect(result.current.editor.error).toBeNull();
    });

    it("has no schedule at all while the window is all day", () => {
        const { result } = renderEditor(null);

        expect(result.current.editor.schedule).toBeNull();
        expect(result.current.editor.localSchedule).toBeNull();
    });

    it("is dirty after an edit and has not touched the saved value", () => {
        const onChange = jest.fn();
        const { result } = renderEditor(WEEKLY, onChange);

        act(() => result.current.editor.setLocalSchedule(week({ Tuesday: { isOpen: true, shifts: [["10:00", "12:00"]] } })));

        expect(result.current.editor.dirty).toBe(true);
        expect(onChange).not.toHaveBeenCalled();
    });

    it("keeps the edit dirty and sets an error naming the day when the schedule cannot be sent", async () => {
        const onChange = jest.fn();
        const { result } = renderEditor(null, onChange);
        act(() => result.current.editor.setLocalSchedule(week({ Thursday: { isOpen: true, shifts: [["18:00", "02:00"]] } })));

        await act(async () => result.current.editor.save());

        expect(result.current.editor.error).toBe("Thursday: the end must be later than the start. Split a window that passes midnight in two.");
        expect(result.current.editor.dirty).toBe(true);
        expect(onChange).not.toHaveBeenCalled();
    });

    it("words a start that is not a time with the text that was typed", async () => {
        const { result } = renderEditor(null);
        act(() => result.current.editor.setLocalSchedule(week({ Monday: { isOpen: true, shifts: [["noon", "23:00"]] } })));

        await act(async () => result.current.editor.save());

        expect(result.current.editor.error).toBe("Monday: “noon” is not a time. Use HH:mm, for example 09:00.");
    });

    it("hands the converted week to the form and clears the unsaved edit on success", async () => {
        const onChange = jest.fn();
        const { result } = renderEditor(null, onChange);
        act(() => result.current.editor.setLocalSchedule(week({ Monday: { isOpen: true, shifts: [["12:00", "24:00"]] } })));

        await act(async () => result.current.editor.save());

        expect(onChange).toHaveBeenCalledWith({ code: 1, values: ["12:00-23:59", "", "", "", "", "", ""] });
        expect(result.current.editor.dirty).toBe(false);
        expect(result.current.editor.error).toBeNull();
        expect(result.current.value).toEqual({ code: 1, values: ["12:00-23:59", "", "", "", "", "", ""] });
        expect(result.current.editor.localSchedule?.Monday.shifts).toEqual([["12:00", "23:59"]]);
    });

    it("clears an earlier error when the next save succeeds", async () => {
        const { result } = renderEditor(null);
        act(() => result.current.editor.setLocalSchedule(week({ Monday: { isOpen: true, shifts: [["18:00", "02:00"]] } })));
        await act(async () => result.current.editor.save());
        act(() => result.current.editor.setLocalSchedule(week({ Monday: { isOpen: true, shifts: [["18:00", "22:00"]] } })));

        await act(async () => result.current.editor.save());

        expect(result.current.editor.error).toBeNull();
        expect(result.current.editor.dirty).toBe(false);
    });

    it("restores the saved schedule on reset and drops the error", async () => {
        const { result } = renderEditor(WEEKLY);
        act(() => result.current.editor.setLocalSchedule(week({ Monday: { isOpen: true, shifts: [["18:00", "02:00"]] } })));
        await act(async () => result.current.editor.save());

        act(() => result.current.editor.reset());

        expect(result.current.editor.dirty).toBe(false);
        expect(result.current.editor.error).toBeNull();
        expect(result.current.editor.localSchedule).toBe(result.current.editor.schedule);
    });

    it("does nothing when saved with no edit", async () => {
        const onChange = jest.fn();
        const { result } = renderEditor(WEEKLY, onChange);

        await act(async () => result.current.editor.save());

        expect(onChange).not.toHaveBeenCalled();
    });
});
