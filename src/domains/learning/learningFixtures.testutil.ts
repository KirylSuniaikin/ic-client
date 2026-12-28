import type {
    CourseTO,
    LearnerQuizTO,
    LearningHomeTO,
    LessonCardTO,
    LessonDetailTO,
    LessonProgressTO,
    LessonStepTO,
    QuizResultTO,
    TeamMemberLearningTO,
    TeamLearningPageTO,
} from "./types";

export const ID_A = "11111111-1111-4111-8111-111111111111";
export const ID_B = "22222222-2222-4222-8222-222222222222";
export const ID_C = "33333333-3333-4333-8333-333333333333";
export const ID_D = "44444444-4444-4444-8444-444444444444";
export const COURSE_1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const COURSE_2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

export function makeProgress(overrides: Partial<LessonProgressTO> = {}): LessonProgressTO {
    return {
        status: "NOT_STARTED",
        positionSeconds: 0,
        watchedSeconds: 0,
        lastStep: null,
        contentDone: false,
        quizPassed: false,
        bestScorePercent: null,
        completedAt: null,
        updatedAt: null,
        ...overrides,
    };
}

export function makeLesson(id: string, overrides: Partial<LessonCardTO> = {}): LessonCardTO {
    return {
        source: "astra",
        id,
        courseId: null,
        position: 0,
        title: `Lesson ${id.slice(0, 2)}`,
        titleAr: null,
        summary: null,
        summaryAr: null,
        audiences: ["WAITER"],
        hasVideo: false,
        videoSeconds: null,
        estimatedMinutes: null,
        stepCount: 3,
        hasQuiz: false,
        posterPath: null,
        publishedAt: "2026-01-01T00:00:00Z",
        isNew: false,
        progress: makeProgress(),
        coverPath: null,
        ...overrides,
    };
}

export function makeCourse(id: string, lessons: LessonCardTO[], overrides: Partial<CourseTO> = {}): CourseTO {
    return {
        source: "astra",
        id,
        title: `Course ${id.slice(0, 2)}`,
        titleAr: null,
        description: null,
        descriptionAr: null,
        startHere: false,
        position: 0,
        lessons: lessons.map((lesson) => ({ ...lesson, courseId: id })),
        ...overrides,
    };
}

export function makeHome(overrides: Partial<LearningHomeTO> = {}): LearningHomeTO {
    return {
        audiences: ["WAITER"],
        courses: [],
        lessons: [],
        canViewTeam: false,
        canManage: false,
        customLessons: false,
        astraUnavailable: false,
        ...overrides,
    };
}

export function makeSteps(count: number): LessonStepTO[] {
    return Array.from({ length: count }, (_v, index) => ({
        index,
        text: `Step text ${index + 1}`,
        textAr: null,
        imagePath: null,
    }));
}

export function makeQuiz(): LearnerQuizTO {
    return {
        passPercent: 67,
        questions: [
            {
                id: "q1",
                kind: "SINGLE",
                text: "Pick one",
                textAr: null,
                options: [
                    { id: "o1", text: "Alpha", textAr: null },
                    { id: "o2", text: "Beta", textAr: null },
                ],
            },
            {
                id: "q2",
                kind: "MULTI",
                text: "Pick many",
                textAr: null,
                options: [
                    { id: "o3", text: "Gamma", textAr: null },
                    { id: "o4", text: "Delta", textAr: null },
                ],
            },
        ],
    };
}

export function makeDetail(
    overrides: Partial<LessonDetailTO> = {},
    lesson: Partial<LessonCardTO> = {}
): LessonDetailTO {
    return {
        lesson: makeLesson(ID_A, { stepCount: 3, ...lesson }),
        steps: makeSteps(3),
        video: null,
        videoUnavailable: false,
        quiz: null,
        ...overrides,
    };
}

export function makeVideoDetail(lesson: Partial<LessonCardTO> = {}, durationSeconds = 100): LessonDetailTO {
    return makeDetail(
        {
            steps: [],
            video: {
                url: "https://files.example/v.mp4",
                expiresAt: "2099-01-01T00:00:00Z",
                durationSeconds,
                width: 1280,
                height: 720,
            },
        },
        { hasVideo: true, videoSeconds: durationSeconds, stepCount: 0, ...lesson }
    );
}

export function makeQuizResult(overrides: Partial<QuizResultTO> = {}): QuizResultTO {
    return {
        scorePercent: 50,
        passed: false,
        passPercent: 67,
        questions: [
            { questionId: "q1", correct: true, correctOptionIds: ["o1"] },
            { questionId: "q2", correct: false, correctOptionIds: ["o3", "o4"] },
        ],
        progress: makeProgress({ status: "IN_PROGRESS", bestScorePercent: 50 }),
        ...overrides,
    };
}

export function makeMember(staffId: number, overrides: Partial<TeamMemberLearningTO> = {}): TeamMemberLearningTO {
    return {
        staffId,
        name: `Person ${staffId}`,
        roleKey: "WAITER",
        roleName: "Waiter",
        branchId: "b1",
        branchName: "Seef",
        assigned: 8,
        completed: 3,
        inProgress: 2,
        lastActivityAt: "2026-02-03T10:15:00Z",
        averageQuizScore: 80,
        ...overrides,
    };
}

export function makeTeamPage(
    items: TeamMemberLearningTO[],
    overrides: Partial<TeamLearningPageTO> = {}
): TeamLearningPageTO {
    return {
        items,
        page: 0,
        size: 25,
        total: items.length,
        branches: [
            { id: "b1", name: "Seef" },
            { id: "b2", name: "Hidd" },
        ],
        roles: [
            { key: "WAITER", name: "Waiter" },
            { key: "COOK", name: "Cook" },
        ],
        ...overrides,
    };
}
