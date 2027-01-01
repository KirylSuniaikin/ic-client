// Modifier groups (/api/modifier-groups/**), open to MANAGER, SUPER_MANAGER and OWNER. Shapes live in the
// contract (MENU_EDITOR_CONTRACT.md, "Modifier groups, steps 1 and 2") and in menu-editor/modifierGroupTypes.
//
// A refusal arrives as `{ message, code? }` and is thrown as a MenuAdminApiError, through the same
// requestJson as the owner's editor (menuAdmin.ts), so both read errors the same way.
import { BASE_URL } from "./client";
import { jsonBody, requestJson } from "./menuAdmin";
import type { MenuPhotoTO } from "../../domains/management/menu-editor/types";
import type {
    DryRunTO,
    IdOrderRequest,
    ItemModifiersRequest,
    ItemModifiersTO,
    ModifierGroupRequest,
    ModifierGroupSummaryTO,
    ModifierGroupTO,
    ModifierOptionRequest,
    ModifierOptionTO,
    ModifierTargetsTO,
    TranslateRequest,
    TranslateResponse,
} from "../../domains/management/menu-editor/modifierGroupTypes";

const BASE = `${BASE_URL}/modifier-groups`;
const DRY_RUN = "?dryRun=true";

// ---- Groups ----

/** Sorted by priority, then id. */
export function fetchModifierGroups(includeArchived: boolean): Promise<ModifierGroupSummaryTO[]> {
    return requestJson<ModifierGroupSummaryTO[]>(`${BASE}/groups?includeArchived=${includeArchived}`, { method: "GET" });
}

/** Archived options are included, last. */
export function fetchModifierGroup(id: number): Promise<ModifierGroupTO> {
    return requestJson<ModifierGroupTO>(`${BASE}/groups/${id}`, { method: "GET" });
}

/** Answers 201. Only `kind: "CHOICE"` is accepted. */
export function createModifierGroup(request: ModifierGroupRequest): Promise<ModifierGroupTO> {
    return requestJson<ModifierGroupTO>(`${BASE}/groups`, jsonBody("POST", request));
}

export function updateModifierGroup(id: number, request: ModifierGroupRequest): Promise<ModifierGroupTO> {
    return requestJson<ModifierGroupTO>(`${BASE}/groups/${id}`, jsonBody("PUT", request));
}

/** Validates and answers the warnings; writes nothing. */
export function previewModifierGroupUpdate(id: number, request: ModifierGroupRequest): Promise<DryRunTO> {
    return requestJson<DryRunTO>(`${BASE}/groups/${id}${DRY_RUN}`, jsonBody("PUT", request));
}

export function archiveModifierGroup(id: number): Promise<ModifierGroupTO> {
    return requestJson<ModifierGroupTO>(`${BASE}/groups/${id}/archive`, { method: "POST" });
}

export function previewModifierGroupArchive(id: number): Promise<DryRunTO> {
    return requestJson<DryRunTO>(`${BASE}/groups/${id}/archive${DRY_RUN}`, { method: "POST" });
}

/** A restore re-checks the name (409 NAME_TAKEN). */
export function restoreModifierGroup(id: number): Promise<ModifierGroupTO> {
    return requestJson<ModifierGroupTO>(`${BASE}/groups/${id}/restore`, { method: "POST" });
}

/** `ids` must be every live group, else 409 STALE_LIST. */
export function reorderModifierGroups(ids: number[]): Promise<ModifierGroupSummaryTO[]> {
    const request: IdOrderRequest = { ids };
    return requestJson<ModifierGroupSummaryTO[]>(`${BASE}/groups/order`, jsonBody("PUT", request));
}

// ---- Options ----

/** Answers 201; the option goes last and starts on at every branch. */
export function createModifierOption(groupId: number, request: ModifierOptionRequest): Promise<ModifierOptionTO> {
    return requestJson<ModifierOptionTO>(`${BASE}/groups/${groupId}/options`, jsonBody("POST", request));
}

export function updateModifierOption(id: number, request: ModifierOptionRequest): Promise<ModifierOptionTO> {
    return requestJson<ModifierOptionTO>(`${BASE}/options/${id}`, jsonBody("PUT", request));
}

export function previewModifierOptionUpdate(id: number, request: ModifierOptionRequest): Promise<DryRunTO> {
    return requestJson<DryRunTO>(`${BASE}/options/${id}${DRY_RUN}`, jsonBody("PUT", request));
}

export function archiveModifierOption(id: number): Promise<ModifierOptionTO> {
    return requestJson<ModifierOptionTO>(`${BASE}/options/${id}/archive`, { method: "POST" });
}

export function previewModifierOptionArchive(id: number): Promise<DryRunTO> {
    return requestJson<DryRunTO>(`${BASE}/options/${id}/archive${DRY_RUN}`, { method: "POST" });
}

export function restoreModifierOption(id: number): Promise<ModifierOptionTO> {
    return requestJson<ModifierOptionTO>(`${BASE}/options/${id}/restore`, { method: "POST" });
}

/** `ids` must be exactly the group's live options, else 409 STALE_LIST. */
export function reorderModifierOptions(groupId: number, ids: number[]): Promise<ModifierOptionTO[]> {
    const request: IdOrderRequest = { ids };
    return requestJson<ModifierOptionTO[]>(`${BASE}/groups/${groupId}/options/order`, jsonBody("PUT", request));
}

// ---- Per item ----

/** `branchId` adds each option's `available` at that branch; without it that field is null. */
export function fetchItemModifiers(itemGroupId: number, branchId?: string): Promise<ItemModifiersTO> {
    const query = branchId === undefined ? "" : `?branchId=${encodeURIComponent(branchId)}`;
    return requestJson<ItemModifiersTO>(`${BASE}/items/${itemGroupId}${query}`, { method: "GET" });
}

/** A full replace of the item's overrides and item-only groups. */
export function updateItemModifiers(itemGroupId: number, request: ItemModifiersRequest): Promise<ItemModifiersTO> {
    return requestJson<ItemModifiersTO>(`${BASE}/items/${itemGroupId}`, jsonBody("PUT", request));
}

export function previewItemModifiersUpdate(itemGroupId: number, request: ItemModifiersRequest): Promise<DryRunTO> {
    return requestJson<DryRunTO>(`${BASE}/items/${itemGroupId}${DRY_RUN}`, jsonBody("PUT", request));
}

// ---- Targets, photos, translation ----

export function fetchModifierTargets(): Promise<ModifierTargetsTO> {
    return requestJson<ModifierTargetsTO>(`${BASE}/targets`, { method: "GET" });
}

/** The managers' copy of the owner's photo upload: same validation and errors. */
export function uploadModifierPhoto(file: File, keepBackground: boolean): Promise<MenuPhotoTO> {
    const formData = new FormData();
    formData.append("file", file);
    return requestJson<MenuPhotoTO>(`${BASE}/photos${keepBackground ? "?keepBackground=true" : ""}`, {
        method: "POST",
        // No Content-Type header: the browser must generate the multipart boundary from the FormData.
        body: formData,
    });
}

/** English to Arabic, same order and length. A service failure is 502 TRANSLATE_FAILED; nothing is stored. */
export async function translateToArabic(texts: string[]): Promise<string[]> {
    const request: TranslateRequest = { texts };
    const response = await requestJson<TranslateResponse>(`${BASE}/translate`, jsonBody("POST", request));
    return response.translations;
}
