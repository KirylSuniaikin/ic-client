import { authFetch, BASE_URL } from "./client";
import { parseStationConflict, parseStationOrder, parseStationView } from "../../domains/management/stations/parsers";
import type {
    ProductionStage,
    StationConflictCode,
    StationOrder,
    StationStage,
    StationView,
} from "../../domains/management/stations/types";

/** A refused station action (HTTP 409). `order` is the fresh state the caller should apply. */
export class StationConflictError extends Error {
    readonly code: StationConflictCode;
    readonly order: StationOrder | null;

    constructor(code: StationConflictCode, message: string, order: StationOrder | null) {
        super(message);
        this.name = "StationConflictError";
        this.code = code;
        this.order = order;
    }
}

/** HTTP 403 from a station endpoint: the branch's stations are off (or access was lost). Callers key on this type, never the message. */
export class StationForbiddenError extends Error {
    constructor(what: string) {
        super(`${what} failed (403)`);
        this.name = "StationForbiddenError";
    }
}

const JSON_HEADERS = { "Content-Type": "application/json" };

async function readJson(response: Response, what: string): Promise<unknown> {
    if (response.status === 409) {
        const body: unknown = await response.json();
        const conflict = parseStationConflict(body);
        throw new StationConflictError(conflict.code, conflict.message, conflict.order);
    }
    if (response.status === 403) throw new StationForbiddenError(what);
    if (!response.ok) throw new Error(`${what} failed (${response.status})`);
    return response.json();
}

async function postOrder(path: string, body: unknown, what: string): Promise<StationOrder> {
    const response = await authFetch(`${BASE_URL}/stations/${path}`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    return parseStationOrder(await readJson(response, what));
}

export async function fetchStationView(branchId: string): Promise<StationView> {
    const response = await authFetch(`${BASE_URL}/stations/view?branchId=${encodeURIComponent(branchId)}`, { method: "GET" });
    return parseStationView(await readJson(response, "Load station view"));
}

export function advanceStationUnit(unitId: number, expectedStage: StationStage): Promise<StationOrder> {
    return postOrder(`units/${unitId}/advance`, { expectedStage }, "Advance unit");
}

export function undoStationUnit(unitId: number, expectedStage: StationStage): Promise<StationOrder> {
    return postOrder(`units/${unitId}/undo`, { expectedStage }, "Undo unit");
}

export function remakeStationUnit(unitId: number, expectedStage: StationStage): Promise<StationOrder> {
    return postOrder(`units/${unitId}/remake`, { expectedStage }, "Remake unit");
}

export function allDoneStationOrder(orderId: number, stage: ProductionStage): Promise<StationOrder> {
    return postOrder(`orders/${orderId}/all-done`, { stage }, "Mark all done");
}

export function dismissStationUnit(unitId: number): Promise<StationOrder> {
    return postOrder(`units/${unitId}/dismiss`, undefined, "Dismiss removed line");
}
