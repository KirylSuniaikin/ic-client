// The library of the lesson editor: load, course create/update/delete, reorder draft + save.
import { useCallback, useEffect, useRef, useState } from "react";
import type { LearningContentApi } from "../../api";
import { logger } from "../../../../shared/utils/logger";
import { LearningApiError } from "../../types";
import type { ContentLibraryTO, CourseEditTO, LearningSeedResultTO, UpsertCourseRequest } from "../../types";
import { isOrderDirty, moveCourse, moveLessonInCourse, orderDraftOf, toReorderRequest } from "../utils/contentOrder";
import type { OrderDraft } from "../utils/contentOrder";

export type SeedFailure = "mediaMissing" | "storageOff" | "generic";

export function seedFailureOf(error: unknown): SeedFailure {
    if (error instanceof LearningApiError && error.code === "seed_media_missing") return "mediaMissing";
    if (error instanceof LearningApiError && error.code === "image_storage_unavailable") return "storageOff";
    return "generic";
}

export type LibraryErrorKind = "unavailable" | "generic";

export function libraryErrorKind(error: unknown): LibraryErrorKind {
    const unavailable =
        error instanceof LearningApiError &&
        (error.code === "feature_not_enabled" || error.code === "learning_not_available" || error.status === 403);
    return unavailable ? "unavailable" : "generic";
}

/** The course list changed under the editor: the reorder request no longer matches the server's ids. */
function isStaleOrder(error: unknown): boolean {
    return (
        error instanceof LearningApiError &&
        error.status === 400 &&
        error.code === "invalid_request" &&
        (error.field === "courseIds" || error.field === "lessonIds")
    );
}

export type ReorderOutcome = "saved" | "stale" | "failed" | "readOnly" | "unavailable";

export interface ContentLibraryState {
    library: ContentLibraryTO | null;
    loading: boolean;
    error: unknown;
    reload: () => Promise<void>;
    saveCourse: (courseId: string | null, request: UpsertCourseRequest) => Promise<CourseEditTO>;
    removeCourse: (courseId: string) => Promise<void>;
    order: OrderDraft | null;
    orderDirty: boolean;
    orderSaving: boolean;
    startReorder: () => void;
    cancelReorder: () => void;
    moveCourseBy: (index: number, delta: -1 | 1) => void;
    moveLessonBy: (courseId: string, index: number, delta: -1 | 1) => void;
    saveOrder: () => Promise<ReorderOutcome>;
    seedResult: LearningSeedResultTO | null;
    seeding: boolean;
    seedFailure: SeedFailure | null;
    runSeed: (seed: () => Promise<LearningSeedResultTO>) => Promise<void>;
}

export function useContentLibrary(api: LearningContentApi): ContentLibraryState {
    const [library, setLibrary] = useState<ContentLibraryTO | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<unknown>(null);
    const [order, setOrder] = useState<OrderDraft | null>(null);
    const [orderSaving, setOrderSaving] = useState(false);
    const [seedResult, setSeedResult] = useState<LearningSeedResultTO | null>(null);
    const [seeding, setSeeding] = useState(false);
    const [seedFailure, setSeedFailure] = useState<SeedFailure | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const load = useCallback(async (): Promise<ContentLibraryTO | null> => {
        try {
            const fresh = await api.fetchLibrary();
            if (!mounted.current) return null;
            setLibrary(fresh);
            setError(null);
            return fresh;
        } catch (failure) {
            if (mounted.current) setError(failure);
            return null;
        }
    }, [api]);

    const reload = useCallback(async (): Promise<void> => {
        setLoading(true);
        await load();
        if (mounted.current) setLoading(false);
    }, [load]);

    useEffect(() => {
        void reload();
    }, [reload]);

    const saveCourse = useCallback(
        async (courseId: string | null, request: UpsertCourseRequest): Promise<CourseEditTO> => {
            const saved =
                courseId === null
                    ? await api.createCourse({ ...request, position: nextCoursePosition(library) })
                    : await api.updateCourse(courseId, request);
            await load();
            return saved;
        },
        [api, library, load]
    );

    const removeCourse = useCallback(
        async (courseId: string): Promise<void> => {
            await api.deleteCourse(courseId);
            await load();
        },
        [api, load]
    );

    const startReorder = useCallback((): void => {
        if (library !== null) setOrder(orderDraftOf(library));
    }, [library]);

    const cancelReorder = useCallback((): void => setOrder(null), []);

    const moveCourseBy = useCallback((index: number, delta: -1 | 1): void => {
        setOrder((draft) => (draft === null ? draft : moveCourse(draft, index, delta)));
    }, []);

    const moveLessonBy = useCallback((courseId: string, index: number, delta: -1 | 1): void => {
        setOrder((draft) => (draft === null ? draft : moveLessonInCourse(draft, courseId, index, delta)));
    }, []);

    const saveOrder = useCallback(async (): Promise<ReorderOutcome> => {
        if (order === null) return "failed";
        setOrderSaving(true);
        try {
            const fresh = await api.reorder(toReorderRequest(order));
            if (!mounted.current) return "saved";
            setLibrary(fresh);
            setOrder(null);
            return "saved";
        } catch (failure) {
            if (!isStaleOrder(failure)) {
                logger.warn(
                    "[LEARNING_EDITOR] reorder_failed",
                    failure instanceof LearningApiError ? failure.status : "network"
                );
                if (failure instanceof LearningApiError && failure.status === 423) return "readOnly";
                return libraryErrorKind(failure) === "unavailable" ? "unavailable" : "failed";
            }
            const fresh = await load();
            if (fresh !== null && mounted.current) setOrder(orderDraftOf(fresh));
            return "stale";
        } finally {
            if (mounted.current) setOrderSaving(false);
        }
    }, [api, load, order]);

    const runSeed = useCallback(
        async (seed: () => Promise<LearningSeedResultTO>): Promise<void> => {
            setSeeding(true);
            setSeedFailure(null);
            try {
                const result = await seed();
                if (!mounted.current) return;
                setSeedResult(result);
                await load();
            } catch (failure) {
                if (mounted.current) setSeedFailure(seedFailureOf(failure));
            } finally {
                if (mounted.current) setSeeding(false);
            }
        },
        [load]
    );

    return {
        library,
        loading,
        error,
        reload,
        saveCourse,
        removeCourse,
        order,
        orderDirty: order !== null && library !== null && isOrderDirty(order, library),
        orderSaving,
        startReorder,
        cancelReorder,
        moveCourseBy,
        moveLessonBy,
        saveOrder,
        seedResult,
        seeding,
        seedFailure,
        runSeed,
    };
}

function nextCoursePosition(library: ContentLibraryTO | null): number {
    if (library === null || library.courses.length === 0) return 0;
    return Math.max(...library.courses.map((course) => course.position)) + 1;
}
