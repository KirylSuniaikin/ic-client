import type { KeetaRequiredGroupEffectTO } from "../keeta/types";
import type { WarningTO } from "../menu-editor/types";

/** GET /api/modifier-availability/feature: whether modifier groups are switched on. */
export interface ModifierGroupsFeatureResponse { enabled: boolean }

export interface StaffExtraTO { groupId: number; name: string; available: boolean }
export interface StaffDrizzleTO { id: number; name: string; available: boolean }
export interface StaffAddonAvailabilityTO { extras: StaffExtraTO[]; drizzles: StaffDrizzleTO[] }
export interface StaffAddonAvailabilityRequest {
    extras: { groupId: number; available: boolean }[];
    drizzles: { id: number; available: boolean }[];
}
export interface StaffAddonAvailabilityResultTO extends StaffAddonAvailabilityTO {
    requiredGroups: KeetaRequiredGroupEffectTO[];
}
export interface StaffKeetaOptionTO { optionId: number; code: string; name: string; enabled: boolean }
export interface StaffKeetaOptionGroupTO { groupId: number; groupName: string; options: StaffKeetaOptionTO[] }

// Per-group option switches (/api/modifier-availability/options), per branch.
export interface StaffOptionTO { optionId: number; name: string; available: boolean }
export interface StaffOptionGroupTO { groupId: number; groupName: string; options: StaffOptionTO[] }
export interface StaffOptionAvailabilityRequest {
    branchId: string;
    allBranches: boolean;
    options: { optionId: number; available: boolean }[];
}
export interface StaffOptionAvailabilityResultTO {
    groups: StaffOptionGroupTO[];
    warnings: WarningTO[];
    requiredGroups: KeetaRequiredGroupEffectTO[];
}

export interface ModifierRow { key: string; id: number; name: string; enabled: boolean; originalEnabled: boolean }
export interface ModifierNotice { id: string; severity: "warning" | "error"; text: string }
export interface ModifierSaveResult { ok: boolean; notices: ModifierNotice[] }
