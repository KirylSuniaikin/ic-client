import * as React from "react";
import { useMemo } from "react";
import { Box } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { businessLearningContentApi, seedLearning } from "../api";
import { LearningEditorApp } from "../editor/components/LearningEditorApp";
import type { EditorFrameProps, LearningEditorConfig } from "../editor/LearningEditorContext";
import { LEARN_BASE, LEARN_MANAGE_BASE } from "../learnRoute";
import type { LearningAudience } from "../types";
import { StaffRoles } from "../../auth/types";
import { useAuth } from "../../auth/context/AuthProvider";
import { ManagementTopBar } from "../../management/_shared/components/ManagementTopBar";
import { ADMIN_PAGE_BG } from "../../management/_shared/components/adminStyles";

// The audiences a person here can have: the server maps COOK to KITCHEN, MANAGER and SUPER_MANAGER to MANAGER and OWNER
// to OWNER. WAITER and CASHIER reach nobody and INSTALLER is refused, so the editor does not offer them.
export const STAFF_AUDIENCES: readonly LearningAudience[] = ["KITCHEN", "MANAGER", "OWNER"];

function EditorFrame({ title, onBack, actions, children }: EditorFrameProps): React.JSX.Element {
    return (
        <Box data-testid="lessons-editor-page" sx={{ minHeight: "100%", backgroundColor: ADMIN_PAGE_BG }}>
            <ManagementTopBar title={title} onBack={onBack} actions={actions} />
            <Box sx={{ maxWidth: 960, p: 2, mx: "auto" }}>{children}</Box>
        </Box>
    );
}

/** /admin/learn/manage: the restaurant's lessons and courses, for those the server lets manage them. */
export default function LessonsEditorPage(): React.JSX.Element {
    const navigate = useNavigate();
    const { role } = useAuth();
    // The server lets only the owner load the starter lessons.
    const canSeed = role === StaffRoles.OWNER;
    const config = useMemo<LearningEditorConfig>(
        () => ({
            api: businessLearningContentApi,
            audiences: STAFF_AUDIENCES,
            canEdit: true,
            base: LEARN_MANAGE_BASE,
            navigate: (href, replace = false) => navigate(href, { replace }),
            onExit: () => navigate(LEARN_BASE, { replace: true }),
            Frame: EditorFrame,
            ...(canSeed ? { onSeed: seedLearning } : {}),
        }),
        [navigate, canSeed]
    );
    return <LearningEditorApp config={config} />;
}
