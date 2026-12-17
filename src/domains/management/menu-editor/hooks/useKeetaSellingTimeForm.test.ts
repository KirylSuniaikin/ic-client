import { jest, describe, it, expect } from "@jest/globals";
import * as React from "react";
import { act, renderHook } from "@testing-library/react";
import "../../../../shared/i18n";

import { useKeetaSellingTimeForm } from "./useKeetaSellingTimeForm";
import { MenuNoticeContext } from "../context/MenuNoticeContext";
import type { MenuNotice } from "../context/MenuNoticeContext";
import { KeetaApiError } from "../../keeta/types";
import type { KeetaAvailableTimeTO, KeetaItemAvailableTimeTO } from "../../keeta/types";
import { makeItemAvailableTime } from "../../keeta/keetaCatalogFixtures.testutil";
import type { WorkingHoursSchedule } from "../../../../shared/api/management";
import { EMPTY_WEEK } from "../utils/keetaSellingTime";

const WEEKLY: KeetaAvailableTimeTO = { code: 1, values: ["09:00-17:00", "", "", "", "", "", ""] };
const RANGES: KeetaAvailableTimeTO = { code: 2, available: [{ startTimestamp: 1, endTimestamp: 2 }] };

/** The branch's working hours: open Monday 12:00 to 24:00, every other day closed. */
const WORKING_HOURS: WorkingHoursSchedule = { ...EMPTY_WEEK, Monday: { isOpen: true, shifts: [["12:00", "24:00"]] } };

function setup(stored: KeetaAvailableTimeTO | null, initialPrefill: WorkingHoursSchedule | null = null) {
    const save = jest.fn<Promise<KeetaItemAvailableTimeTO>, [KeetaAvailableTimeTO | null]>(async availableTime =>
        makeItemAvailableTime({ availableTime })
    );
    const onDone = jest.fn<void, []>();
    const notify = jest.fn<void, [MenuNotice]>();
    // A .ts file, so no JSX.
    const wrapper = ({ children }: { children: React.ReactNode }): React.ReactElement =>
        React.createElement(MenuNoticeContext.Provider, { value: notify }, children);
    const view = renderHook(
        ({ prefill }: { prefill: WorkingHoursSchedule | null }) => useKeetaSellingTimeForm({ stored, itemName: "Pepperoni", save, prefill, onDone }),
        { wrapper, initialProps: { prefill: initialPrefill } }
    );
    return { ...view, save, onDone, notify };
}

describe("useKeetaSellingTimeForm", () => {
    it("starts from the stored weekly value", () => {
        const { result } = setup(WEEKLY);

        expect(result.current.mode).toBe("weekly");
        expect(result.current.week.Monday).toEqual({ isOpen: true, shifts: [["09:00", "17:00"]] });
        expect(result.current.error).toBeNull();
    });

    it("counts Save as attempted only once it is pressed", async () => {
        const { result } = setup(WEEKLY);

        expect(result.current.attempted).toBe(false);
        act(() => result.current.setPeriodTime("Monday", 0, false, "noon"));
        expect(result.current.attempted).toBe(false);

        await act(async () => {
            await result.current.submit();
        });

        expect(result.current.attempted).toBe(true);
    });

    it("starts all day with every day closed when nothing is stored", () => {
        const { result } = setup(null);

        expect(result.current.mode).toBe("all");
        expect(result.current.week.Monday).toEqual({ isOpen: false, shifts: [] });
    });

    it("starts custom hours from the branch's working hours when nothing is stored, and sends them as Keeta's week", async () => {
        const { result, save } = setup(null, WORKING_HOURS);

        expect(result.current.mode).toBe("all");
        act(() => result.current.setMode("weekly"));
        expect(result.current.week).toEqual(WORKING_HOURS);

        await act(async () => result.current.submit());

        expect(save).toHaveBeenCalledWith({ code: 1, values: ["12:00-23:59", "", "", "", "", "", ""] });
    });

    it("takes working hours that arrive after it opened", () => {
        const { result, rerender } = setup(null);

        rerender({ prefill: WORKING_HOURS });

        expect(result.current.week).toEqual(WORKING_HOURS);
    });

    it("starts a stored date range's replacement from the working hours too", () => {
        const { result } = setup(RANGES, WORKING_HOURS);

        expect(result.current.week).toEqual(WORKING_HOURS);
    });

    it("keeps a stored week over the working hours", () => {
        const { result } = setup(WEEKLY, WORKING_HOURS);

        expect(result.current.week.Monday).toEqual({ isOpen: true, shifts: [["09:00", "17:00"]] });
        expect(result.current.week.Tuesday).toEqual({ isOpen: false, shifts: [] });
    });

    it("never overwrites a week the owner has started editing", () => {
        const { result, rerender } = setup(null);
        act(() => {
            result.current.setMode("weekly");
            result.current.setDayOpen("Friday", true);
        });

        rerender({ prefill: WORKING_HOURS });

        expect(result.current.week.Friday.isOpen).toBe(true);
        expect(result.current.week.Monday).toEqual({ isOpen: false, shifts: [] });
    });

    it("still sends null for the default whatever the working hours", async () => {
        const { result, save } = setup(WEEKLY, WORKING_HOURS);
        act(() => result.current.setMode("all"));

        await act(async () => result.current.submit());

        expect(save).toHaveBeenCalledWith(null);
    });

    it("words an end before its start with the day, sends nothing and stays open", async () => {
        const { result, save, onDone } = setup(null);
        act(() => {
            result.current.setMode("weekly");
            result.current.setDayOpen("Thursday", true);
            result.current.setPeriodTime("Thursday", 0, false, "18:00");
            result.current.setPeriodTime("Thursday", 0, true, "02:00");
        });

        await act(async () => result.current.submit());

        expect(result.current.error).toBe("Thursday: the end must be later than the start. Split a window that passes midnight in two.");
        expect(save).not.toHaveBeenCalled();
        expect(onDone).not.toHaveBeenCalled();
    });

    it("words a start that is not a time with the text that was typed", async () => {
        const { result, save } = setup(null);
        act(() => {
            result.current.setMode("weekly");
            result.current.setDayOpen("Monday", true);
            result.current.setPeriodTime("Monday", 0, false, "noon");
        });

        await act(async () => result.current.submit());

        expect(result.current.error).toBe("Monday: “noon” is not a time. Use HH:mm, for example 09:00.");
        expect(save).not.toHaveBeenCalled();
    });

    it("saves the converted week, notifies with the item's name and is done", async () => {
        const { result, save, onDone, notify } = setup(null);
        act(() => {
            result.current.setMode("weekly");
            result.current.setDayOpen("Monday", true);
            result.current.setPeriodTime("Monday", 0, true, "24:00");
        });

        await act(async () => result.current.submit());

        expect(save).toHaveBeenCalledWith({ code: 1, values: ["12:00-23:59", "", "", "", "", "", ""] });
        expect(notify).toHaveBeenCalledWith({ kind: "saved", name: "Keeta selling time of Pepperoni", warnings: [] });
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("clears an earlier error when the next save succeeds", async () => {
        const { result, save } = setup(null);
        act(() => {
            result.current.setMode("weekly");
            result.current.setDayOpen("Monday", true);
            result.current.setPeriodTime("Monday", 0, false, "18:00");
            result.current.setPeriodTime("Monday", 0, true, "02:00");
        });
        await act(async () => result.current.submit());
        expect(result.current.error).not.toBeNull();

        act(() => result.current.setPeriodTime("Monday", 0, true, "22:00"));
        await act(async () => result.current.submit());

        expect(save).toHaveBeenCalledTimes(1);
        expect(result.current.error).toBeNull();
    });

    it("shows the server's refusal verbatim, keeps the draft and lets Save send again", async () => {
        const { result, save, onDone } = setup(null);
        save.mockRejectedValueOnce(new KeetaApiError("Monday has periods that overlap", 422));
        act(() => {
            result.current.setMode("weekly");
            result.current.setDayOpen("Monday", true);
        });

        await act(async () => result.current.submit());

        expect(result.current.error).toBe("Monday has periods that overlap");
        expect(result.current.submitting).toBe(false);
        expect(result.current.week.Monday.isOpen).toBe(true);
        expect(onDone).not.toHaveBeenCalled();

        await act(async () => result.current.submit());
        expect(save).toHaveBeenCalledTimes(2);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("sends nothing and is done when Save changes nothing", async () => {
        const { result, save, onDone } = setup(WEEKLY);

        await act(async () => result.current.submit());

        expect(save).not.toHaveBeenCalled();
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("sends nothing and is done when a stored date range was left alone", async () => {
        const { result, save, onDone } = setup(RANGES);
        expect(result.current.mode).toBe("ranges");

        await act(async () => result.current.submit());

        expect(save).not.toHaveBeenCalled();
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("replaces a stored date range with all day once All day is chosen", async () => {
        const { result, save } = setup(RANGES);

        act(() => result.current.setMode("all"));
        await act(async () => result.current.submit());

        expect(save).toHaveBeenCalledWith(null);
    });
});
