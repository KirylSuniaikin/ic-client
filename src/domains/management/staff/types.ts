import { StaffRoles } from '../../auth/types';

// API contract for POST /api/staff (Task 2a/2b, backend, other repo — see task-spec.md Task 2c).
export type HireStaffRequest = {
    username: string;
    password: string;
    fullName: string;
    role: StaffRoles;
    pricePerHour: number;
    // Optional, and nullable in the column. Captured here so a CPR does not have to be filled in
    // afterwards from the Account Manager -- where it stays editable in the payroll drawer.
    cprNumber: string | null;
    branchId: string;
    // OWNER-only at hire time (enforced server-side); a non-OWNER submitting a non-undefined
    // value gets 403. Omitted, not the response type: HiredStaffTO does not echo it either.
    basicSalary?: number;
};

// Response never echoes the password.
export type HiredStaffTO = {
    id: number;
    username: string;
    fullName: string;
    role: StaffRoles;
    pricePerHour: number;
    cprNumber: string | null;
    branchId: string;
};

// GET /api/staff list item — pricePerHour is redacted (null) server-side for non-OWNER callers.
// cprNumber/basicSalary/housingAllowance/transportAllowance ride the same all-or-nothing OWNER
// gate as pricePerHour (StaffService.toAdminTO) -- nothing below OWNER has a use for payroll data.
export type StaffAdminTO = {
    id: number;
    username: string;
    fullName: string | null;
    role: StaffRoles;
    branchId: string;
    pricePerHour: number | null;
    // Never redacted, unlike pricePerHour: the roster cannot render a deactivated row, hide it
    // behind the filter, or offer reactivation without it.
    enabled: boolean;
    cprNumber: string | null;
    basicSalary: number | null;
    housingAllowance: number | null;
    transportAllowance: number | null;
    // Whether this staff member has linked their Telegram account via the bot's /start deep link.
    telegramConnected: boolean;
};

// PATCH /api/staff/{id}/payroll. Full replacement of the payroll block, not a sparse patch -- the
// form always sends all four, and a null field means "not set" (mirrors HireStaffRequest's shape,
// but payroll is set after hiring, not at hire time).
export type UpdateStaffPayrollRequest = {
    cprNumber: string | null;
    basicSalary: number | null;
    housingAllowance: number | null;
    transportAllowance: number | null;
};

// PATCH /api/staff/{id}/details. Sparse patch, unlike UpdateStaffPayrollRequest's full-replacement
// shape -- each field is independently optional to change, since this is submitted from one
// consolidated drawer that may only be touching one of the three. pricePerHour is OWNER-gated
// server-side (see UpdateStaffPayrollRequest's comment for the same all-or-nothing redaction
// rationale) -- a non-owner cannot see the current value (StaffAdminTO.pricePerHour is already
// redacted for them), so this type still lets a non-owner submit fullName/role alone.
export type UpdateStaffDetailsRequest = {
    fullName?: string;
    role?: StaffRoles;
    pricePerHour?: number;
};

// Frontend-only presentation filter mirroring the backend's hiring hierarchy (task-spec.md Task
// 2c) — the backend is the actual enforcement boundary, this only narrows the role picker.
export const HIRING_HIERARCHY: Record<StaffRoles, StaffRoles[]> = {
    [StaffRoles.MANAGER]: [StaffRoles.COOK, StaffRoles.REVIEWER, StaffRoles.WORKSTATION],
    [StaffRoles.SUPER_MANAGER]: [
        StaffRoles.COOK,
        StaffRoles.REVIEWER,
        StaffRoles.MANAGER,
        StaffRoles.WORKSTATION,
    ],
    [StaffRoles.OWNER]: [
        StaffRoles.COOK,
        StaffRoles.REVIEWER,
        StaffRoles.MANAGER,
        StaffRoles.SUPER_MANAGER,
        StaffRoles.OWNER,
        StaffRoles.WORKSTATION,
        // The owner's alone: this account exists to take cards from the owner's task board.
        StaffRoles.CONTENT_CREATOR,
    ],
    [StaffRoles.COOK]: [],
    [StaffRoles.REVIEWER]: [],
    [StaffRoles.WORKSTATION]: [],
    [StaffRoles.CONTENT_CREATOR]: [],
};

// Feeds the role pickers, so it never offers WORKSTATION: a workstation is created through its own
// endpoint (username generated server-side), never through the hire or role-change forms.
export function getHireableRoles(role: StaffRoles | null): StaffRoles[] {
    if (role === null) return [];
    return (HIRING_HIERARCHY[role] ?? []).filter(r => r !== StaffRoles.WORKSTATION);
}

// POST /api/staff/workstations. branchId is honoured for SUPER_MANAGER and OWNER only; a
// MANAGER's own branch is used regardless. No password: the server generates the login code and
// rejects any password sent with this request.
export type CreateWorkstationRequest = {
    branchId?: string | null;
};

// A workstation has no person behind it, so name and rate are always null (task-spec §5.3).
// loginCode is the 6-digit code the tablet signs in with -- returned this once, never again.
export type CreatedWorkstationTO = Omit<HiredStaffTO, 'fullName' | 'pricePerHour'> & {
    fullName: null;
    pricePerHour: null;
    loginCode: string;
};

// PUT /api/staff/{id}/password on a WORKSTATION (sent with no body): the server generates a new
// 6-digit code and this is the only response that ever carries it.
export type WorkstationLoginCodeTO = {
    loginCode: string;
};

// PUT /api/staff/{id}/password. The plaintext is generated here and travels once, to be hashed;
// the endpoint answers 204, so nothing comes back.
export type ResetStaffPasswordRequest = {
    password: string;
};

// PATCH /api/staff/{id}/enabled. One request shape for both directions -- see the endpoint's
// comment for why deactivate and reactivate are not separate calls.
export type SetStaffEnabledRequest = {
    enabled: boolean;
};

// Presentation-only mirror of StaffService.resolveAdministrableTarget, exactly as
// HIRING_HIERARCHY mirrors the backend's hiring rules -- the backend stays the enforcement
// boundary and this only decides whether to render an action at all.
//
// The branch rule is deliberately absent: the roster this renders is already branch-scoped
// server-side, so every visible row is in scope by construction.
export function canAdministerStaff(
    callerRole: StaffRoles | null,
    callerId: number | null,
    target: StaffAdminTO,
): boolean {
    if (callerId !== null && target.id === callerId) return false;
    if (callerRole === null) return false;
    return (HIRING_HIERARCHY[callerRole] ?? []).includes(target.role);
}

// PATCH /api/staff/{id}/branch. Required, never null: every staff member belongs to a branch.
export type SetStaffBranchRequest = {
    branchId: string;
};

// GET /api/staff/me -- the caller's own identity, read from the database rather than decoded
// from their JWT, whose branchId claim is frozen at the moment they logged in.
export type CurrentStaffTO = {
    id: number;
    username: string;
    fullName: string | null;
    role: StaffRoles;
    branchId: string | null;
};
