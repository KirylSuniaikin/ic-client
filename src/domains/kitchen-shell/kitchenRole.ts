// Becomes StaffRoles.WORKSTATION once the `kitchen-workstations` branch merges; the value is
// verified against the backend StaffRoles on that branch. Not added to domains/auth/types.ts here
// because that branch edits the same enum hunk.
export const KITCHEN_ALLOWED_ROLE: string = "WORKSTATION";

/** IC Crew takes every personal account; only the shared kitchen tablet login is refused. */
export function isCrewAllowedRole(role: string | null): boolean {
    return role !== KITCHEN_ALLOWED_ROLE;
}

// A null role means nobody is logged in; ProtectedRoute deals with that, not this gate.
export function isKitchenAllowedRole(role: string | null): boolean {
    if (role === null || role === undefined) return true;
    return String(role) === KITCHEN_ALLOWED_ROLE;
}
