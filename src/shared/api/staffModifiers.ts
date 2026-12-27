// Staff-facing modifier availability (/api/modifier-availability/**): the extras, drizzles and Keeta-only
// options that cooks and managers switch from Config. A separate module from menuAdmin.ts and keeta.ts, whose
// endpoints are owner only.
import { BASE_URL } from "./client";
import { JSON_HEADERS, requestJson, requestOutcome } from "./keeta";
import type { KeetaStatusChangeTO } from "../../domains/management/keeta/types";
import type {
    ModifierGroupsFeatureResponse,
    StaffAddonAvailabilityRequest,
    StaffAddonAvailabilityResultTO,
    StaffAddonAvailabilityTO,
    StaffKeetaOptionGroupTO,
    StaffOptionAvailabilityRequest,
    StaffOptionAvailabilityResultTO,
    StaffOptionGroupTO,
} from "../../domains/management/config/modifierAvailabilityTypes";

const BASE = `${BASE_URL}/modifier-availability`;

export function fetchModifierGroupsFeature(): Promise<ModifierGroupsFeatureResponse> {
    return requestJson<ModifierGroupsFeatureResponse>(`${BASE}/feature`, { method: "GET" });
}

export function fetchStaffAddonAvailability(): Promise<StaffAddonAvailabilityTO> {
    return requestJson<StaffAddonAvailabilityTO>(`${BASE}/addons`, { method: "GET" });
}

/** One transaction for the whole batch; 404, 409 and 422 refusals are thrown with the server's message. */
export function saveStaffAddonAvailability(request: StaffAddonAvailabilityRequest): Promise<StaffAddonAvailabilityResultTO> {
    return requestJson<StaffAddonAvailabilityResultTO>(`${BASE}/addons`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
}

/** Live, enabled groups with their options as switched at one branch. */
export function fetchStaffOptionGroups(branchId: string): Promise<StaffOptionGroupTO[]> {
    return requestJson<StaffOptionGroupTO[]>(`${BASE}/options?branchId=${encodeURIComponent(branchId)}`, { method: "GET" });
}

/** One transaction; 400, 404, 409 and 422 refusals are thrown with the server's message. */
export function saveStaffOptionAvailability(request: StaffOptionAvailabilityRequest): Promise<StaffOptionAvailabilityResultTO> {
    return requestJson<StaffOptionAvailabilityResultTO>(`${BASE}/options`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
}

/** Validates and answers the warnings; writes nothing (`requiredGroups` is empty). */
export function previewStaffOptionAvailability(request: StaffOptionAvailabilityRequest): Promise<StaffOptionAvailabilityResultTO> {
    return requestJson<StaffOptionAvailabilityResultTO>(`${BASE}/options?dryRun=true`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify(request),
    });
}

export function fetchStaffKeetaOptions(): Promise<StaffKeetaOptionGroupTO[]> {
    return requestJson<StaffKeetaOptionGroupTO[]>(`${BASE}/keeta-options`, { method: "GET" });
}

/** The answer is the outcome: 409 (busy, not connected) and 502 (failed) return their body; 400, 403, 404 are thrown. */
export function setStaffKeetaOptionEnabled(optionId: number, enabled: boolean): Promise<KeetaStatusChangeTO> {
    return requestOutcome<KeetaStatusChangeTO>(`${BASE}/keeta-options/${optionId}`, {
        method: "PUT",
        headers: JSON_HEADERS,
        body: JSON.stringify({ enabled }),
    });
}
