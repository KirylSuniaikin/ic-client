import React, { useState } from "react";
import { useAuth } from "../domains/auth/context/AuthProvider";
import { useAdminBranchInit } from "../domains/management/_shared/hooks/useBranchSelection";
import { ManagementBranchScopeProvider } from "../domains/management/_shared/context/ManagementBranchScope";
import PersonalTopbar from "../domains/management/personal/components/PersonalTopbar";
import PersonalHome from "../domains/management/personal/components/PersonalHome";
import MyProfileDrawer from "../domains/management/discipline/components/MyProfileDrawer";
import { LoadingIndicator } from "../shared/components/LoadingIndicator";
import { LtrBoundary } from "../shared/components/LtrBoundary";

// A COOK's personal account. Deliberately NOT the order desk: it must never import or call
// useAdminOrders, useAlertAudio, useWakeLock, useClosingAlarm, the printer service or useDough.
// It opens no socket subscription at all; open/close and cash belong to the MANAGER.
function PersonalAccountPage(): JSX.Element {
    const { username, fullName, userId, branchId, role, logout } = useAuth();
    const { availableBranches, selectedBranch, branchError } = useAdminBranchInit(branchId, role);
    // Nothing auto-opens: the home itself is the landing surface.
    const [profileOpen, setProfileOpen] = useState<boolean>(false);

    if (branchError) return <div>Error: {branchError}</div>;
    if (!selectedBranch) return <LoadingIndicator minHeight="100dvh" />;

    return (
        <LtrBoundary>
            <ManagementBranchScopeProvider branches={availableBranches ?? []} homeBranch={selectedBranch}>
                <div translate="no">
                    <PersonalTopbar
                        userName={fullName ?? username ?? ""}
                        onProfileOpen={() => setProfileOpen(true)}
                        logout={logout}
                    />
                    <PersonalHome
                        branch={selectedBranch} role={role} userId={userId} username={username}
                        fullName={fullName} showTeam={false} profileOpen={profileOpen}
                    />
                    {/* Last, so it is the newest modal: focus trap and Escape go to the popup. */}
                    <MyProfileDrawer
                        open={profileOpen}
                        onClose={() => setProfileOpen(false)}
                        userName={fullName ?? username ?? ""}
                        role={role}
                    />
                </div>
            </ManagementBranchScopeProvider>
        </LtrBoundary>
    );
}

export default PersonalAccountPage;
