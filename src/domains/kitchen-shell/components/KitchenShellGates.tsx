// Inside the bundled staff apps (Kitchen, Crew) the staff JWT is held in secure storage through shared/auth/authToken.ts;
// web and the legacy live-URL APK still use localStorage.
// Residual risk: the token lives in JS memory while the app runs. Workstation JWTs have no `exp`,
// so they still need server-side revocation.
import React, { useEffect } from "react";
import { clearAuthToken } from "../../../shared/auth/authToken";
import { useAuth } from "../../auth/context/AuthProvider";
import { getStaffShell, StaffShell } from "../../../shared/platform/staffShell";
import { KITCHEN_SHELL_COPY } from "../copy";
import { isCrewAllowedRole, isKitchenAllowedRole } from "../kitchenRole";
import { useVersionGate } from "../hooks/useVersionGate";
import { WorkstationOnlyScreen } from "./WorkstationOnlyScreen";
import { UpdateRequiredScreen } from "./UpdateRequiredScreen";
import { UpdateAvailablePrompt } from "./UpdateAvailablePrompt";

interface KitchenShellGatesProps {
    children: React.ReactNode;
}

function ActiveGates({ children, shell }: KitchenShellGatesProps & { shell: StaffShell }): React.JSX.Element {
    const { role, logout } = useAuth();
    const version = useVersionGate(true);
    const roleBlocked = role !== null && role !== undefined
        && !(shell === "crew" ? isCrewAllowedRole(role) : isKitchenAllowedRole(role));

    useEffect(() => {
        if (roleBlocked) {
            // Must hold even if the screen is never dismissed, so a reload cannot resume the session.
            clearAuthToken();
        }
    }, [roleBlocked]);

    if (version.status === "UPDATE_REQUIRED") {
        return <UpdateRequiredScreen latestVersion={version.latestVersion} whatsNew={version.whatsNew} storeUrl={version.storeUrl} />;
    }
    if (roleBlocked) {
        return (
            <WorkstationOnlyScreen
                onBackToSignIn={logout}
                copy={shell === "crew" ? KITCHEN_SHELL_COPY.personalOnly : KITCHEN_SHELL_COPY.workstationOnly}
            />
        );
    }
    return (
        <>
            {children}
            {version.status === "UPDATE_AVAILABLE" && (
                <UpdateAvailablePrompt latestVersion={version.latestVersion} whatsNew={version.whatsNew} storeUrl={version.storeUrl} />
            )}
        </>
    );
}

export function KitchenShellGates({ children }: KitchenShellGatesProps): React.JSX.Element {
    const shell = getStaffShell();
    if (shell === null) {
        return <>{children}</>;
    }
    return <ActiveGates shell={shell}>{children}</ActiveGates>;
}
