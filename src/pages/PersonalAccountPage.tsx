import React, { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../domains/auth/context/AuthProvider";
import { useAdminBranchInit } from "../domains/management/_shared/hooks/useBranchSelection";
import { ManagementBranchScopeProvider } from "../domains/management/_shared/context/ManagementBranchScope";
import PersonalTopbar from "../domains/management/personal/components/PersonalTopbar";
import PersonalHome from "../domains/management/personal/components/PersonalHome";
import MyProfileDrawer from "../domains/management/discipline/components/MyProfileDrawer";
import { LoadingIndicator } from "../shared/components/LoadingIndicator";
import { LtrBoundary } from "../shared/components/LtrBoundary";
import MySalarySlipsSheet from "../domains/management/personal/components/MySalarySlipsSheet";
import { useAdminDeepLink } from "../domains/management/_shared/hooks/useAdminDeepLink";

// A COOK's personal account. Deliberately NOT the order desk: it must never import or call
// useAdminOrders, useAlertAudio, useWakeLock, useClosingAlarm, the printer service or useDough.
// It opens no socket subscription at all; open/close and cash belong to the MANAGER.
function PersonalAccountPage(): JSX.Element {
    const { username, fullName, userId, branchId, role, logout } = useAuth();
    const { availableBranches, selectedBranch, branchError } = useAdminBranchInit(branchId, role);
    // The home is the landing surface; only a notification link opens something on top of it.
    const [profileOpen, setProfileOpen] = useState<boolean>(false);
    const [slipsOpen, setSlipsOpen] = useState<boolean>(false);
    // The slip month / violation a notification names; dropped when its sheet closes.
    const [slipsMonth, setSlipsMonth] = useState<string | undefined>(undefined);
    const [focusViolationId, setFocusViolationId] = useState<number | undefined>(undefined);
    const { link, pending, clear } = useAdminDeepLink();
    const [searchParams, setSearchParams] = useSearchParams();
    const hasTaskLink = searchParams.has("taskCardId") || searchParams.has("assigneeId");
    // A cook has no team, review or shift pages: those links, and the task board's, land on the home.
    useEffect(() => {
        if (!pending) return;
        if (link?.kind === "salary-slips") {
            setSlipsMonth(link.month);
            setSlipsOpen(true);
        }
        if (link?.kind === "discipline") {
            setFocusViolationId(link.violationId);
            setProfileOpen(true);
        }
        clear();
    }, [pending, link, clear]);
    useEffect(() => {
        if (!hasTaskLink) return;
        setSearchParams(prev => {
            const next = new URLSearchParams(prev);
            next.delete("taskCardId");
            next.delete("assigneeId");
            return next;
        }, { replace: true });
    }, [hasTaskLink, setSearchParams]);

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
                    <MySalarySlipsSheet
                        open={slipsOpen}
                        onClose={() => { setSlipsOpen(false); setSlipsMonth(undefined); }}
                        openMonth={slipsMonth}
                    />
                    {/* Last, so it is the newest modal: focus trap and Escape go to the popup. */}
                    <MyProfileDrawer
                        open={profileOpen}
                        onClose={() => { setProfileOpen(false); setFocusViolationId(undefined); }}
                        userName={fullName ?? username ?? ""}
                        role={role}
                        focusViolationId={focusViolationId}
                    />
                </div>
            </ManagementBranchScopeProvider>
        </LtrBoundary>
    );
}

export default PersonalAccountPage;
