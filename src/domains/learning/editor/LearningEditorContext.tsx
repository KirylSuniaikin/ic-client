// What the lesson editor needs from the page that hosts it.
import * as React from "react";
import { createContext, useContext } from "react";
import type { LearningContentApi } from "../api";
import type { LearningAudience, LearningSeedResultTO } from "../types";

export interface EditorFrameProps {
    title: string;
    onBack?: () => void;
    actions?: React.ReactNode;
    children: React.ReactNode;
}

export interface LearningEditorConfig {
    api: LearningContentApi;
    audiences: readonly LearningAudience[];
    canEdit: boolean;
    /** The address the editor lives under, e.g. "/admin/learn/manage". */
    base: string;
    navigate: (href: string, replace?: boolean) => void;
    /** Back from the library. */
    onExit: () => void;
    /** Loads the starter lessons; given only to those the server lets do it. */
    onSeed?: () => Promise<LearningSeedResultTO>;
    Frame: React.ComponentType<EditorFrameProps>;
}

const LearningEditorContext = createContext<LearningEditorConfig | null>(null);

export function LearningEditorProvider({
    config,
    children,
}: {
    config: LearningEditorConfig;
    children: React.ReactNode;
}): React.JSX.Element {
    return <LearningEditorContext.Provider value={config}>{children}</LearningEditorContext.Provider>;
}

export function useLearningEditor(): LearningEditorConfig {
    const config = useContext(LearningEditorContext);
    if (config === null) throw new Error("useLearningEditor must be used inside a LearningEditorProvider");
    return config;
}
