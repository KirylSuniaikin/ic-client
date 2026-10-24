// The POS side of the Keeta store controls (/api/keeta/shops): the state of a branch's shops, and the pause
// and resume a manager makes. Staff-authenticated like the rest of shared/api, by way of the request helpers
// of keeta.ts.
//
// Pause and resume answer an OUTCOME body on 404/409/502 as well as on 200 ("Keeta refused: code N", "another
// pause is running"); those are returned, not thrown. A 403 (not a manager of the branch) has no outcome and
// is thrown as a KeetaApiError, as is any read that fails.
import { BASE_URL } from "./client";
import { requestJson, requestOutcome } from "./keeta";
import type { KeetaStoreActionResultTO, KeetaStoreStateTO } from "../../domains/management/keeta/types";

const SHOPS = `${BASE_URL}/keeta/shops`;

/** Managers only (403 otherwise). Empty while the integration is off, and for a branch with no shop. */
export function fetchKeetaShops(branchId: string): Promise<KeetaStoreStateTO[]> {
    return requestJson<KeetaStoreStateTO[]>(`${SHOPS}?branchId=${encodeURIComponent(branchId)}`, { method: "GET" });
}

export function fetchKeetaShopState(shopId: number): Promise<KeetaStoreStateTO> {
    return requestJson<KeetaStoreStateTO>(`${SHOPS}/${shopId}/state`, { method: "GET" });
}

/** Stops Keeta sending orders to the shop until somebody resumes it. */
export function pauseKeetaShop(shopId: number): Promise<KeetaStoreActionResultTO> {
    return requestOutcome<KeetaStoreActionResultTO>(`${SHOPS}/${shopId}/pause`, { method: "POST" });
}

export function resumeKeetaShop(shopId: number): Promise<KeetaStoreActionResultTO> {
    return requestOutcome<KeetaStoreActionResultTO>(`${SHOPS}/${shopId}/resume`, { method: "POST" });
}
