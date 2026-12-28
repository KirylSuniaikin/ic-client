import type { LessonSource } from "./types";

export const LEARN_BASE = "/admin/learn";
/** The lesson editor; its own routes are in editor/editorRoute.ts. */
export const LEARN_MANAGE_BASE = `${LEARN_BASE}/manage`;
/** Where Learn closes to: the staff home it opened over. */
export const LEARN_EXIT = "/admin";

export function isLearnPath(pathname: string): boolean {
    return pathname === LEARN_BASE || pathname.startsWith(`${LEARN_BASE}/`);
}

export function isLearnManagePath(pathname: string): boolean {
    return pathname === LEARN_MANAGE_BASE || pathname.startsWith(`${LEARN_MANAGE_BASE}/`);
}

export type TeamFilterQuery = { branchId?: string; role?: string };

export type LearnView =
    | { view: "forYou" }
    | { view: "done" }
    | { view: "lesson"; source: LessonSource; lessonId: string }
    | { view: "teamPeople"; filters: TeamFilterQuery }
    | { view: "teamLessons"; filters: TeamFilterQuery }
    | { view: "teamLesson"; source: LessonSource; lessonId: string; filters: TeamFilterQuery }
    | { view: "teamStaff"; staffId: number; filters: TeamFilterQuery };

export type ParsedLearnPath = { view: LearnView; invalid: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POSITIVE_INT = /^[1-9][0-9]*$/;
const FOR_YOU: ParsedLearnPath = { view: { view: "forYou" }, invalid: true };

function asSource(segment: string | undefined): LessonSource | null {
    return segment === "astra" || segment === "business" ? segment : null;
}

function asLessonId(segment: string | undefined): string | null {
    return segment !== undefined && UUID.test(segment) ? segment : null;
}

function filtersOf(search: string): TeamFilterQuery {
    const params = new URLSearchParams(search);
    const branchId = params.get("branchId");
    const role = params.get("role");
    const filters: TeamFilterQuery = {};
    if (branchId !== null && branchId !== "") filters.branchId = branchId;
    if (role !== null && role !== "") filters.role = role;
    return filters;
}

function ok(view: LearnView): ParsedLearnPath {
    return { view, invalid: false };
}

function parseTeam(rest: string[], filters: TeamFilterQuery): ParsedLearnPath {
    if (rest.length === 0) return ok({ view: "teamPeople", filters });
    if (rest[0] === "lessons") {
        if (rest.length === 1) return ok({ view: "teamLessons", filters });
        const source = asSource(rest[1]);
        const lessonId = asLessonId(rest[2]);
        if (rest.length === 3 && source !== null && lessonId !== null)
            return ok({ view: "teamLesson", source, lessonId, filters });
        return FOR_YOU;
    }
    if (rest[0] === "staff" && rest.length === 2 && rest[1] !== undefined && POSITIVE_INT.test(rest[1])) {
        return ok({ view: "teamStaff", staffId: Number(rest[1]), filters });
    }
    return FOR_YOU;
}

/** Parses the part of the URL under /admin/learn. Anything unknown is `{forYou, invalid: true}` so the page can redirect. */
export function parseLearnPath(pathname: string, search: string): ParsedLearnPath {
    if (pathname !== LEARN_BASE && !pathname.startsWith(`${LEARN_BASE}/`)) return FOR_YOU;
    const rest = pathname
        .slice(LEARN_BASE.length)
        .split("/")
        .filter((part) => part !== "");
    if (rest.length === 0) return ok({ view: "forYou" });
    if (rest[0] === "done" && rest.length === 1) return ok({ view: "done" });
    if (rest[0] === "lessons") {
        const source = asSource(rest[1]);
        const lessonId = asLessonId(rest[2]);
        return rest.length === 3 && source !== null && lessonId !== null
            ? ok({ view: "lesson", source, lessonId })
            : FOR_YOU;
    }
    if (rest[0] === "team") return parseTeam(rest.slice(1), filtersOf(search));
    return FOR_YOU;
}

function withQuery(path: string, filters: TeamFilterQuery): string {
    const params = new URLSearchParams();
    if (filters.branchId !== undefined && filters.branchId !== "") params.set("branchId", filters.branchId);
    if (filters.role !== undefined && filters.role !== "") params.set("role", filters.role);
    const text = params.toString();
    return text === "" ? path : `${path}?${text}`;
}

export function learnHref(view: LearnView): string {
    switch (view.view) {
        case "forYou":
            return LEARN_BASE;
        case "done":
            return `${LEARN_BASE}/done`;
        case "lesson":
            return `${LEARN_BASE}/lessons/${view.source}/${view.lessonId}`;
        case "teamPeople":
            return withQuery(`${LEARN_BASE}/team`, view.filters);
        case "teamLessons":
            return withQuery(`${LEARN_BASE}/team/lessons`, view.filters);
        case "teamLesson":
            return withQuery(`${LEARN_BASE}/team/lessons/${view.source}/${view.lessonId}`, view.filters);
        case "teamStaff":
            return withQuery(`${LEARN_BASE}/team/staff/${view.staffId}`, view.filters);
    }
}
