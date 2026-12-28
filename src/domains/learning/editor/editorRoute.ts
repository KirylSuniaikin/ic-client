// Routes of the lesson editor under its base ("/admin/learn/manage"); the pattern of learnRoute.ts.
export type EditorView =
    | { view: "library" }
    | { view: "newLesson"; courseId: string | null }
    | { view: "lesson"; lessonId: string }
    | { view: "preview"; lessonId: string };

export type ParsedEditorPath = { view: EditorView; invalid: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIBRARY: ParsedEditorPath = { view: { view: "library" }, invalid: true };

function ok(view: EditorView): ParsedEditorPath {
    return { view, invalid: false };
}

/** Parses the part of the URL under `base`. Anything unknown is `{library, invalid: true}` so the host can replace the URL. */
export function parseEditorPath(pathname: string, search: string, base: string): ParsedEditorPath {
    if (pathname !== base && !pathname.startsWith(`${base}/`)) return LIBRARY;
    const rest = pathname
        .slice(base.length)
        .split("/")
        .filter((part) => part !== "");
    if (rest.length === 0) return ok({ view: "library" });
    if (rest.length === 1 && rest[0] === "new") {
        const courseId = new URLSearchParams(search).get("courseId");
        if (courseId === null || courseId === "") return ok({ view: "newLesson", courseId: null });
        return UUID.test(courseId) ? ok({ view: "newLesson", courseId }) : LIBRARY;
    }
    const lessonId = rest[0];
    if (lessonId === undefined || !UUID.test(lessonId)) return LIBRARY;
    if (rest.length === 1) return ok({ view: "lesson", lessonId });
    if (rest.length === 2 && rest[1] === "preview") return ok({ view: "preview", lessonId });
    return LIBRARY;
}

export function editorHref(base: string, view: EditorView): string {
    switch (view.view) {
        case "library":
            return base;
        case "newLesson":
            return view.courseId === null ? `${base}/new` : `${base}/new?courseId=${view.courseId}`;
        case "lesson":
            return `${base}/${view.lessonId}`;
        case "preview":
            return `${base}/${view.lessonId}/preview`;
    }
}
