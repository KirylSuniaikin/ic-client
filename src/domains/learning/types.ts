// Shapes of the Learn endpoints (backend: platform.learning.dto.LearningDTOs). Instants are ISO strings, ids are UUID strings.
export type LessonSource = "astra" | "business";

export const LEARNING_AUDIENCES = ["WAITER", "CASHIER", "KITCHEN", "MANAGER", "OWNER", "INSTALLER"] as const;
export type LearningAudience = (typeof LEARNING_AUDIENCES)[number];

export type LessonProgressStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
export type LearningScope = "MINE" | "ALL";
export type QuestionKind = "SINGLE" | "MULTI";

export const LEARNING_ERROR_CODES = [
    "invalid_request",
    "lesson_not_publishable",
    "lesson_not_found",
    "course_not_found",
    "quiz_not_found",
    "image_not_found",
    "video_not_found",
    "staff_not_found",
    "learning_not_available",
    "too_many_lessons",
    "too_many_courses",
    "too_many_images",
    "video_not_uploaded",
    "video_rejected",
    "unsupported_video_format",
    "unsupported_video_codec",
    "video_too_large",
    "video_too_long",
    "invalid_image",
    "unsupported_image_type",
    "too_many_attempts",
    "video_storage_unavailable",
    "control_plane_unavailable",
    "permission_denied",
    "feature_not_enabled",
    "image_storage_unavailable",
    "image_storage_failed",
    "seed_media_missing",
] as const;
export type LearningErrorCode = (typeof LEARNING_ERROR_CODES)[number];

export function isLearningErrorCode(value: unknown): value is LearningErrorCode {
    return typeof value === "string" && LEARNING_ERROR_CODES.some((code) => code === value);
}

/** `field` names the offending request field; for `feature_not_enabled` it holds the feature key. */
export class LearningApiError extends Error {
    readonly status: number;
    readonly code: string | null;
    readonly field: string | null;

    constructor(status: number, code: string | null, field: string | null, message: string) {
        super(message);
        this.name = "LearningApiError";
        this.status = status;
        this.code = code;
        this.field = field;
    }
}

export interface BranchOptionTO {
    id: string;
    name: string;
}

// ---- learner ----

export interface LessonProgressTO {
    status: LessonProgressStatus;
    positionSeconds: number;
    watchedSeconds: number;
    lastStep: number | null;
    contentDone: boolean;
    quizPassed: boolean;
    bestScorePercent: number | null;
    completedAt: string | null;
    updatedAt: string | null;
}

export interface LessonCardTO {
    source: LessonSource;
    id: string;
    courseId: string | null;
    position: number;
    title: string;
    titleAr: string | null;
    summary: string | null;
    summaryAr: string | null;
    audiences: LearningAudience[];
    hasVideo: boolean;
    videoSeconds: number | null;
    estimatedMinutes: number | null;
    stepCount: number;
    hasQuiz: boolean;
    posterPath: string | null;
    publishedAt: string | null;
    isNew: boolean;
    progress: LessonProgressTO;
    /** Poster, else the first step picture, else null; `posterPath` stays the explicit poster only. */
    coverPath: string | null;
}

export interface CourseTO {
    source: LessonSource;
    id: string;
    title: string;
    titleAr: string | null;
    description: string | null;
    descriptionAr: string | null;
    startHere: boolean;
    position: number;
    lessons: LessonCardTO[];
}

export interface LearningHomeTO {
    audiences: LearningAudience[];
    courses: CourseTO[];
    lessons: LessonCardTO[];
    canViewTeam: boolean;
    canManage: boolean;
    customLessons: boolean;
    astraUnavailable: boolean;
}

export interface LessonStepTO {
    index: number;
    text: string;
    textAr: string | null;
    imagePath: string | null;
}

export interface LessonVideoTO {
    url: string;
    expiresAt: string;
    durationSeconds: number;
    width: number | null;
    height: number | null;
}

export interface LearnerOptionTO {
    id: string;
    text: string;
    textAr: string | null;
}

export interface LearnerQuestionTO {
    id: string;
    kind: QuestionKind;
    text: string;
    textAr: string | null;
    options: LearnerOptionTO[];
}

export interface LearnerQuizTO {
    passPercent: number;
    questions: LearnerQuestionTO[];
}

export interface LessonDetailTO {
    lesson: LessonCardTO;
    steps: LessonStepTO[];
    video: LessonVideoTO | null;
    videoUnavailable: boolean;
    quiz: LearnerQuizTO | null;
}

export interface LessonProgressRequest {
    positionSeconds?: number;
    stepIndex?: number;
}

export interface QuizAnswerRequest {
    questionId: string;
    optionIds: string[];
}

export interface SubmitQuizRequest {
    answers: QuizAnswerRequest[];
}

export interface QuizQuestionResultTO {
    questionId: string;
    correct: boolean;
    correctOptionIds: string[];
}

export interface QuizResultTO {
    scorePercent: number;
    passed: boolean;
    passPercent: number;
    questions: QuizQuestionResultTO[];
    progress: LessonProgressTO;
}

// ---- team ----

export interface RoleOptionTO {
    key: string;
    name: string;
}

export interface TeamMemberLearningTO {
    staffId: number;
    name: string;
    roleKey: string;
    roleName: string;
    branchId: string | null;
    branchName: string | null;
    assigned: number;
    completed: number;
    inProgress: number;
    lastActivityAt: string | null;
    averageQuizScore: number | null;
}

export interface TeamLearningPageTO {
    items: TeamMemberLearningTO[];
    page: number;
    size: number;
    total: number;
    branches: BranchOptionTO[];
    roles: RoleOptionTO[];
}

export interface TeamLessonEntryTO {
    staffId: number;
    name: string;
    roleName: string;
    branchName: string | null;
    status: LessonProgressStatus;
    completedAt: string | null;
    lastActivityAt: string | null;
    bestScorePercent: number | null;
}

export interface LessonTeamProgressTO {
    lesson: LessonCardTO;
    finished: TeamLessonEntryTO[];
    notFinished: TeamLessonEntryTO[];
}

export interface StaffLearningTO {
    staffId: number;
    name: string;
    roleName: string;
    branchName: string | null;
    lessons: LessonCardTO[];
}

export interface TeamLearningFilters {
    branchId?: string;
    role?: string;
    page?: number;
    size?: number;
}

// ---- editing (business owner and Astra console) ----

export interface LearningLimitsTO {
    maxLessons: number;
    maxSteps: number;
    maxVideoBytes: number;
    maxVideoSeconds: number;
    maxImageBytes: number;
}

export interface CourseEditTO {
    id: string;
    slug: string | null;
    title: string;
    titleAr: string | null;
    description: string | null;
    descriptionAr: string | null;
    startHere: boolean;
    position: number;
    updatedAt: string;
}

export interface StepEditTO {
    text: string;
    textAr: string | null;
    imageId: string | null;
    imagePath: string | null;
}

export interface LessonVideoEditTO {
    id: string;
    status: "UPLOADING" | "READY";
    sizeBytes: number;
    durationSeconds: number;
    width: number | null;
    height: number | null;
}

export interface OptionEditTO {
    id: string;
    text: string;
    textAr: string | null;
    correct: boolean;
}

export interface QuestionEditTO {
    id: string;
    kind: QuestionKind;
    text: string;
    textAr: string | null;
    options: OptionEditTO[];
}

export interface QuizEditTO {
    passPercent: number;
    questions: QuestionEditTO[];
}

export interface LessonEditTO {
    id: string;
    slug: string | null;
    courseId: string | null;
    position: number;
    title: string;
    titleAr: string | null;
    summary: string | null;
    summaryAr: string | null;
    audiences: LearningAudience[];
    estimatedMinutes: number | null;
    posterImageId: string | null;
    published: boolean;
    publishedAt: string | null;
    updatedAt: string;
    steps: StepEditTO[];
    video: LessonVideoEditTO | null;
    quiz: QuizEditTO | null;
    posterPath: string | null;
}

export interface ContentLibraryTO {
    courses: CourseEditTO[];
    lessons: LessonEditTO[];
    limits: LearningLimitsTO;
    videoAvailable: boolean;
}

export interface StepRequest {
    text: string;
    textAr?: string | null;
    imageId?: string | null;
}

export interface UpsertLessonRequest {
    courseId?: string | null;
    position?: number | null;
    title: string;
    titleAr?: string | null;
    summary?: string | null;
    summaryAr?: string | null;
    audiences: LearningAudience[];
    estimatedMinutes?: number | null;
    posterImageId?: string | null;
    steps: StepRequest[];
    published?: boolean | null;
}

export interface OptionRequest {
    text: string;
    textAr?: string | null;
    correct: boolean;
}

export interface QuestionRequest {
    kind: QuestionKind;
    text: string;
    textAr?: string | null;
    options: OptionRequest[];
}

export interface UpsertQuizRequest {
    passPercent: number;
    questions: QuestionRequest[];
}

export interface ReorderContentRequest {
    courseIds: string[];
    lessonIds: string[];
}

export interface UpsertCourseRequest {
    title: string;
    titleAr?: string | null;
    description?: string | null;
    descriptionAr?: string | null;
    startHere?: boolean | null;
    position?: number | null;
}

export interface StartLessonVideoUploadRequest {
    fileName: string;
    contentType: string;
    sizeBytes: number;
    durationSeconds: number;
    width?: number | null;
    height?: number | null;
}

export interface UploadTargetTO {
    url: string;
    method: string;
    headers: Record<string, string>;
    expiresAt: string;
}

export interface LessonVideoUploadTO {
    video: LessonVideoEditTO;
    upload: UploadTargetTO;
}

export interface PlaybackTO {
    url: string;
    expiresAt: string;
}

export interface LearningImageTO {
    id: string;
    path: string;
    contentType: string;
    sizeBytes: number;
    width: number | null;
    height: number | null;
}

export interface LearningSeedResultTO {
    coursesCreated: number;
    lessonsCreated: number;
    lessonsSkipped: number;
    imagesStored: number;
}
