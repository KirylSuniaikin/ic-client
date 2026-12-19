import React, { useMemo, useState } from "react";
import { Container } from "@mui/material";
import { useAuth } from "../domains/auth/context/AuthProvider";
import { useAdminBranchInit } from "../domains/management/_shared/hooks/useBranchSelection";
import { ManagementBranchScopeProvider } from "../domains/management/_shared/context/ManagementBranchScope";
import PersonalTopbar from "../domains/management/personal/components/PersonalTopbar";
import ShiftsLauncherCard from "../domains/management/personal/components/ShiftsLauncherCard";
import MySalarySlipsCard from "../domains/management/personal/components/MySalarySlipsCard";
import MySalarySlipsSheet from "../domains/management/personal/components/MySalarySlipsSheet";
import MyProfileDrawer from "../domains/management/discipline/components/MyProfileDrawer";
import MyDisciplineBox from "../domains/management/discipline/components/MyDisciplineBox";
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
    // Both start open on purpose: the profile popup opens once per entry (one mount of this page,
    // never from an effect, so re-renders, frames and reconnects cannot reopen it), and the Shifts
    // view behind it means closing the popup leaves the cook on the Shift section.
    const [profileOpen, setProfileOpen] = useState<boolean>(true);
    const [shiftsOpen, setShiftsOpen] = useState<boolean>(true);

    const [writeOffsOpen, setWriteOffsOpen] = useState<boolean>(false);
    const [slipsOpen, setSlipsOpen] = useState<boolean>(false);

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
                    <Container maxWidth="sm" sx={{ mt: 2, pb: 3 }}>
                        <MyDisciplineBox onOpen={() => setProfileOpen(true)} drawerOpen={profileOpen} />
                        <ShiftsLauncherCard onOpen={() => setShiftsOpen(true)} />
                        <MySalarySlipsCard onOpen={() => setSlipsOpen(true)} />
                    </Container>
                    {shiftsOpen && ownScope && (
                        <ShiftHomePage open onClose={() => setShiftsOpen(false)} branch={selectedBranch} ownScope={ownScope} />
                    )}
                    <WriteOffsScreen open={writeOffsOpen} onClose={() => setWriteOffsOpen(false)} branch={selectedBranch} role={role} />
                    <MySalarySlipsSheet open={slipsOpen} onClose={() => setSlipsOpen(false)} />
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
