import { describe, it, expect, beforeEach, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import * as presigned from "../utils/presignedUpload";
import * as videoFile from "../utils/lessonVideoFile";
import { LearningApiError } from "../../types";
import { LESSON_1, makeApi, makeEditLesson } from "../editorFixtures.testutil";
import { useLessonVideoUpload } from "./useLessonVideoUpload";

const { UploadAbortedError } = presigned;
const put = jest.spyOn(presigned, "putToPresignedUrl");
const read = jest.spyOn(videoFile, "readVideoMetadataResult");
const LIMITS = { maxVideoBytes: 1000, maxVideoSeconds: 60 };
const GOOD = { ok: true as const, metadata: { durationSeconds: 12, width: 640, height: 360 } };
const started = {
    video: { id: "vid", status: "UPLOADING" as const, sizeBytes: 10, durationSeconds: 12, width: 640, height: 360 },
    upload: {
        url: "https://files.example/put",
        method: "PUT",
        headers: { "Content-Type": "video/mp4" },
        expiresAt: "2099-01-01T00:00:00Z",
    },
};

function file(name = "a.mp4", size = 500): File {
    return new File([new Uint8Array(size)], name, { type: name.endsWith(".mp4") ? "video/mp4" : "video/quicktime" });
}

beforeEach(() => {
    jest.resetAllMocks();
    put.mockReset();
    read.mockReset();
});

function setup() {
    const api = makeApi();
    const onLesson = jest.fn();
    const utils = renderHook(() => useLessonVideoUpload(api, LESSON_1, LIMITS, onLesson));
    return { api, onLesson, ...utils };
}

describe("useLessonVideoUpload", () => {
    it("goes checking, uploading with percent, processing, idle and hands the lesson over", async () => {
        const { api, onLesson, result } = setup();
        const lesson = makeEditLesson(LESSON_1);
        read.mockResolvedValue(GOOD);
        api.startVideoUpload.mockResolvedValue(started);
        api.completeVideoUpload.mockResolvedValue(lesson);
        let finishPut: () => void = () => undefined;
        put.mockImplementation(
            (_url, _headers, _file, onProgress) =>
                new Promise<void>((resolve) => {
                    onProgress(0.42);
                    finishPut = resolve;
                })
        );

        let running: Promise<void> = Promise.resolve();
        await act(async () => {
            running = result.current.upload(file());
            await Promise.resolve();
        });
        await act(async () => undefined);
        const during = `${result.current.phase}:${result.current.percent}`;
        await act(async () => {
            finishPut();
            await running;
        });

        expect(during).toBe("uploading:42");
        expect(result.current.phase).toBe("idle");
        expect(api.startVideoUpload).toHaveBeenCalledWith(
            LESSON_1,
            expect.objectContaining({ contentType: "video/mp4", durationSeconds: 12, width: 640, height: 360 })
        );
        expect(api.completeVideoUpload).toHaveBeenCalledWith(LESSON_1, "vid");
        expect(onLesson).toHaveBeenCalledWith(lesson);
        expect(result.current.errorKey).toBeNull();
    });

    it("shows the processing phase while the complete call runs", async () => {
        const { api, result } = setup();
        read.mockResolvedValue(GOOD);
        api.startVideoUpload.mockResolvedValue(started);
        put.mockResolvedValue(undefined);
        let answer: (lesson: ReturnType<typeof makeEditLesson>) => void = () => undefined;
        api.completeVideoUpload.mockReturnValue(
            new Promise((resolve) => {
                answer = resolve;
            })
        );

        let running: Promise<void> = Promise.resolve();
        await act(async () => {
            running = result.current.upload(file());
            await Promise.resolve();
        });
        await act(async () => undefined);
        const during = result.current.phase;
        await act(async () => {
            answer(makeEditLesson(LESSON_1));
            await running;
        });

        expect(during).toBe("processing");
        expect(result.current.phase).toBe("idle");
    });

    it.each([
        ["a.mov", 500, GOOD, "unsupported_video_format"],
        ["a.mp4", 5000, GOOD, "video_too_large"],
        ["a.mp4", 500, { ok: true as const, metadata: { durationSeconds: 99, width: 1, height: 1 } }, "video_too_long"],
    ])("refuses %s (%i bytes) before any request with %s", async (name, size, metadata, code) => {
        const { api, result } = setup();
        read.mockResolvedValue(metadata);

        await act(async () => result.current.upload(file(name, size)));

        expect(result.current.errorKey).toBe(code);
        expect(result.current.phase).toBe("idle");
        expect(api.startVideoUpload).not.toHaveBeenCalled();
    });

    it("reads an unreadable file twice before refusing it", async () => {
        const { api, result } = setup();
        read.mockResolvedValue({ ok: false, reason: "decode" });

        await act(async () => result.current.upload(file()));

        expect(read).toHaveBeenCalledTimes(2);
        expect(result.current.errorKey).toBe("unreadable");
        expect(api.startVideoUpload).not.toHaveBeenCalled();
    });

    it("goes back to idle without an error and never calls deleteVideo when the upload is cancelled", async () => {
        const { api, result } = setup();
        read.mockResolvedValue(GOOD);
        api.startVideoUpload.mockResolvedValue(started);
        put.mockImplementation(
            (_url, _headers, _file, _progress, signal) =>
                new Promise<void>((_resolve, reject) => {
                    signal.addEventListener("abort", () => reject(new UploadAbortedError()));
                })
        );

        let running: Promise<void> = Promise.resolve();
        await act(async () => {
            running = result.current.upload(file());
            await Promise.resolve();
        });
        await act(async () => undefined);
        await act(async () => {
            result.current.cancel();
            await running;
        });

        expect(result.current.phase).toBe("idle");
        expect(result.current.errorKey).toBeNull();
        expect(api.deleteVideo).not.toHaveBeenCalled();
        expect(api.completeVideoUpload).not.toHaveBeenCalled();
    });

    it("says upload_failed and never calls deleteVideo when the PUT fails", async () => {
        const { api, result } = setup();
        read.mockResolvedValue(GOOD);
        api.startVideoUpload.mockResolvedValue(started);
        put.mockRejectedValue(new Error("The upload failed"));

        await act(async () => result.current.upload(file()));

        expect(result.current.errorKey).toBe("upload_failed");
        expect(api.deleteVideo).not.toHaveBeenCalled();
    });

    it("maps a 409 from complete to video_not_uploaded and a 503 from start to video_storage_unavailable", async () => {
        const { api, result } = setup();
        read.mockResolvedValue(GOOD);
        api.startVideoUpload.mockResolvedValueOnce(started);
        put.mockResolvedValue(undefined);
        api.completeVideoUpload.mockRejectedValueOnce(new LearningApiError(409, "video_not_uploaded", null, "x"));

        await act(async () => result.current.upload(file()));
        expect(result.current.errorKey).toBe("video_not_uploaded");

        api.startVideoUpload.mockRejectedValueOnce(new LearningApiError(503, "video_storage_unavailable", null, "x"));
        await act(async () => result.current.upload(file()));
        expect(result.current.errorKey).toBe("video_storage_unavailable");
        expect(api.deleteVideo).not.toHaveBeenCalled();
    });

    it("removes the video through deleteVideo and reports a published-lesson refusal", async () => {
        const { api, onLesson, result } = setup();
        const lesson = makeEditLesson(LESSON_1);
        api.deleteVideo.mockResolvedValueOnce(lesson);

        await act(async () => result.current.removeVideo());
        expect(onLesson).toHaveBeenCalledWith(lesson);

        api.deleteVideo.mockRejectedValueOnce(new LearningApiError(400, "lesson_not_publishable", null, "x"));
        await act(async () => result.current.removeVideo());
        expect(result.current.errorKey).toBe("lesson_not_publishable");
    });
});
