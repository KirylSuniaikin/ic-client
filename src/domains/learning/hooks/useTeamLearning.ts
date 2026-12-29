import { useCallback, useEffect, useRef, useState } from "react";
import { fetchLessonTeamProgress, fetchStaffLearning, fetchTeamLearning } from "../api";
import { logger } from "../../../shared/utils/logger";
import { failureOf } from "./useLearningHome";
import type { LearningFailure } from "./useLearningHome";
import type { TeamFilterQuery } from "../learnRoute";
import type {
    BranchOptionTO,
    LessonSource,
    LessonTeamProgressTO,
    RoleOptionTO,
    StaffLearningTO,
    TeamMemberLearningTO,
} from "../types";

export const TEAM_PAGE_SIZE = 25;

export interface UseTeamPeopleResult {
    items: TeamMemberLearningTO[];
    total: number;
    branches: BranchOptionTO[];
    roles: RoleOptionTO[];
    loading: boolean;
    loadingMore: boolean;
    error: LearningFailure | null;
    hasMore: boolean;
    showMore: () => void;
    reload: () => void;
}

export function useTeamPeople(filters: TeamFilterQuery): UseTeamPeopleResult {
    const { branchId, role } = filters;
    const [items, setItems] = useState<TeamMemberLearningTO[]>([]);
    const [total, setTotal] = useState(0);
    const [branches, setBranches] = useState<BranchOptionTO[]>([]);
    const [roles, setRoles] = useState<RoleOptionTO[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState<LearningFailure | null>(null);
    const [attempt, setAttempt] = useState(0);
    const nextPage = useRef(1);
    const request = useRef(0);

    useEffect(() => {
        const mine = ++request.current;
        nextPage.current = 1;
        setLoading(true);
        setError(null);
        fetchTeamLearning({ branchId, role, page: 0, size: TEAM_PAGE_SIZE })
            .then((page) => {
                if (mine !== request.current) return;
                setItems(page.items);
                setTotal(page.total);
                setBranches(page.branches);
                setRoles(page.roles);
            })
            .catch((e: unknown) => {
                if (mine === request.current) setError(failureOf(e));
            })
            .finally(() => {
                if (mine === request.current) setLoading(false);
            });
    }, [branchId, role, attempt]);

    const showMore = useCallback((): void => {
        const mine = request.current;
        const page = nextPage.current;
        setLoadingMore(true);
        setError(null);
        fetchTeamLearning({ branchId, role, page, size: TEAM_PAGE_SIZE })
            .then((answer) => {
                if (mine !== request.current) return;
                nextPage.current = page + 1;
                setItems((prev) => [...prev, ...answer.items]);
                setTotal(answer.total);
            })
            .catch((e: unknown) => {
                if (mine === request.current) setError(failureOf(e));
            })
            .finally(() => {
                if (mine === request.current) setLoadingMore(false);
            });
    }, [branchId, role]);

    const reload = useCallback((): void => setAttempt((n) => n + 1), []);
    return {
        items,
        total,
        branches,
        roles,
        loading,
        loadingMore,
        error,
        hasMore: items.length < total,
        showMore,
        reload,
    };
}

export interface UseTeamFilterOptionsResult {
    branches: BranchOptionTO[];
    roles: RoleOptionTO[];
    error: LearningFailure | null;
}

/** The Lessons view has no people list, so one one-row call supplies the branch and role options. */
export function useTeamFilterOptions(filters: TeamFilterQuery): UseTeamFilterOptionsResult {
    const { branchId, role } = filters;
    const [options, setOptions] = useState<{ branches: BranchOptionTO[]; roles: RoleOptionTO[] }>({
        branches: [],
        roles: [],
    });
    const [error, setError] = useState<LearningFailure | null>(null);

    useEffect(() => {
        let alive = true;
        fetchTeamLearning({ branchId, role, size: 1 })
            .then((page) => {
                if (alive) setOptions({ branches: page.branches, roles: page.roles });
            })
            .catch((e: unknown) => {
                const failure = failureOf(e);
                logger.warn("learning filter options failed", { code: failure.code, status: failure.status });
                if (alive) setError(failure);
            });
        return () => {
            alive = false;
        };
    }, [branchId, role]);

    return { ...options, error };
}

export interface AsyncResult<T> {
    data: T | null;
    loading: boolean;
    error: LearningFailure | null;
    reload: () => void;
}

function useAsyncResult<T>(load: () => Promise<T>, deps: readonly unknown[]): AsyncResult<T> {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<LearningFailure | null>(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let alive = true;
        setLoading(true);
        setError(null);
        load()
            .then((answer) => {
                if (alive) setData(answer);
            })
            .catch((e: unknown) => {
                if (alive) setError(failureOf(e));
            })
            .finally(() => {
                if (alive) setLoading(false);
            });
        return () => {
            alive = false;
        };
        // `load` is a fresh closure each render; `deps` are the values it reads.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [...deps, attempt]);

    const reload = useCallback((): void => setAttempt((n) => n + 1), []);
    return { data, loading, error, reload };
}

export function useStaffLearning(staffId: number): AsyncResult<StaffLearningTO> {
    return useAsyncResult(() => fetchStaffLearning(staffId), [staffId]);
}

export function useLessonTeamProgress(
    source: LessonSource,
    lessonId: string,
    filters: TeamFilterQuery
): AsyncResult<LessonTeamProgressTO> {
    return useAsyncResult(
        () => fetchLessonTeamProgress(source, lessonId, filters),
        [source, lessonId, filters.branchId, filters.role]
    );
}
