// The POS side of the Keeta Open API orders (/api/keeta/orders): the branch's list, one order, and the
// accept, reject and cancel of staff. Staff-authenticated, so every call goes through authFetch like the rest
// of shared/api, by way of the request helpers of keeta.ts.
//
// An action answers an OUTCOME body on 202/400/404/409/502 as well as on 200, because the outcome IS the
// answer ("Keeta refused: code N", "the order has moved on"); those are returned, not thrown. A 403 (a
// manager of another branch cancelling) or a 500 has no outcome and is thrown as a KeetaApiError. The list
// answers 409 while the integration is off, as a plain Spring error and not an outcome, so it throws too:
// the caller reads status 409 as "nothing to show".
import { BASE_URL } from "./client";
import { JSON_HEADERS, requestJson, requestOutcome } from "./keeta";
import type {
    KeetaCancelRequest,
    KeetaOrderActionResultTO,
    KeetaOrderStateTO,
} from "../../domains/management/keeta/orders/types";

const ORDERS = `${BASE_URL}/keeta/orders`;

export function fetchKeetaOrders(branchId: string): Promise<KeetaOrderStateTO[]> {
    return requestJson<KeetaOrderStateTO[]>(`${ORDERS}?branchId=${encodeURIComponent(branchId)}`, { method: "GET" });
}

/** 404 when the order is not an Open-API Keeta order. */
export function fetchKeetaOrder(orderId: number): Promise<KeetaOrderStateTO> {
    return requestJson<KeetaOrderStateTO>(`${ORDERS}/${orderId}`, { method: "GET" });
}

/** `orderId` is our `orders.id`, which is what every function here is given. */
export function acceptKeetaOrder(orderId: number): Promise<KeetaOrderActionResultTO> {
    return requestOutcome<KeetaOrderActionResultTO>(`${ORDERS}/${orderId}/accept`, { method: "POST" });
}

/** Any staff may turn away an order nobody has accepted. */
export function rejectKeetaOrder(orderId: number, request: KeetaCancelRequest): Promise<KeetaOrderActionResultTO> {
    return requestOutcome<KeetaOrderActionResultTO>(`${ORDERS}/${orderId}/reject`, jsonBody(request));
}

/** Managers of the order's branch only; a manager of another branch gets a 403, which is thrown. */
export function cancelKeetaOrder(orderId: number, request: KeetaCancelRequest): Promise<KeetaOrderActionResultTO> {
    return requestOutcome<KeetaOrderActionResultTO>(`${ORDERS}/${orderId}/cancel`, jsonBody(request));
}

/** The `reason` key goes only when the request has one: the backend wants it for code 500000 alone. */
function jsonBody(request: KeetaCancelRequest): RequestInit {
    const body: KeetaCancelRequest = request.reason === undefined
        ? { cancelCode: request.cancelCode }
        : { cancelCode: request.cancelCode, reason: request.reason };
    return { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(body) };
}
