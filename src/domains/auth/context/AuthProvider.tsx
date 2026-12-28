import { logger } from "../../../shared/utils/logger";
import {createContext, useContext, useEffect, useState} from "react";
import {jwtDecode} from "jwt-decode";
import {AuthContextType, MyTokenPayload, StaffRoles} from "../types";
import {getCurrentStaff, logoutStaffSession} from "../../../shared/api/management";
import {clearAuthToken, getAuthToken, getRefreshToken, setAuthToken, setRefreshToken} from "../../../shared/auth/authToken";
import {clearStaffSession, refreshStaffAccessToken, StaffSessionEndedError} from "../../../shared/api/client";
import {getRegisteredDeviceToken, unregisterCrewPushDevice} from "../../../shared/platform/crewPush";
import {getStaffShell} from "../../../shared/platform/staffShell";

// Sign-out waits this long at most for the server to forget the device and the refresh token.
export const STAFF_LOGOUT_CLEANUP_TIMEOUT_MS: number = 4000;

function isExpired(decoded: MyTokenPayload): boolean {
    return typeof decoded.exp === "number" && decoded.exp * 1000 < Date.now();
}

// Only IC Crew holds a refresh token, so web and IC Workstation never take the asynchronous path.
function canRenewAtStart(token: string): boolean {
    if (getRefreshToken() === null) return false;
    try {
        return isExpired(jwtDecode<MyTokenPayload>(token));
    } catch {
        return false;
    }
}

/**
 * IC Crew: an access token that expired while the app was closed is renewed instead of signing the
 * person out. Null means the server ended the session. A network failure keeps the expired token:
 * the first API call refreshes again.
 */
async function renewAtStart(token: string): Promise<string | null> {
    try {
        return await refreshStaffAccessToken();
    } catch (error) {
        if (error instanceof StaffSessionEndedError) return null;
        logger.warn("Could not refresh the expired staff session at start-up", error);
        return token;
    }
}

// The staff logout call revokes the refresh token and removes the device token in one go, and
// needs no access token. A session from IC Crew 1.0.0 has no refresh token: there the device token
// is deleted with the access token instead.
async function endServerSession(refreshToken: string | null): Promise<void> {
    if (refreshToken === null) {
        await unregisterCrewPushDevice({ removeOnServer: true });
        return;
    }
    try {
        await logoutStaffSession(refreshToken, getRegisteredDeviceToken());
    } catch (error) {
        logger.warn("Failed to end the staff session on the server", error);
    }
    await unregisterCrewPushDevice({ removeOnServer: false });
}

function withTimeout(work: Promise<void>, ms: number): Promise<void> {
    return new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, ms);
        void work.finally(() => {
            clearTimeout(timer);
            resolve();
        });
    });
}


const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function AuthProvider ({ children }:{children:React.ReactNode}) {
    const [branchId, setBranchId] = useState<string>(null);
    const [userId, setUserId] = useState<number>(null);
    const [username, setUsername] = useState<string>(null);
    const [fullName, setFullName] = useState<string>(null);
    const [role, setRole] = useState<StaffRoles>(null);
    const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);

    useEffect(() => {
        const signOutLocally = (): void => {
            clearStaffSession();
            setBranchId(null);
            setRole(null);
            setUsername(null);
            setFullName(null);
            setUserId(null);
        };

        // allowExpired: a refresh token is held, and the first API call will renew this token.
        const adopt = (token: string, allowExpired: boolean): void => {
            try {
                const decoded = jwtDecode<MyTokenPayload>(token);

                if (!allowExpired && isExpired(decoded)) {
                    logger.error("Token expired");
                    throw new Error("Token expired");
                }

                setBranchId(decoded.branchId);
                setUsername(decoded.sub);
                setRole(decoded.role);
                setUserId(decoded.userId)

                // The claims above are only starting values. They are frozen at the moment this
                // token was issued, and a staff member can now be moved between branches from
                // the Account Manager -- so without this they would keep working against their
                // old branch until the token expired. The token carries no full name at all,
                // which is the other half of what this call is for.
                //
                // Deliberately NOT awaited before clearing isAuthLoading: the app must not hang
                // on a slow or dead network, and the claims are correct in the overwhelming
                // majority of loads. A failure leaves them in place rather than signing anyone
                // out -- callers fall back to the username.
                void refreshIdentityFromServer();
            } catch (error) {
                signOutLocally();
            }
            finally {
                setIsAuthLoading(false);
            }
        };

        const token = getAuthToken();
        if (!token) {
            setIsAuthLoading(false);
            return;
        }
        if (!canRenewAtStart(token)) {
            adopt(token, false);
            return;
        }
        let cancelled = false;
        void renewAtStart(token).then((renewed) => {
            if (cancelled) return;
            if (renewed === null) {
                signOutLocally();
                setIsAuthLoading(false);
                return;
            }
            adopt(renewed, true);
        });
        return () => {
            cancelled = true;
        };
    }, []);

    async function refreshIdentityFromServer(): Promise<void> {
        try {
            const me = await getCurrentStaff();
            if (me.branchId) setBranchId(me.branchId);
            setFullName(me.fullName);
        } catch (error) {
            logger.error("Failed to confirm the current identity, keeping the token's claims:", error);
        }
    }

    const clearIdentity = (): void => {
        setBranchId(null);
        setUsername(null);
        setFullName(null);
        setUserId(null);
        setRole(null);
    };

    const logout = () => {
        if (getStaffShell() !== "crew") {
            clearAuthToken();
            clearIdentity();
            window.location.href = '/auth';
            return;
        }
        // IC Crew: the server forgets this phone and the refresh token first, while the access
        // token still works. Bounded, so a dead network cannot keep anyone signed in.
        const refreshToken = getRefreshToken();
        clearIdentity();
        void withTimeout(endServerSession(refreshToken), STAFF_LOGOUT_CLEANUP_TIMEOUT_MS).then(() => {
            clearStaffSession();
            window.location.href = '/auth';
        });
    };

    /** refreshToken: IC Crew's login response carries one; it is ignored everywhere else. */
    const login = (token: string, refreshToken?: string) => {
        setAuthToken(token);
        if (refreshToken) setRefreshToken(refreshToken);

        const decoded = jwtDecode<MyTokenPayload>(token);

        setUsername(decoded.sub);
        setBranchId(decoded.branchId);
        setRole(decoded.role);
        setUserId(decoded.userId)

        // The token has no full name, so the freshly-signed-in user would otherwise stay
        // identified by their login until the next reload.
        void refreshIdentityFromServer();
    };

    return (
        <AuthContext.Provider value={{ branchId, username, fullName, userId, role, logout, login, isAuthLoading }}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);
