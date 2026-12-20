import React, { useMemo, useState } from "react";
import { Container } from "@mui/material";
import { useAuth } from "../domains/auth/context/AuthProvider";
import { useAdminBranchInit } from "../domains/management/_shared/hooks/useBranchSelection";
import { ManagementBranchScopeProvider } from "../domains/management/_shared/context/ManagementBranchScope";
import PersonalTopbar from "../domains/management/personal/components/PersonalTopbar";
import PersonalHome from "../domains/management/personal/components/PersonalHome";
import MyProfileDrawer from "../domains/management/discipline/components/MyProfileDrawer";
import { ShiftHomePage } from "../domains/management/shift/components/ShiftHomePage";
import type { OwnShiftScope } from "../domains/management/shift/components/ShiftTablePopup";
import { WriteOffsScreen } from "../domains/management/writeoffs/components/WriteOffsScreen";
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
    const [shiftsOpen, setShiftsOpen] = useState<boolean>(false);
    const [writeOffsOpen, setWriteOffsOpen] = useState<boolean>(false);

    // Stable identity: the shift popups re-load whenever this changes.
    const ownScope = useMemo<OwnShiftScope | undefined>(
        () => (userId !== null && username ? { staffId: userId, username } : undefined),
        [userId, username],
    );

    if (branchError) return <div>Error: {branchError}</div>;
    if (!selectedBranch) return <LoadingIndicator minHeight="100dvh" />;

    return (
        <LtrBoundary>
            <ManagementBranchScopeProvider branches={availableBranches ?? []} homeBranch={selectedBranch}>
                <div translate="no">
                    <PersonalTopbar
                        userName={fullName ?? username ?? ""}
                        onShiftsOpen={() => setShiftsOpen(true)}
                        onProfileOpen={() => setProfileOpen(true)}
                        onWriteOffsOpen={() => setWriteOffsOpen(true)}
                        logout={logout}
                    />
                    <Container maxWidth="sm" sx={{ mt: 2, pb: 3, maxWidth: { md: 1200 } }}>
                        <PersonalHome
                            branch={selectedBranch} role={role} userId={userId} username={username}
                            fullName={fullName} showTeam={false} profileOpen={profileOpen}
                        />
                    </Container>
                    {shiftsOpen && ownScope && (
                        <ShiftHomePage open onClose={() => setShiftsOpen(false)} branch={selectedBranch} ownScope={ownScope} />
                    )}
                    <WriteOffsScreen open={writeOffsOpen} onClose={() => setWriteOffsOpen(false)} branch={selectedBranch} role={role} />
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
