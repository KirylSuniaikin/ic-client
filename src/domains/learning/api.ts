// Calls of the Learn endpoints, all with the staff session. The wire format (paths, methods, bodies) is shared with the
// backend's platform.learning module and must not drift from it.
import { BASE_URL, authFetch } from "../../shared/api/client";
import { LearningApiError } from "./types";
import type {
    ContentLibraryTO,
    CourseEditTO,
    LearningHomeTO,
    LearningImageTO,
    LearningSeedResultTO,
    LearningScope,
    LessonDetailTO,
    LessonEditTO,
    LessonProgressRequest,
    LessonProgressTO,
    LessonSource,
    LessonTeamProgressTO,
    LessonVideoUploadTO,
    PlaybackTO,
    QuizResultTO,
    ReorderContentRequest,
    StaffLearningTO,
    StartLessonVideoUploadRequest,
    SubmitQuizRequest,
    TeamLearningFilters,
    TeamLearningPageTO,
    UpsertCourseRequest,
    UpsertLessonRequest,
    UpsertQuizRequest,
} from "./types";

export interface LearningContentTransport {
    base: string;
    fetch: (url: string, init: RequestInit) => Promise<Response>;
}

export interface LearningContentApi {
    fetchLibrary: () => Promise<ContentLibraryTO>;
    fetchLesson: (lessonId: string) => Promise<LessonEditTO>;
    createLesson: (request: UpsertLessonRequest) => Promise<LessonEditTO>;
    updateLesson: (lessonId: string, request: UpsertLessonRequest) => Promise<LessonEditTO>;
    deleteLesson: (lessonId: string) => Promise<void>;
    saveQuiz: (lessonId: string, request: UpsertQuizRequest) => Promise<LessonEditTO>;
    deleteQuiz: (lessonId: string) => Promise<LessonEditTO>;
    startVideoUpload: (lessonId: string, request: StartLessonVideoUploadRequest) => Promise<LessonVideoUploadTO>;
    completeVideoUpload: (lessonId: string, videoId: string) => Promise<LessonEditTO>;
    deleteVideo: (lessonId: string) => Promise<LessonEditTO>;
    previewVideo: (lessonId: string) => Promise<PlaybackTO>;
    uploadImage: (file: Blob, fileName: string) => Promise<LearningImageTO>;
    fetchImage: (imagePath: string) => Promise<Blob>;
    createCourse: (request: UpsertCourseRequest) => Promise<CourseEditTO>;
    updateCourse: (courseId: string, request: UpsertCourseRequest) => Promise<CourseEditTO>;
    deleteCourse: (courseId: string) => Promise<void>;
    reorder: (request: ReorderContentRequest) => Promise<ContentLibraryTO>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonBlankString(value: unknown): string | null {
    return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function parseJson(text: string): unknown {
    if (text.length === 0) return null;
    try {
        return JSON.parse(text);
    } catch {
        return null;
    }
}

function statusLine(status: number): string {
    return `Request failed (HTTP ${status})`;
}

/** `{error, field}` from the learning handlers, or `{error: "feature_not_enabled", feature}` from the entitlement check. */
async function refusal(res: Response): Promise<LearningApiError> {
    const body = parseJson(await res.text());
    const code = isRecord(body) ? nonBlankString(body.error) : null;
    const field = isRecord(body) ? (nonBlankString(body.field) ?? nonBlankString(body.feature)) : null;
    return new LearningApiError(res.status, code, field, code ?? statusLine(res.status));
}

async function settle<T>(res: Response): Promise<T> {
    if (!res.ok) throw await refusal(res);
    const text = await res.text();
    try {
        // The server's DTOs are the contract; a body that parses as JSON is trusted to match.
        const body: T = JSON.parse(text);
        return body;
    } catch {
        throw new LearningApiError(res.status, null, null, statusLine(res.status));
    }
}

function jsonInit(method: string, body: unknown): RequestInit {
    return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

/** DTO paths are API paths (`/api/...`); BASE_URL already ends with the `/api` segment. */
function urlOfApiPath(path: string): string {
    return `${BASE_URL}${path.replace(/^\/api/, "")}`;
}

async function sendWith<T>(fetcher: LearningContentTransport["fetch"], url: string, init: RequestInit): Promise<T> {
    return settle<T>(await fetcher(url, init));
}

async function sendEmpty(fetcher: LearningContentTransport["fetch"], url: string, init: RequestInit): Promise<void> {
    const res = await fetcher(url, init);
    if (!res.ok) throw await refusal(res);
}

export function createLearningContentApi(transport: LearningContentTransport): LearningContentApi {
    const { base } = transport;
    const send = <T>(url: string, init: RequestInit): Promise<T> => sendWith<T>(transport.fetch, url, init);
    const lessons = `${base}/lessons`;

    return {
        fetchLibrary: () => send<ContentLibraryTO>(base, { method: "GET" }),
        fetchLesson: (lessonId) => send<LessonEditTO>(`${lessons}/${lessonId}`, { method: "GET" }),
        createLesson: (request) => send<LessonEditTO>(lessons, jsonInit("POST", request)),
        updateLesson: (lessonId, request) => send<LessonEditTO>(`${lessons}/${lessonId}`, jsonInit("PUT", request)),
        deleteLesson: (lessonId) => sendEmpty(transport.fetch, `${lessons}/${lessonId}`, { method: "DELETE" }),
        saveQuiz: (lessonId, request) => send<LessonEditTO>(`${lessons}/${lessonId}/quiz`, jsonInit("PUT", request)),
        deleteQuiz: (lessonId) => send<LessonEditTO>(`${lessons}/${lessonId}/quiz`, { method: "DELETE" }),
        startVideoUpload: (lessonId, request) =>
            send<LessonVideoUploadTO>(`${lessons}/${lessonId}/video`, jsonInit("POST", request)),
        completeVideoUpload: (lessonId, videoId) =>
            send<LessonEditTO>(`${lessons}/${lessonId}/video/${videoId}/complete`, { method: "POST" }),
        deleteVideo: (lessonId) => send<LessonEditTO>(`${lessons}/${lessonId}/video`, { method: "DELETE" }),
        previewVideo: (lessonId) => send<PlaybackTO>(`${lessons}/${lessonId}/video/preview`, { method: "GET" }),
        uploadImage: (file, fileName) => {
            const form = new FormData();
            form.append("file", file, fileName);
            return send<LearningImageTO>(`${base}/images`, { method: "POST", body: form });
        },
        fetchImage: async (imagePath) => {
            const res = await transport.fetch(urlOfApiPath(imagePath), { method: "GET" });
            if (!res.ok) throw await refusal(res);
            return res.blob();
        },
        createCourse: (request) => send<CourseEditTO>(`${base}/courses`, jsonInit("POST", request)),
        updateCourse: (courseId, request) =>
            send<CourseEditTO>(`${base}/courses/${courseId}`, jsonInit("PUT", request)),
        deleteCourse: (courseId) => sendEmpty(transport.fetch, `${base}/courses/${courseId}`, { method: "DELETE" }),
        reorder: (request) => send<ContentLibraryTO>(`${base}/order`, jsonInit("PUT", request)),
    };
}

export const businessLearningContentApi: LearningContentApi = createLearningContentApi({
    base: `${BASE_URL}/platform/learning/manage`,
    fetch: authFetch,
});

/** Loads the starter lessons; the owner only. Calling it again creates nothing and reports the lessons as skipped. */
export function seedLearning(): Promise<LearningSeedResultTO> {
    return sendWith<LearningSeedResultTO>(authFetch, `${BASE_URL}/platform/learning/manage/seed`, { method: "POST" });
}

// ---- learner and team (staff session) ----

const LEARN = `${BASE_URL}/platform/learning`;

function query(params: Record<string, string | number | undefined>): string {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== "") search.set(key, String(value));
    }
    const text = search.toString();
    return text.length === 0 ? "" : `?${text}`;
}

function teamQuery(filters: TeamLearningFilters): string {
    return query({ branchId: filters.branchId, role: filters.role, page: filters.page, size: filters.size });
}

export function fetchLearningHome(scope?: LearningScope): Promise<LearningHomeTO> {
    return sendWith<LearningHomeTO>(authFetch, `${LEARN}/lessons${query({ scope })}`, { method: "GET" });
}

export function fetchLesson(source: LessonSource, lessonId: string): Promise<LessonDetailTO> {
    return sendWith<LessonDetailTO>(authFetch, `${LEARN}/lessons/${source}/${lessonId}`, { method: "GET" });
}

/** Idempotent and monotonic on the server, so a retry cannot double-count. */
export function saveLessonProgress(
    source: LessonSource,
    lessonId: string,
    request: LessonProgressRequest
): Promise<LessonProgressTO> {
    return sendWith<LessonProgressTO>(
        authFetch,
        `${LEARN}/lessons/${source}/${lessonId}/progress`,
        jsonInit("PUT", request)
    );
}

export function submitQuiz(source: LessonSource, lessonId: string, request: SubmitQuizRequest): Promise<QuizResultTO> {
    return sendWith<QuizResultTO>(
        authFetch,
        `${LEARN}/lessons/${source}/${lessonId}/quiz/attempts`,
        jsonInit("POST", request)
    );
}

/** An authenticated image cannot be an `<img src>`: fetch the bytes, then make an object URL and revoke it on cleanup. */
export async function fetchLearningImage(path: string): Promise<Blob> {
    const res = await authFetch(urlOfApiPath(path), { method: "GET" });
    if (!res.ok) throw await refusal(res);
    return res.blob();
}

export function fetchTeamLearning(filters: TeamLearningFilters = {}): Promise<TeamLearningPageTO> {
    return sendWith<TeamLearningPageTO>(authFetch, `${LEARN}/team${teamQuery(filters)}`, { method: "GET" });
}

export function fetchLessonTeamProgress(
    source: LessonSource,
    lessonId: string,
    filters: TeamLearningFilters = {}
): Promise<LessonTeamProgressTO> {
    const url = `${LEARN}/team/lessons/${source}/${lessonId}${query({ branchId: filters.branchId, role: filters.role })}`;
    return sendWith<LessonTeamProgressTO>(authFetch, url, { method: "GET" });
}

export function fetchStaffLearning(staffId: number): Promise<StaffLearningTO> {
    return sendWith<StaffLearningTO>(authFetch, `${LEARN}/team/staff/${staffId}`, { method: "GET" });
}
