import { describe, it, expect, beforeEach, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import { fetchLesson, saveLessonProgress } from "../api";
import { LearningApiError } from "../types";
import type { LessonProgressTO } from "../types";
import { ID_A, makeDetail, makeProgress, makeVideoDetail } from "../learningFixtures.testutil";
import { useLessonPlayer } from "./useLessonPlayer";

jest.mock("../api");
const load = jest.mocked(fetchLesson);
const save = jest.mocked(saveLessonProgress);

type Deferred = { resolve: (p: LessonProgressTO) => void; reject: (e: unknown) => void };
function deferred(): { promise: Promise<LessonProgressTO>; handle: Deferred } {
    let handle: Deferred = { resolve: () => undefined, reject: () => undefined };
    const promise = new Promise<LessonProgressTO>((resolve, reject) => {
        handle = { resolve, reject };
    });
    return { promise, handle };
}

async function loadPlayer(detail = makeVideoDetail({}, 100)) {
    load.mockResolvedValue(detail);
    const view = renderHook(() => useLessonPlayer("astra", ID_A));
    await act(async () => undefined);
    return view;
}

const bodies = (): unknown[] => save.mock.calls.map((call) => call[2]);

beforeEach(() => {
    jest.resetAllMocks();
    save.mockResolvedValue(makeProgress({ status: "IN_PROGRESS" }));
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("useLessonPlayer video pings", () => {
    it("sends nothing at 3 s and a ping at 10 s", async () => {
        const { result } = await loadPlayer();

        await act(async () => result.current.reportVideoPosition(3, false));
        expect(save).not.toHaveBeenCalled();
        await act(async () => result.current.reportVideoPosition(10.4, false));

        expect(bodies()).toEqual([{ positionSeconds: 10 }]);
    });

    it("flushes on pause, but only when the position changed", async () => {
        const { result } = await loadPlayer();

        await act(async () => result.current.reportVideoPosition(4, true));
        await act(async () => undefined);
        await act(async () => result.current.reportVideoPosition(4, true));

        expect(bodies()).toEqual([{ positionSeconds: 4 }]);
    });

    it("sends ceil(duration) when the video ended and never more than the server duration", async () => {
        const { result } = await loadPlayer(makeVideoDetail({}, 36.4));

        await act(async () => result.current.reportVideoPosition(Math.ceil(36.4), true));
        await act(async () => undefined);
        await act(async () => result.current.reportVideoPosition(900, true));

        expect(bodies()[0]).toEqual({ positionSeconds: 37 });
        expect(save).toHaveBeenCalledTimes(1);
    });

    it("flushes the last known position on unmount", async () => {
        const { result, unmount } = await loadPlayer();

        await act(async () => result.current.reportVideoPosition(7, false));
        expect(save).not.toHaveBeenCalled();
        await act(async () => unmount());

        expect(bodies()).toEqual([{ positionSeconds: 7 }]);
    });

    it("flushes when the tab becomes hidden", async () => {
        const { result } = await loadPlayer();
        await act(async () => result.current.reportVideoPosition(6, false));
        const original = Object.getOwnPropertyDescriptor(Document.prototype, "visibilityState");
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });

        await act(async () => {
            document.dispatchEvent(new Event("visibilitychange"));
        });

        expect(bodies()).toEqual([{ positionSeconds: 6 }]);
        delete (document as unknown as Record<string, unknown>).visibilityState;
        if (original !== undefined) Object.defineProperty(Document.prototype, "visibilityState", original);
    });

    it("keeps one request in flight and lets the latest ping win", async () => {
        const first = deferred();
        save.mockReturnValueOnce(first.promise);
        const { result } = await loadPlayer();

        await act(async () => result.current.reportVideoPosition(10, false));
        await act(async () => result.current.reportVideoPosition(20, false));
        await act(async () => result.current.reportVideoPosition(30, false));
        expect(save).toHaveBeenCalledTimes(1);
        await act(async () => first.handle.resolve(makeProgress({ status: "IN_PROGRESS" })));

        expect(bodies()).toEqual([{ positionSeconds: 10 }, { positionSeconds: 30 }]);
    });

    it("replaces the progress with the server's answer", async () => {
        save.mockResolvedValue(makeProgress({ status: "COMPLETED", completedAt: "2026-01-01T00:00:00Z" }));
        const { result } = await loadPlayer();

        await act(async () => result.current.reportVideoPosition(95, true));

        expect(result.current.progress?.status).toBe("COMPLETED");
    });

    it("stops pinging after a 4xx and says progress is not saved", async () => {
        save.mockRejectedValueOnce(new LearningApiError(400, "invalid_request", "positionSeconds", "bad"));
        const { result } = await loadPlayer();

        await act(async () => result.current.reportVideoPosition(10, false));
        await act(async () => result.current.reportVideoPosition(30, false));

        expect(result.current.pingBlocked).toBe(true);
        expect(save).toHaveBeenCalledTimes(1);
    });

    it("treats 423 (read-only) like any 4xx", async () => {
        save.mockRejectedValueOnce(new LearningApiError(423, null, null, "read only"));
        const { result } = await loadPlayer();

        await act(async () => result.current.reportVideoPosition(10, false));

        expect(result.current.pingBlocked).toBe(true);
    });

    it("retries the queued ping at the next trigger after a network error", async () => {
        save.mockRejectedValueOnce(new TypeError("network"));
        const { result } = await loadPlayer();

        await act(async () => result.current.reportVideoPosition(10, false));
        expect(result.current.pingBlocked).toBe(false);
        await act(async () => result.current.reportVideoPosition(21, false));

        expect(bodies()).toEqual([{ positionSeconds: 10 }, { positionSeconds: 21 }]);
    });
});

describe("useLessonPlayer step pings", () => {
    it("pings a step only when it is beyond the server's last step", async () => {
        const { result } = await loadPlayer(
            makeDetail({}, { progress: makeProgress({ status: "IN_PROGRESS", lastStep: 1 }) })
        );

        await act(async () => result.current.reportStep(0));
        await act(async () => result.current.reportStep(1));
        expect(save).not.toHaveBeenCalled();
        await act(async () => result.current.reportStep(2));

        expect(bodies()).toEqual([{ stepIndex: 2 }]);
    });

    it("pings the first step of a fresh lesson", async () => {
        const { result } = await loadPlayer(makeDetail());

        await act(async () => result.current.reportStep(0));

        expect(bodies()).toEqual([{ stepIndex: 0 }]);
    });
});

describe("useLessonPlayer video errors", () => {
    it("re-fetches the lesson once, then gives up", async () => {
        const { result } = await loadPlayer();
        expect(load).toHaveBeenCalledTimes(1);

        await act(async () => result.current.refreshAfterVideoError());
        expect(load).toHaveBeenCalledTimes(2);
        expect(result.current.videoUnavailable).toBe(false);
        await act(async () => result.current.refreshAfterVideoError());

        expect(load).toHaveBeenCalledTimes(2);
        expect(result.current.videoUnavailable).toBe(true);
    });

    it("reports the server's videoUnavailable flag", async () => {
        const { result } = await loadPlayer({ ...makeVideoDetail(), video: null, videoUnavailable: true });

        expect(result.current.videoUnavailable).toBe(true);
    });
});

describe("useLessonPlayer loading", () => {
    it("exposes the failure of the lesson call", async () => {
        load.mockRejectedValue(new LearningApiError(404, "lesson_not_found", null, "gone"));
        const { result } = renderHook(() => useLessonPlayer("astra", ID_A));
        await act(async () => undefined);

        expect(result.current.error).toEqual({ status: 404, code: "lesson_not_found" });
        expect(result.current.detail).toBeNull();
    });
});
