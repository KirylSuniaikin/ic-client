import { describe, it, expect, beforeEach, jest } from "@jest/globals";
import { BASE_URL, authFetch } from "../../shared/api/client";
import {
    businessLearningContentApi,
    createLearningContentApi,
    fetchLearningHome,
    fetchLearningImage,
    fetchLesson,
    fetchLessonTeamProgress,
    fetchStaffLearning,
    fetchTeamLearning,
    saveLessonProgress,
    seedLearning,
    submitQuiz,
} from "./api";
import { LearningApiError } from "./types";

jest.mock("../../shared/api/client");

const staffFetch = jest.mocked(authFetch);
const transportFetch = jest.fn<Promise<Response>, [string, RequestInit]>();

function answer(status: number, body: unknown = null): Response {
    return new Response(body === null ? null : JSON.stringify(body), { status });
}

async function failureOf(promise: Promise<unknown>): Promise<LearningApiError> {
    try {
        await promise;
    } catch (error) {
        if (error instanceof LearningApiError) return error;
        throw error;
    }
    throw new Error("expected a LearningApiError");
}

beforeEach(() => {
    staffFetch.mockReset();
    transportFetch.mockReset();
});

describe("learner and team calls", () => {
    it("reads the home list with the default scope and with ALL", async () => {
        staffFetch.mockImplementation(() => Promise.resolve(answer(200, { courses: [] })));

        await fetchLearningHome();
        await fetchLearningHome("ALL");

        expect(staffFetch).toHaveBeenNthCalledWith(1, `${BASE_URL}/platform/learning/lessons`, { method: "GET" });
        expect(staffFetch).toHaveBeenNthCalledWith(2, `${BASE_URL}/platform/learning/lessons?scope=ALL`, {
            method: "GET",
        });
    });

    it("opens a lesson by source and id", async () => {
        staffFetch.mockImplementation(() => Promise.resolve(answer(200, { steps: [] })));

        await fetchLesson("astra", "abc");

        expect(staffFetch).toHaveBeenCalledWith(`${BASE_URL}/platform/learning/lessons/astra/abc`, { method: "GET" });
    });

    it("puts a progress ping and posts quiz answers as JSON", async () => {
        staffFetch.mockImplementation(() => Promise.resolve(answer(200, {})));

        await saveLessonProgress("business", "abc", { positionSeconds: 12 });
        await submitQuiz("business", "abc", { answers: [{ questionId: "q", optionIds: ["o"] }] });

        const [ping, quiz] = staffFetch.mock.calls;
        expect(ping[0]).toBe(`${BASE_URL}/platform/learning/lessons/business/abc/progress`);
        expect(ping[1]).toMatchObject({ method: "PUT", body: JSON.stringify({ positionSeconds: 12 }) });
        expect(quiz[0]).toBe(`${BASE_URL}/platform/learning/lessons/business/abc/quiz/attempts`);
        expect(quiz[1]).toMatchObject({
            method: "POST",
            body: JSON.stringify({ answers: [{ questionId: "q", optionIds: ["o"] }] }),
        });
    });

    it("builds the team query from the filters and leaves empty ones out", async () => {
        staffFetch.mockImplementation(() => Promise.resolve(answer(200, { items: [] })));

        await fetchTeamLearning({ branchId: "b1", role: "WAITER", page: 2, size: 10 });
        await fetchTeamLearning();
        await fetchLessonTeamProgress("astra", "l1", { branchId: "b1", role: "" });
        await fetchStaffLearning(7);

        const urls = staffFetch.mock.calls.map((call) => call[0]);
        expect(urls).toEqual([
            `${BASE_URL}/platform/learning/team?branchId=b1&role=WAITER&page=2&size=10`,
            `${BASE_URL}/platform/learning/team`,
            `${BASE_URL}/platform/learning/team/lessons/astra/l1?branchId=b1`,
            `${BASE_URL}/platform/learning/team/staff/7`,
        ]);
    });

    it("fetches an image path through the staff session as a Blob", async () => {
        staffFetch.mockImplementation(() => Promise.resolve(new Response(new Blob(["png"]), { status: 200 })));

        const blob = await fetchLearningImage("/api/platform/learning/images/astra/i1");

        expect(staffFetch).toHaveBeenCalledWith(`${BASE_URL}/platform/learning/images/astra/i1`, { method: "GET" });
        expect(blob.size).toBe(3);
    });
});

describe("LearningApiError", () => {
    it("carries the code and the field of an {error, field} body", async () => {
        staffFetch.mockImplementation(() =>
            Promise.resolve(answer(400, { error: "invalid_request", field: "positionSeconds" }))
        );

        const error = await failureOf(saveLessonProgress("astra", "x", { positionSeconds: 9999 }));

        expect(error.status).toBe(400);
        expect(error.code).toBe("invalid_request");
        expect(error.field).toBe("positionSeconds");
    });

    it("carries the feature of an {error, feature} body in the field", async () => {
        staffFetch.mockImplementation(() =>
            Promise.resolve(answer(403, { error: "feature_not_enabled", feature: "LEARNING" }))
        );

        const error = await failureOf(fetchLearningHome());

        expect(error.code).toBe("feature_not_enabled");
        expect(error.field).toBe("LEARNING");
    });

    it("falls back to the status line when the body is not JSON", async () => {
        staffFetch.mockImplementation(() => Promise.resolve(new Response("oops", { status: 502 })));

        const error = await failureOf(fetchLesson("astra", "x"));

        expect(error.code).toBeNull();
        expect(error.message).toBe("Request failed (HTTP 502)");
    });
});

describe("createLearningContentApi", () => {
    const api = createLearningContentApi({ base: "http://host/api/platform/learning/manage", fetch: transportFetch });

    it("reads the library and one lesson from its own base", async () => {
        transportFetch.mockImplementation(() => Promise.resolve(answer(200, {})));

        await api.fetchLibrary();
        await api.fetchLesson("l1");

        expect(transportFetch).toHaveBeenNthCalledWith(1, "http://host/api/platform/learning/manage", {
            method: "GET",
        });
        expect(transportFetch).toHaveBeenNthCalledWith(2, "http://host/api/platform/learning/manage/lessons/l1", {
            method: "GET",
        });
    });

    it("creates, replaces and deletes lessons with the right verbs", async () => {
        transportFetch.mockImplementation(() => Promise.resolve(answer(200, {})));
        const request = { title: "T", audiences: ["WAITER" as const], steps: [{ text: "s" }] };

        await api.createLesson(request);
        await api.updateLesson("l1", request);
        transportFetch.mockImplementation(() => Promise.resolve(answer(204)));
        await api.deleteLesson("l1");

        const calls = transportFetch.mock.calls;
        expect(calls[0][1]).toMatchObject({ method: "POST", body: JSON.stringify(request) });
        expect(calls[1][0]).toBe("http://host/api/platform/learning/manage/lessons/l1");
        expect(calls[1][1]).toMatchObject({ method: "PUT" });
        expect(calls[2][1]).toEqual({ method: "DELETE" });
    });

    it("saves and deletes a quiz and runs the video upload steps", async () => {
        transportFetch.mockImplementation(() => Promise.resolve(answer(200, {})));

        await api.saveQuiz("l1", { passPercent: 60, questions: [] });
        await api.deleteQuiz("l1");
        await api.startVideoUpload("l1", {
            fileName: "a.mp4",
            contentType: "video/mp4",
            sizeBytes: 5,
            durationSeconds: 3,
        });
        await api.completeVideoUpload("l1", "v1");
        await api.deleteVideo("l1");
        await api.previewVideo("l1");

        const calls = transportFetch.mock.calls.map(
            (call) => `${call[1].method} ${call[0].replace("http://host/api/platform/learning/manage", "")}`
        );
        expect(calls).toEqual([
            "PUT /lessons/l1/quiz",
            "DELETE /lessons/l1/quiz",
            "POST /lessons/l1/video",
            "POST /lessons/l1/video/v1/complete",
            "DELETE /lessons/l1/video",
            "GET /lessons/l1/video/preview",
        ]);
    });

    it("uploads an image as multipart form data under the file field", async () => {
        transportFetch.mockImplementation(() => Promise.resolve(answer(201, { id: "i1" })));

        await api.uploadImage(new Blob(["x"]), "a.png");

        const [url, init] = transportFetch.mock.calls[0];
        expect(url).toBe("http://host/api/platform/learning/manage/images");
        expect(init.method).toBe("POST");
        expect(init.body).toBeInstanceOf(FormData);
        expect((init.body as FormData).get("file")).toBeInstanceOf(Blob); // a FormData entry is typed File | string
    });

    it("manages courses", async () => {
        transportFetch.mockImplementation(() => Promise.resolve(answer(200, {})));

        await api.createCourse({ title: "C" });
        await api.updateCourse("c1", { title: "C2" });
        transportFetch.mockImplementation(() => Promise.resolve(answer(204)));
        await api.deleteCourse("c1");

        expect(transportFetch.mock.calls.map((call) => `${call[1].method} ${call[0].split("/manage")[1]}`)).toEqual([
            "POST /courses",
            "PUT /courses/c1",
            "DELETE /courses/c1",
        ]);
    });

    it("saves the order with one PUT of the two id lists", async () => {
        transportFetch.mockImplementation(() => Promise.resolve(answer(200, { courses: [] })));
        const request = { courseIds: ["c2", "c1"], lessonIds: ["l3", "l1"] };

        const library = await api.reorder(request);

        const [url, init] = transportFetch.mock.calls[0];
        expect(url).toBe("http://host/api/platform/learning/manage/order");
        expect(init).toMatchObject({ method: "PUT", body: JSON.stringify(request) });
        expect(library).toEqual({ courses: [] });
    });
});

describe("the business content api", () => {
    it("posts the starter-lessons request through the staff session", async () => {
        staffFetch.mockImplementation(() =>
            Promise.resolve(answer(200, { coursesCreated: 5, lessonsCreated: 25, lessonsSkipped: 0, imagesStored: 38 }))
        );

        const result = await seedLearning();

        expect(staffFetch).toHaveBeenCalledWith(`${BASE_URL}/platform/learning/manage/seed`, { method: "POST" });
        expect(result.coursesCreated).toBe(5);
    });

    it("reads a refusal by role, a 403 with no body, as an error without a code", async () => {
        staffFetch.mockImplementation(() => Promise.resolve(new Response(null, { status: 403 })));

        const failure = await failureOf(businessLearningContentApi.fetchLibrary());

        expect(failure.status).toBe(403);
        expect(failure.code).toBeNull();
    });

    it("reads the library through the staff session", async () => {
        staffFetch.mockImplementation(() => Promise.resolve(answer(200, {})));

        await businessLearningContentApi.fetchLibrary();

        expect(staffFetch).toHaveBeenCalledWith(`${BASE_URL}/platform/learning/manage`, { method: "GET" });
    });

    it("sends the reorder through the staff session", async () => {
        staffFetch.mockImplementation(() => Promise.resolve(answer(200, {})));

        await businessLearningContentApi.reorder({ courseIds: ["c1"], lessonIds: [] });

        expect(staffFetch).toHaveBeenCalledWith(`${BASE_URL}/platform/learning/manage/order`, expect.objectContaining({ method: "PUT" }));
    });

    it("fetches an editor image with the staff session", async () => {
        staffFetch.mockImplementation(() => Promise.resolve(new Response(new Blob(["a"]), { status: 200 })));

        await businessLearningContentApi.fetchImage("/api/platform/learning/manage/images/i1");

        expect(staffFetch).toHaveBeenCalledWith(`${BASE_URL}/platform/learning/manage/images/i1`, { method: "GET" });
    });
});
