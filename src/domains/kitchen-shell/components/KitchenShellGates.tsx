// Secure-storage gap (task F6): jwt_token lives in localStorage (AuthProvider, AuthPage, client.ts)
// and no secure-storage/preferences plugin is installed, so a rooted or ADB-accessible tablet
// exposes the token. Partly mitigated by workstation JWTs having no `exp`, which means they need
// server-side revocation. The owner could later approve a Capacitor secure-storage plugin (e.g.
// `capacitor-secure-storage-plugin`). No dependency is added here.
import React, { useEffect } from "react";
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
            localStorage.removeItem("jwt_token");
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
