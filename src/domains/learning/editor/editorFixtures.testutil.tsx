import * as React from "react";
import { jest } from "@jest/globals";
import { MemoryRouter } from "react-router-dom";
import type { LearningContentApi } from "../api";
import type { ContentLibraryTO, CourseEditTO, LearningAudience, LessonEditTO } from "../types";
import { LearningEditorApp } from "./components/LearningEditorApp";
import type { EditorFrameProps, LearningEditorConfig } from "./LearningEditorContext";

export const LESSON_1 = "11111111-1111-4111-8111-111111111111";
export const LESSON_2 = "22222222-2222-4222-8222-222222222222";
export const LESSON_3 = "33333333-3333-4333-8333-333333333333";
export const COURSE_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const COURSE_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

export function makeEditCourse(id: string, overrides: Partial<CourseEditTO> = {}): CourseEditTO {
    return {
        id,
        slug: null,
        title: `Course ${id.slice(0, 2)}`,
        titleAr: null,
        description: null,
        descriptionAr: null,
        startHere: false,
        position: 0,
        updatedAt: "2026-02-01T10:00:00Z",
        ...overrides,
    };
}

export function makeEditLesson(id: string, overrides: Partial<LessonEditTO> = {}): LessonEditTO {
    const audiences: LearningAudience[] = ["WAITER"];
    return {
        id,
        slug: null,
        courseId: null,
        position: 0,
        title: `Lesson ${id.slice(0, 2)}`,
        titleAr: null,
        summary: null,
        summaryAr: null,
        audiences,
        estimatedMinutes: null,
        posterImageId: null,
        published: false,
        publishedAt: null,
        updatedAt: "2026-02-01T10:00:00Z",
        steps: [{ text: "A step", textAr: null, imageId: null, imagePath: null }],
        video: null,
        quiz: null,
        posterPath: null,
        ...overrides,
    };
}

export function makeLibrary(overrides: Partial<ContentLibraryTO> = {}): ContentLibraryTO {
    return {
        courses: [],
        lessons: [],
        limits: {
            maxLessons: 200,
            maxSteps: 30,
            maxVideoBytes: 524_288_000,
            maxVideoSeconds: 1200,
            maxImageBytes: 5_242_880,
        },
        videoAvailable: true,
        ...overrides,
    };
}

type Method<K extends keyof LearningContentApi> = LearningContentApi[K];

function stub<K extends keyof LearningContentApi>() {
    return jest.fn<ReturnType<Method<K>>, Parameters<Method<K>>>();
}

const mockedApi = (api: LearningContentApi) => jest.mocked(api);
export type MockedApi = ReturnType<typeof mockedApi>;

/** Every call is a jest mock; each test sets the answers it needs. */
export function makeApi(): MockedApi {
    return mockedApi({
        fetchLibrary: stub<"fetchLibrary">(),
        fetchLesson: stub<"fetchLesson">(),
        createLesson: stub<"createLesson">(),
        updateLesson: stub<"updateLesson">(),
        deleteLesson: stub<"deleteLesson">(),
        saveQuiz: stub<"saveQuiz">(),
        deleteQuiz: stub<"deleteQuiz">(),
        startVideoUpload: stub<"startVideoUpload">(),
        completeVideoUpload: stub<"completeVideoUpload">(),
        deleteVideo: stub<"deleteVideo">(),
        previewVideo: stub<"previewVideo">(),
        uploadImage: stub<"uploadImage">(),
        fetchImage: stub<"fetchImage">(),
        createCourse: stub<"createCourse">(),
        updateCourse: stub<"updateCourse">(),
        deleteCourse: stub<"deleteCourse">(),
        reorder: stub<"reorder">(),
    });
}

export function TestFrame({ title, onBack, actions, children }: EditorFrameProps): React.JSX.Element {
    return (
        <div data-testid="test-frame">
            <h1>{title}</h1>
            {onBack !== undefined && (
                <button type="button" onClick={onBack}>
                    frame-back
                </button>
            )}
            {actions}
            {children}
        </div>
    );
}

export function makeConfig(
    api: LearningContentApi,
    overrides: Partial<LearningEditorConfig> = {}
): LearningEditorConfig {
    return {
        api,
        audiences: ["WAITER", "CASHIER", "KITCHEN", "MANAGER", "OWNER"],
        canEdit: true,
        base: "/admin/learn/manage",
        navigate: jest.fn(),
        onExit: jest.fn(),
        Frame: TestFrame,
        ...overrides,
    };
}

/** The whole editor at `path`, as a host mounts it. */
export function EditorAt({ config, path }: { config: LearningEditorConfig; path: string }): React.JSX.Element {
    return (
        <MemoryRouter initialEntries={[path]}>
            <LearningEditorApp config={config} />
        </MemoryRouter>
    );
}
