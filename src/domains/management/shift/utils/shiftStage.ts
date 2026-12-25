import type { ShiftEventType } from "../../../order/types";
import type { ShiftStatePush } from "../types";

// The server reports the LAST event of each kind; the button offers the NEXT action. Shared by the
// order desk (useAdminOrders) and the COOK personal page so both map stages identically.
export const CASH_STAGE_FLOW: Record<string, ShiftEventType> = {
    OPEN_SHIFT_CASH_CHECK: 'CLOSE_SHIFT_CASH_CHECK',
    CLOSE_SHIFT_CASH_CHECK: 'OPEN_SHIFT_CASH_CHECK',
};

export const EVENT_STAGE_FLOW: Record<string, ShiftEventType> = {
    OPEN_SHIFT_EVENT: 'CLOSE_SHIFT_EVENT',
    CLOSE_SHIFT_EVENT: 'OPEN_SHIFT_EVENT',
};

// Same wording as the order desk's topbar buttons.
export function cashStageLabel(stage: string): string {
    switch (stage) {
        case "OPEN_SHIFT_CASH_CHECK": return "Open Cash";
        case "CLOSE_SHIFT_CASH_CHECK": return "Close Cash";
        default: return "Error cash";
    }
}

export function shiftStageLabel(stage: string): string {
    switch (stage) {
        case "OPEN_SHIFT_EVENT": return "Open Shift";
        case "CLOSE_SHIFT_EVENT": return "Close Shift";
        default: return "Error";
    }
}

const SHIFT_EVENT_TYPES: readonly string[] = [
    'OPEN_SHIFT_EVENT', 'CLOSE_SHIFT_EVENT', 'OPEN_SHIFT_CASH_CHECK', 'CLOSE_SHIFT_CASH_CHECK',
];

export type ShiftStages = {
    cashStage: ShiftEventType | undefined;
    eventStage: ShiftEventType | undefined;
};

export type LastShiftStages = { cashStage?: unknown; checklistStage?: unknown };

function isShiftEventType(value: unknown): value is ShiftEventType {
    return typeof value === "string" && SHIFT_EVENT_TYPES.includes(value);
}

/** Maps last-event stages (REST response or topic frame) to the next action. A value that is not a
 *  known shift event yields undefined: the caller must never guess a stage. */
export function toShiftStages({ cashStage, checklistStage }: LastShiftStages): ShiftStages {
    return {
        cashStage: typeof cashStage === "string" ? CASH_STAGE_FLOW[cashStage] : undefined,
        eventStage: typeof checklistStage === "string" ? EVENT_STAGE_FLOW[checklistStage] : undefined,
    };
}

/** Parses a shift-state frame body; null for anything malformed. Never throws. */
export function parseShiftStatePush(body: string): ShiftStatePush | null {
    let raw: unknown;
    try {
        raw = JSON.parse(body);
    } catch {
        return null;
    }
    if (typeof raw !== "object" || raw === null) return null;
    // Narrowed to a non-null object above; every field is validated before use.
    const { branchId, cashStage, checklistStage } = raw as Record<string, unknown>;
    if (typeof branchId !== "string") return null;
    if (!isShiftEventType(cashStage) || !isShiftEventType(checklistStage)) return null;
    return { branchId, cashStage, checklistStage };
}
