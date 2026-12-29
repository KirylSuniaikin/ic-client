import { StaffRoles } from "../auth/types";

/**
 * Who has a Learn section: people with their own account. The kitchen tablet (WORKSTATION) is shared by a whole shift
 * and the REVIEWER login is not a staff member, so neither has lessons or progress of its own.
 * What a person sees inside (team progress, the lesson editor) is decided by the server's `canViewTeam` / `canManage`.
 */
export function canOpenLearn(role: StaffRoles | null): boolean {
    return (
        role === StaffRoles.COOK ||
        role === StaffRoles.MANAGER ||
        role === StaffRoles.SUPER_MANAGER ||
        role === StaffRoles.OWNER
    );
}
