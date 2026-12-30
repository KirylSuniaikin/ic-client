export type AuthRequest = {
    username: string;
    password: string;
}

export type AuthResponse = {
    token: string
    /** Personal accounts only; the website ignores it and only IC Crew stores it. */
    refreshToken?: string
    /** ISO instant, sent with refreshToken. */
    accessTokenExpiresAt?: string
}

export interface MyTokenPayload {
    sub: string;
    branchId: string;
    // Absent on a workstation token, which never expires.
    exp?: number;
    userId: number;
    role: StaffRoles
}

export interface AuthContextType {
    branchId: string | null;
    username: string | null;
    /** Human name from GET /api/staff/me. Null until it answers, and for staff who have none. */
    fullName: string | null;
    userId: number | null;
    role: StaffRoles | null;
    logout: () => void;
    /** refreshToken: from the login response; kept only by IC Crew. */
    login: (token: string, refreshToken?: string) => void;
    isAuthLoading: boolean;
}

export enum StaffRoles {
    COOK = "COOK",
    MANAGER = "MANAGER",
    SUPER_MANAGER = "SUPER_MANAGER",
    OWNER = "OWNER",
    REVIEWER = "REVIEWER",
    WORKSTATION = "WORKSTATION",
    // Reaches only its own task board; the backend refuses this role everything else.
    CONTENT_CREATOR = "CONTENT_CREATOR"
}

export function hasCityAccess(role: StaffRoles | null): boolean {
    return role === StaffRoles.SUPER_MANAGER || role === StaffRoles.OWNER;
}

export function isManagerRole(role: StaffRoles | null): boolean {
    return role === StaffRoles.SUPER_MANAGER || role === StaffRoles.OWNER || role === StaffRoles.MANAGER;
}
