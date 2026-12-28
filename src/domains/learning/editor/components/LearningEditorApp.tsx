import * as React from "react";
import { useEffect, useMemo, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { editorHref, parseEditorPath } from "../editorRoute";
import { useContentLibrary } from "../hooks/useContentLibrary";
import { LearningEditorProvider, useLearningEditor } from "../LearningEditorContext";
import type { LearningEditorConfig } from "../LearningEditorContext";
import { LessonEditorView } from "./LessonEditorView";
import { LessonLibraryView } from "./LessonLibraryView";
import { LessonPreviewView } from "./LessonPreviewView";

function LibraryScreen(): React.JSX.Element {
    const { t } = useTranslation("learning");
    const { api, Frame, onExit } = useLearningEditor();
    const state = useContentLibrary(api);
    return (
        <Frame title={t("editor.library.title")} onBack={onExit}>
            <LessonLibraryView state={state} />
        </Frame>
    );
}

function EditorRoutes(): React.JSX.Element | null {
    const { base, canEdit, navigate } = useLearningEditor();
    const { pathname, search } = useLocation();
    const { view, invalid } = useMemo(() => parseEditorPath(pathname, search, base), [pathname, search, base]);
    // A person who may only read is sent to the preview; a malformed address to the library.
    const redirect = invalid
        ? editorHref(base, { view: "library" })
        : !canEdit && view.view === "newLesson"
          ? editorHref(base, { view: "library" })
          : !canEdit && view.view === "lesson"
            ? editorHref(base, { view: "preview", lessonId: view.lessonId })
            : null;

    useEffect(() => {
        if (redirect !== null) navigate(redirect, true);
    }, [redirect, navigate]);

    // The form that created a lesson keeps its mounted instance when the URL turns from /new into /{id}
    // (its state, snackbar and loaded data stay); any other lesson id starts a fresh form.
    const formKey = useRef<{ lessonId: string | null; key: string } | null>(null);
    if (view.view === "newLesson") formKey.current = { lessonId: null, key: "new" };
    else if (view.view === "lesson") {
        const current = formKey.current;
        if (current === null || (current.lessonId !== view.lessonId && current.lessonId !== null))
            formKey.current = { lessonId: view.lessonId, key: view.lessonId };
        else if (current.lessonId === null) formKey.current = { lessonId: view.lessonId, key: current.key };
    } else formKey.current = null;

    if (redirect !== null) return null;
    switch (view.view) {
        case "library":
            return <LibraryScreen />;
        case "newLesson":
            return <LessonEditorView key="new" lessonId={null} presetCourseId={view.courseId} />;
        case "lesson":
            return (
                <LessonEditorView
                    key={formKey.current?.key ?? view.lessonId}
                    lessonId={view.lessonId}
                    presetCourseId={null}
                />
            );
        case "preview":
            return <LessonPreviewView key={view.lessonId} lessonId={view.lessonId} />;
    }
}

/** The lesson editor, the same in the back office and the Astra console; the host passes what differs. */
export function LearningEditorApp({ config }: { config: LearningEditorConfig }): React.JSX.Element {
    return (
        <LearningEditorProvider config={config}>
            <EditorRoutes />
        </LearningEditorProvider>
    );
}
