import * as React from "react";
import { useCallback } from "react";
import { Dialog } from "@mui/material";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { LtrBoundary } from "../../../shared/components/LtrBoundary";
import { useAuth } from "../../auth/context/AuthProvider";
import { ADMIN_PAGE_BG } from "../../management/_shared/components/adminStyles";
import { canOpenLearn } from "../learnAccess";
import { LEARN_EXIT, isLearnManagePath, isLearnPath } from "../learnRoute";
import LearnPage from "./LearnPage";
import LessonsEditorPage from "./LessonsEditorPage";

/**
 * Learn, opened over the staff home while the address is under /admin/learn. Unlike the other management pages it is
 * address-driven: a lesson, a team view and the editor each have their own address, so Back and a reload keep the place.
 * Mounted once by AdminEntryPage, for every staff home.
 */
export function LearnScreen(): React.JSX.Element | null {
    const { role } = useAuth();
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const close = useCallback((): void => navigate(LEARN_EXIT, { replace: true }), [navigate]);

    if (!isLearnPath(pathname)) return null;
    if (!canOpenLearn(role)) return <Navigate to={LEARN_EXIT} replace />;

    return (
        <LtrBoundary>
            <Dialog
                open
                fullScreen
                onClose={close}
                slotProps={{ paper: { sx: { backgroundColor: ADMIN_PAGE_BG, backgroundImage: "none" } } }}
            >
                <div translate="no" data-testid="learn-screen" style={{ minHeight: "100%" }}>
                    {isLearnManagePath(pathname) ? <LessonsEditorPage /> : <LearnPage onExit={close} />}
                </div>
            </Dialog>
        </LtrBoundary>
    );
}
