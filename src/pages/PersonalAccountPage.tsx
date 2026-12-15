import React, { useMemo, useState } from "react";
import { Alert, Box, Container } from "@mui/material";
import { useAuth } from "../domains/auth/context/AuthProvider";
import { useAdminBranchInit } from "../domains/management/_shared/hooks/useBranchSelection";
import { ManagementBranchScopeProvider } from "../domains/management/_shared/context/ManagementBranchScope";
import { usePersonalShiftStage } from "../domains/management/personal/hooks/usePersonalShiftStage";
import PersonalTopbar from "../domains/management/personal/components/PersonalTopbar";
import ShiftsLauncherCard from "../domains/management/personal/components/ShiftsLauncherCard";
import MyProfileDrawer from "../domains/management/discipline/components/MyProfileDrawer";
import { ShiftHomePage } from "../domains/management/shift/components/ShiftHomePage";
import type { OwnShiftScope } from "../domains/management/shift/components/ShiftTablePopup";
import ShiftPopup from "../domains/management/shift/components/ShiftPopup";
import CashPopup from "../domains/management/shift/components/CashPopup";
import { LoadingIndicator } from "../shared/components/LoadingIndicator";
import { LtrBoundary } from "../shared/components/LtrBoundary";

// A COOK's personal account. Deliberately NOT the order desk: it must never import or call
// useAdminOrders, useAlertAudio, useWakeLock, useClosingAlarm, the printer service or useDough.
// Its only socket use is the one shift-state subscription inside usePersonalShiftStage.
function PersonalAccountPage(): JSX.Element {
    const { username, fullName, branchId, userId, role, logout } = useAuth();
    const { availableBranches, selectedBranch, branchError } = useAdminBranchInit(branchId, role);
    const { cashStage, eventStage, refresh } = usePersonalShiftStage(branchId);
    // Both start open on purpose: the profile popup opens once per entry (one mount of this page,
    // never from an effect, so re-renders, frames and reconnects cannot reopen it), and the Shifts
    // view behind it means closing the popup leaves the cook on the Shift section.
    const [profileOpen, setProfileOpen] = useState<boolean>(true);
    const [shiftsOpen, setShiftsOpen] = useState<boolean>(true);
    const [shiftPopupOpen, setShiftPopupOpen] = useState<boolean>(false);
    const [cashPopupOpen, setCashPopupOpen] = useState<boolean>(false);
    const [cashWarning, setCashWarning] = useState<string | null>(null);

    // Stable identity: the shift popups re-load whenever this changes.
    const ownScope = useMemo<OwnShiftScope | undefined>(
        () => (userId !== null && username ? { staffId: userId, username } : undefined),
        [userId, username],
    );

    if (branchError) return <div>Error: {branchError}</div>;
    if (!selectedBranch) return <LoadingIndicator minHeight="100dvh" />;

    // The stage is live from the topic; a submit made while the socket was down is caught here.
    const closeShiftPopup = (): void => { setShiftPopupOpen(false); refresh(); };
    const closeCashPopup = (): void => { setCashPopupOpen(false); refresh(); };

    return (
        <LtrBoundary>
            <ManagementBranchScopeProvider branches={availableBranches ?? []} homeBranch={selectedBranch}>
                <div translate="no">
                    {cashWarning && (
                        <Box sx={{ position: "fixed", top: 16, left: "50%", transform: "translateX(-50%)", zIndex: 2000, width: "90%", maxWidth: 480 }}>
                            <Alert severity="warning" variant="filled" onClose={() => setCashWarning(null)}
                                sx={{ backgroundColor: "#fff3f3", color: "#B00020", fontWeight: 500, fontSize: "1rem" }}>
                                Cash mismatch!
                            </Alert>
                        </Box>
                    )}
                    <PersonalTopbar
                        userName={fullName ?? username ?? ""}
                        cashStage={cashStage}
                        eventStage={eventStage}
                        onCashClick={() => setCashPopupOpen(true)}
                        onShiftStageClick={() => setShiftPopupOpen(true)}
                        onShiftsOpen={() => setShiftsOpen(true)}
                        onProfileOpen={() => setProfileOpen(true)}
                        logout={logout}
                    />
                    <Container maxWidth="sm" sx={{ mt: 2, pb: 3 }}>
                        <ShiftsLauncherCard onOpen={() => setShiftsOpen(true)} />
                    </Container>
                    {branchId && eventStage !== undefined && (
                        <ShiftPopup isOpen={shiftPopupOpen} onClose={closeShiftPopup} stage={eventStage} branchId={branchId} />
                    )}
                    {branchId && cashStage !== undefined && (
                        <CashPopup isOpen={cashPopupOpen} onClose={closeCashPopup} stage={cashStage} branchId={branchId} onCashWarning={setCashWarning} />
                    )}
                    {shiftsOpen && ownScope && (
                        <ShiftHomePage open onClose={() => setShiftsOpen(false)} branch={selectedBranch} ownScope={ownScope} />
                    )}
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
