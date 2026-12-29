// State of the lesson form: load, draft, validation, save (create or full replace), and the mapping of server errors.
import { useCallback, useEffect, useRef, useState } from "react";
import { logger } from "../../../../shared/utils/logger";
import { downscaleImage } from "../../../../shared/utils/imageCompress";
import { LearningApiError } from "../../types";
import type { ContentLibraryTO, LearningImageTO, LessonEditTO } from "../../types";
import { editorHref } from "../editorRoute";
import type { LearningEditorConfig } from "../LearningEditorContext";
import {
    draftFromLesson,
    emptyDraft,
    isDraftDirty,
    nextPosition,
    publishProblems,
    toUpsertRequest,
    validateLessonDraft,
} from "../utils/lessonDraft";
import type { FieldErrors, LessonDraft, PublishProblem } from "../utils/lessonDraft";

export type EditorStatus = "loading" | "ready" | "gone" | "unavailable" | "error";
export type SaveNotice = "saved" | "published" | "unpublished";
/** `learning:editor.saveErrors.*` */
export type SaveBanner = "tooManyLessons" | "readOnly" | "generic";

export interface LessonEditorState {
    status: EditorStatus;
    library: ContentLibraryTO | null;
    lesson: LessonEditTO | null;
    draft: LessonDraft;
    dirty: boolean;
    saving: boolean;
    fieldErrors: FieldErrors;
    /** The first field that has an error, for scrolling it into view. */
    errorField: string | null;
    publishReasons: PublishProblem[];
    banner: SaveBanner | null;
    notice: SaveNotice | null;
    clearNotice: () => void;
    edit: (change: (draft: LessonDraft) => LessonDraft) => void;
    setCourse: (courseId: string | null) => void;
    save: () => Promise<void>;
    remove: () => Promise<boolean>;
    adoptLesson: (lesson: LessonEditTO) => void;
    uploadPicture: (file: File) => Promise<LearningImageTO>;
    reload: () => Promise<void>;
}

export function imageErrorKey(error: unknown): "invalidImage" | "libraryFull" | "storageOff" | "generic" {
    if (error instanceof LearningApiError) {
        if (error.code === "invalid_image" || error.code === "unsupported_image_type") return "invalidImage";
        if (error.code === "too_many_images") return "libraryFull";
        if (error.code === "image_storage_unavailable") return "storageOff";
    }
    return "generic";
}

function firstKey(errors: FieldErrors): string | null {
    return Object.keys(errors)[0] ?? null;
}

export function useLessonEditor(
    config: LearningEditorConfig,
    lessonId: string | null,
    presetCourseId: string | null
): LessonEditorState {
    const { api, base, navigate } = config;
    const [status, setStatus] = useState<EditorStatus>("loading");
    const [library, setLibrary] = useState<ContentLibraryTO | null>(null);
    const [lesson, setLesson] = useState<LessonEditTO | null>(null);
    const [draft, setDraft] = useState<LessonDraft>(() => emptyDraft(presetCourseId, 0));
    const [saving, setSaving] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
    const [publishReasons, setPublishReasons] = useState<PublishProblem[]>([]);
    const [banner, setBanner] = useState<SaveBanner | null>(null);
    const [notice, setNotice] = useState<SaveNotice | null>(null);
    const mounted = useRef(true);
    // After a create the URL changes to the new id; the lesson is already in state, so it is not fetched again.
    const knownId = useRef<string | null>(null);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const load = useCallback(async (): Promise<void> => {
        setStatus("loading");
        try {
            const [fresh, existing] = await Promise.all([
                api.fetchLibrary(),
                lessonId === null ? Promise.resolve(null) : api.fetchLesson(lessonId),
            ]);
            if (!mounted.current) return;
            setLibrary(fresh);
            setLesson(existing);
            knownId.current = existing?.id ?? null;
            setDraft(
                existing === null
                    ? emptyDraft(presetCourseId, nextPosition(fresh, presetCourseId))
                    : draftFromLesson(existing)
            );
            setStatus("ready");
        } catch (failure) {
            if (!mounted.current) return;
            if (failure instanceof LearningApiError && failure.code === "lesson_not_found") setStatus("gone");
            else if (
                failure instanceof LearningApiError &&
                // A role the server keeps out of the editor gets a bare 403, with no code.
                (failure.code === "feature_not_enabled" || failure.code === "learning_not_available" || failure.status === 403)
            )
                setStatus("unavailable");
            else setStatus("error");
        }
    }, [api, lessonId, presetCourseId]);

    useEffect(() => {
        if (lessonId !== null && lessonId === knownId.current) return;
        void load();
    }, [load, lessonId]);

    const reloadLibrary = useCallback(async (): Promise<void> => {
        try {
            const fresh = await api.fetchLibrary();
            if (mounted.current) setLibrary(fresh);
        } catch (failure) {
            logger.warn(
                "[LEARNING_EDITOR] library_reload_failed",
                failure instanceof LearningApiError ? failure.status : "network"
            );
        }
    }, [api]);

    const edit = useCallback((change: (current: LessonDraft) => LessonDraft): void => {
        setDraft(change);
        setFieldErrors({});
        setPublishReasons([]);
        setBanner(null);
    }, []);

    const setCourse = useCallback(
        (courseId: string | null): void => {
            edit((current) => ({
                ...current,
                courseId,
                position: library === null ? 0 : nextPosition(library, courseId),
            }));
        },
        [edit, library]
    );

    const adoptLesson = useCallback((next: LessonEditTO): void => setLesson(next), []);

    const failSave = useCallback(
        (failure: unknown, current: LessonDraft, saved: LessonEditTO | null): void => {
            if (!(failure instanceof LearningApiError)) {
                setBanner("generic");
                return;
            }
            if (failure.code === "invalid_request" && failure.field !== null) {
                setFieldErrors({ [failure.field]: "invalid" });
            } else if (failure.code === "lesson_not_publishable") {
                const reasons = publishProblems(current, saved);
                setPublishReasons(reasons.length > 0 ? reasons : ["noContent"]);
            } else if (failure.code === "lesson_not_found") {
                setStatus("gone");
            } else if (failure.code === "course_not_found") {
                setFieldErrors({ courseId: "courseDeleted" });
                void reloadLibrary();
            } else if (failure.code === "too_many_lessons") {
                setBanner("tooManyLessons");
            } else if (failure.status === 423) {
                setBanner("readOnly");
            } else {
                setBanner("generic");
            }
        },
        [reloadLibrary]
    );

    const save = useCallback(async (): Promise<void> => {
        if (library === null) return;
        const errors = validateLessonDraft(draft, library.limits);
        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors);
            return;
        }
        if (draft.published) {
            const reasons = publishProblems(draft, lesson);
            if (reasons.length > 0) {
                setPublishReasons(reasons);
                return;
            }
        }
        setSaving(true);
        setBanner(null);
        setFieldErrors({});
        setPublishReasons([]);
        try {
            const request = toUpsertRequest(draft);
            const saved =
                lesson === null ? await api.createLesson(request) : await api.updateLesson(lesson.id, request);
            if (!mounted.current) return;
            const wasPublished = lesson?.published ?? false;
            setLesson(saved);
            setDraft(draftFromLesson(saved));
            setNotice(saved.published === wasPublished ? "saved" : saved.published ? "published" : "unpublished");
            if (lesson === null) {
                knownId.current = saved.id;
                navigate(editorHref(base, { view: "lesson", lessonId: saved.id }), true);
            }
        } catch (failure) {
            if (mounted.current) failSave(failure, draft, lesson);
        } finally {
            if (mounted.current) setSaving(false);
        }
    }, [api, base, draft, failSave, lesson, library, navigate]);

    const remove = useCallback(async (): Promise<boolean> => {
        if (lesson === null) return false;
        try {
            await api.deleteLesson(lesson.id);
            return true;
        } catch (failure) {
            if (mounted.current) failSave(failure, draft, lesson);
            return false;
        }
    }, [api, draft, failSave, lesson]);

    const uploadPicture = useCallback(
        async (file: File): Promise<LearningImageTO> => {
            const blob = await downscaleImage(file);
            return api.uploadImage(blob, file.name);
        },
        [api]
    );

    const clearNotice = useCallback((): void => setNotice(null), []);

    return {
        status,
        library,
        lesson,
        draft,
        dirty: isDraftDirty(draft, lesson),
        saving,
        fieldErrors,
        errorField: firstKey(fieldErrors),
        publishReasons,
        banner,
        notice,
        clearNotice,
        edit,
        setCourse,
        save,
        remove,
        adoptLesson,
        uploadPicture,
        reload: load,
    };
}
