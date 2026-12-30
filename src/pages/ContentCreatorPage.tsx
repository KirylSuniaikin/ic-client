import React from "react";
import { Box } from "@mui/material";
import { useAuth } from "../domains/auth/context/AuthProvider";
import PersonalTopbar from "../domains/management/personal/components/PersonalTopbar";
import TaskBoardScreen from "../domains/management/tasks/components/TaskBoardScreen";
import { useOwnBoardDeepLink } from "../domains/management/tasks/hooks/useOwnBoardDeepLink";
import { LtrBoundary } from "../shared/components/LtrBoundary";

// A CONTENT_CREATOR's whole account: their own task board. The backend answers this role 403 on
// everything but /api/tasks/**, so this page must never read a branch, orders, shifts or salary
// slips, and never open the socket, the printer, the wake lock or the closing alarm.
function ContentCreatorPage(): JSX.Element {
    const { username, fullName, role, logout } = useAuth();
    const { autoOpenCardId, clearLink } = useOwnBoardDeepLink();

    return (
        <LtrBoundary>
            <Box translate="no" sx={{ minHeight: "100dvh", backgroundColor: "#fbfaf6" }}>
                <PersonalTopbar userName={fullName ?? username ?? ""} roleLabel="content creator" logout={logout} />
                <TaskBoardScreen role={role} autoOpenCardId={autoOpenCardId} onAutoOpenHandled={clearLink} />
            </Box>
        </LtrBoundary>
    );
}

export default ContentCreatorPage;
