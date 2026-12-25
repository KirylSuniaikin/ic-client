import type {
    DoughLabel,
    StationConflict,
    StationConflictCode,
    StationEvent,
    StationEventType,
    StationOrder,
    StationStage,
    StationUnit,
    StationView,
} from "./types";
import type { Customization } from "../../menu/types";

export class StationParseError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "StationParseError";
    }
}

const STAGES: readonly string[] = ["DOUGH", "MAKELINE", "PACKING", "DONE", "REMOVED"];
const LABELS: readonly string[] = ["S", "M", "M Thin", "L", "L Thin", "Brick"];
const EVENT_TYPES: readonly string[] = ["ORDER_CHANGED", "ORDER_REMOVED"];
const CONFLICT_CODES: readonly string[] = ["STAGE_MISMATCH", "INVALID_TRANSITION", "ORDER_ALREADY_READY", "ORDER_NOT_LIVE"];

type Rec = Record<string, unknown>;

function asRecord(value: unknown, what: string): Rec {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        throw new StationParseError(`${what} is not an object`);
    }
    // Narrowed to a non-null, non-array object just above.
    return value as Rec;
}

function num(r: Rec, key: string): number {
    const v = r[key];
    if (typeof v !== "number" || !Number.isFinite(v)) throw new StationParseError(`${key} is not a number`);
    return v;
}

function numOrNull(r: Rec, key: string): number | null {
    const v = r[key];
    if (v === null || v === undefined) return null;
    return num(r, key);
}

function str(r: Rec, key: string): string {
    const v = r[key];
    if (typeof v !== "string") throw new StationParseError(`${key} is not a string`);
    return v;
}

function strOrNull(r: Rec, key: string): string | null {
    const v = r[key];
    if (v === null || v === undefined) return null;
    return str(r, key);
}

function bool(r: Rec, key: string): boolean {
    const v = r[key];
    if (typeof v !== "boolean") throw new StationParseError(`${key} is not a boolean`);
    return v;
}

function stage(r: Rec, key: string): StationStage {
    const v = str(r, key);
    if (!STAGES.includes(v)) throw new StationParseError(`${key} has unknown stage ${v}`);
    // Checked against the closed STAGES list above.
    return v as StationStage;
}

function stageOrNull(r: Rec, key: string): StationStage | null {
    return r[key] === null || r[key] === undefined ? null : stage(r, key);
}

function doughLabel(r: Rec): DoughLabel | null {
    const v = strOrNull(r, "doughLabel");
    if (v === null) return null;
    if (!LABELS.includes(v)) throw new StationParseError(`doughLabel ${v} is unknown`);
    // Checked against the closed LABELS list above.
    return v as DoughLabel;
}

function customizations(r: Rec): Customization[] {
    const v = r["customizations"];
    if (v === null || v === undefined) return [];
    if (!Array.isArray(v)) throw new StationParseError("customizations is not an array");
    return v.map((entry: unknown): Customization => {
        const c = asRecord(entry, "customization");
        const action = str(c, "action");
        if (action !== "ADD" && action !== "REMOVE") throw new StationParseError(`customization action ${action} is unknown`);
        return {
            action,
            toppingId: numOrNull(c, "toppingId"),
            extraIngrId: numOrNull(c, "extraIngrId"),
            componentId: numOrNull(c, "componentId"),
            quantity: numOrNull(c, "quantity"),
            name: strOrNull(c, "name"),
            price: numOrNull(c, "price"),
        };
    });
}

function parseUnitRecord(raw: unknown): StationUnit {
    const r = asRecord(raw, "unit");
    return {
        unitId: num(r, "unitId"),
        orderItemId: numOrNull(r, "orderItemId"),
        comboItemId: numOrNull(r, "comboItemId"),
        unitNo: num(r, "unitNo"),
        lineQuantity: num(r, "lineQuantity"),
        name: str(r, "name"),
        parentName: strOrNull(r, "parentName"),
        size: strOrNull(r, "size"),
        hasDough: bool(r, "hasDough"),
        doughLabel: doughLabel(r),
        isThinDough: bool(r, "isThinDough"),
        isGarlicCrust: bool(r, "isGarlicCrust"),
        description: strOrNull(r, "description"),
        note: strOrNull(r, "note"),
        noteTranslated: strOrNull(r, "noteTranslated"),
        customizations: customizations(r),
        stage: stage(r, "stage"),
        removedFromStage: stageOrNull(r, "removedFromStage"),
        isRemake: bool(r, "isRemake"),
        remakeCount: num(r, "remakeCount"),
        lastChangedAt: str(r, "lastChangedAt"),
    };
}

function parseOrderRecord(raw: unknown): StationOrder {
    const r = asRecord(raw, "order");
    const units = r["units"];
    if (!Array.isArray(units)) throw new StationParseError("units is not an array");
    return {
        orderId: num(r, "orderId"),
        orderNo: numOrNull(r, "orderNo"),
        orderType: strOrNull(r, "orderType"),
        status: str(r, "status"),
        createdAt: strOrNull(r, "createdAt"),
        notes: strOrNull(r, "notes"),
        revision: num(r, "revision"),
        units: units.map(parseUnitRecord),
    };
}

export function parseStationOrder(raw: unknown): StationOrder {
    return parseOrderRecord(raw);
}

export function parseStationView(raw: unknown): StationView {
    const r = asRecord(raw, "view");
    const settings = asRecord(r["settings"], "settings");
    const orders = r["orders"];
    if (!Array.isArray(orders)) throw new StationParseError("orders is not an array");
    return {
        branchId: str(r, "branchId"),
        generatedAt: str(r, "generatedAt"),
        settings: { doughWidgetEnabled: bool(settings, "doughWidgetEnabled") },
        orders: orders.map(parseOrderRecord),
    };
}

export function parseStationEvent(raw: unknown): StationEvent {
    const r = asRecord(raw, "event");
    const type = str(r, "type");
    if (!EVENT_TYPES.includes(type)) throw new StationParseError(`event type ${type} is unknown`);
    return {
        ackKey: num(r, "ackKey"),
        // Checked against the closed EVENT_TYPES list above.
        type: type as StationEventType,
        branchId: str(r, "branchId"),
        orderId: num(r, "orderId"),
        revision: num(r, "revision"),
        order: r["order"] === null || r["order"] === undefined ? null : parseOrderRecord(r["order"]),
    };
}

export function parseStationConflict(raw: unknown): StationConflict {
    const r = asRecord(raw, "conflict");
    const code = str(r, "code");
    if (!CONFLICT_CODES.includes(code)) throw new StationParseError(`conflict code ${code} is unknown`);
    return {
        // Checked against the closed CONFLICT_CODES list above.
        code: code as StationConflictCode,
        message: strOrNull(r, "message") ?? "",
        order: r["order"] === null || r["order"] === undefined ? null : parseOrderRecord(r["order"]),
    };
}

/** Parses a STOMP frame body; the one place a station frame meets JSON.parse. */
export function parseStationEventBody(body: string): StationEvent {
    const parsed: unknown = JSON.parse(body);
    return parseStationEvent(parsed);
}
