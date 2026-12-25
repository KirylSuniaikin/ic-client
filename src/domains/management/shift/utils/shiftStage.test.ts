import { describe, it, expect } from "@jest/globals";
import { CASH_STAGE_FLOW, EVENT_STAGE_FLOW, parseShiftStatePush, toShiftStages } from "./shiftStage";

describe("stage flow constants", () => {
    it("map each last event to the opposite next action", () => {
        expect(CASH_STAGE_FLOW).toEqual({
            OPEN_SHIFT_CASH_CHECK: "CLOSE_SHIFT_CASH_CHECK",
            CLOSE_SHIFT_CASH_CHECK: "OPEN_SHIFT_CASH_CHECK",
        });
        expect(EVENT_STAGE_FLOW).toEqual({
            OPEN_SHIFT_EVENT: "CLOSE_SHIFT_EVENT",
            CLOSE_SHIFT_EVENT: "OPEN_SHIFT_EVENT",
        });
    });
});

describe("toShiftStages", () => {
    it("maps last-event stages to the next action", () => {
        expect(toShiftStages({ cashStage: "OPEN_SHIFT_CASH_CHECK", checklistStage: "CLOSE_SHIFT_EVENT" }))
            .toEqual({ cashStage: "CLOSE_SHIFT_CASH_CHECK", eventStage: "OPEN_SHIFT_EVENT" });
    });

    it("yields undefined for missing or unknown stages instead of guessing", () => {
        expect(toShiftStages({})).toEqual({ cashStage: undefined, eventStage: undefined });
        expect(toShiftStages({ cashStage: "NOPE", checklistStage: 3 }))
            .toEqual({ cashStage: undefined, eventStage: undefined });
    });
});

describe("parseShiftStatePush", () => {
    const frame = {
        branchId: "2e8c35f7-d75e-4442-b496-cbb929842c10",
        cashStage: "OPEN_SHIFT_CASH_CHECK",
        checklistStage: "OPEN_SHIFT_EVENT",
    };

    it("accepts the documented frame", () => {
        expect(parseShiftStatePush(JSON.stringify(frame))).toEqual(frame);
    });

    it.each([
        ["not json", "{nope"],
        ["json null", "null"],
        ["a json string", JSON.stringify("x")],
        ["missing branchId", JSON.stringify({ ...frame, branchId: undefined })],
        ["numeric branchId", JSON.stringify({ ...frame, branchId: 5 })],
        ["unknown cash stage", JSON.stringify({ ...frame, cashStage: "CASH_IN" })],
        ["missing checklist stage", JSON.stringify({ ...frame, checklistStage: undefined })],
    ])("rejects %s", (_name, body) => {
        expect(parseShiftStatePush(body)).toBeNull();
    });
});
