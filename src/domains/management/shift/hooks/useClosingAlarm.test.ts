import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { renderHook } from "@testing-library/react";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import useClosingAlarm from "./useClosingAlarm";
import { getClosingTime } from "../utils/getClosingTime";
import { closingReminderSound } from "../../_shared/utils/deviceSounds";

dayjs.extend(utc);
dayjs.extend(timezone);

jest.mock("../utils/getClosingTime");

describe("useClosingAlarm", () => {
    let playSpy = jest.fn<Promise<void>, []>();

    beforeEach(() => {
        jest.useFakeTimers();
        playSpy = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
        jest.spyOn(window.HTMLMediaElement.prototype, "play").mockImplementation(playSpy);
        // Closing is two hours away, so the reminder is due now.
        jest.mocked(getClosingTime).mockImplementation(now => now.add(2, "hour"));
    });

    afterEach(() => {
        closingReminderSound.setMuted(false);
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    it("rings two hours before closing", () => {
        renderHook(() => useClosingAlarm(true));
        jest.advanceTimersByTime(30_000);

        expect(playSpy).toHaveBeenCalledTimes(1);
    });

    it("stays silent on a device whose closing reminder is switched off", () => {
        closingReminderSound.setMuted(true);

        renderHook(() => useClosingAlarm(true));
        jest.advanceTimersByTime(30_000);

        expect(playSpy).not.toHaveBeenCalled();
    });
});
