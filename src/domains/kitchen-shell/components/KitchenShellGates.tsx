// Inside the Kitchen shell the staff JWT is held in secure storage through shared/auth/authToken.ts;
// web and the legacy live-URL APK still use localStorage.
// Residual risk: the token lives in JS memory while the app runs. Workstation JWTs have no `exp`,
// so they still need server-side revocation.
import React, { useEffect } from "react";
import { clearAuthToken } from "../../../shared/auth/authToken";
import { useAuth } from "../../auth/context/AuthProvider";
import { isKitchenShell } from "../../../shared/platform/kitchenShell";
import { isKitchenAllowedRole } from "../kitchenRole";
import { useVersionGate } from "../hooks/useVersionGate";
import { WorkstationOnlyScreen } from "./WorkstationOnlyScreen";
import { UpdateRequiredScreen } from "./UpdateRequiredScreen";

interface KitchenShellGatesProps {
    children: React.ReactNode;
}

function ActiveGates({ children }: KitchenShellGatesProps): React.JSX.Element {
    const { role, logout } = useAuth();
    const version = useVersionGate(true);
    const roleBlocked = role !== null && role !== undefined && !isKitchenAllowedRole(role);

    useEffect(() => {
        if (roleBlocked) {
            // Must hold even if the screen is never dismissed, so a reload cannot resume the session.
            clearAuthToken();
        }
    }, [roleBlocked]);

    if (version.status === "UPDATE_REQUIRED") {
        return <UpdateRequiredScreen minSupportedVersion={version.minSupportedVersion} storeUrl={version.storeUrl} />;
    }
    if (roleBlocked) {
        return <WorkstationOnlyScreen onBackToSignIn={logout} />;
    }
    return <>{children}</>;
}

export function KitchenShellGates({ children }: KitchenShellGatesProps): React.JSX.Element {
    if (!isKitchenShell()) {
        return <>{children}</>;
    }
    return <ActiveGates>{children}</ActiveGates>;
}
