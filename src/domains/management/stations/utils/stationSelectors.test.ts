import { describe, it, expect } from "@jest/globals";
import { DOUGH_LABEL_ORDER, lineState, orderedUnits, ticketsForStation } from "./stationSelectors";
import { makeOrder, makeUnit } from "../testFixtures";

describe("ticketsForStation — production stations", () => {
    it("shows a ticket at every stage that holds at least one of its units", () => {
        const order = makeOrder({ units: [makeUnit({ unitId: 1, stage: "DOUGH" }), makeUnit({ unitId: 2, stage: "PACKING" })] });

        expect(ticketsForStation([order], "DOUGH")).toHaveLength(1);
        expect(ticketsForStation([order], "PACKING")).toHaveLength(1);
        expect(ticketsForStation([order], "MAKELINE")).toHaveLength(0);
    });

    it("shows a ticket at the stage an undismissed removed unit was removed from", () => {
        const order = makeOrder({ units: [makeUnit({ stage: "REMOVED", removedFromStage: "MAKELINE" })] });

        expect(ticketsForStation([order], "MAKELINE")).toHaveLength(1);
        expect(ticketsForStation([order], "DOUGH")).toHaveLength(0);
    });

    it("sorts oldest first", () => {
        const newer = makeOrder({ orderId: 2, createdAt: "2026-12-15T11:00:00" });
        const older = makeOrder({ orderId: 1, createdAt: "2026-12-15T09:00:00" });

        expect(ticketsForStation([newer, older], "DOUGH").map(o => o.orderId)).toEqual([1, 2]);
    });

    it("keeps removed lines inside a ticket that is displayed for another reason", () => {
        const order = makeOrder({ units: [
            makeUnit({ unitId: 1, stage: "DOUGH" }),
            makeUnit({ unitId: 2, stage: "REMOVED", removedFromStage: "PACKING" }),
        ] });

        const [ticket] = ticketsForStation([order], "DOUGH");

        expect(ticket.units).toHaveLength(2);
    });
});

describe("ticketsForStation — handoff", () => {
    it("shows a Ready order whose live units are all DONE", () => {
        const order = makeOrder({ status: "Ready", units: [makeUnit({ stage: "DONE" })] });

        expect(ticketsForStation([order], "HANDOFF")).toHaveLength(1);
    });

    it("shows an all-DONE Out for delivery order at Handoff and not at production stations", () => {
        const order = makeOrder({ status: "Out for delivery", units: [makeUnit({ stage: "DONE" })] });

        expect(ticketsForStation([order], "HANDOFF")).toHaveLength(1);
        for (const s of ["DOUGH", "MAKELINE", "PACKING"] as const) {
            expect(ticketsForStation([order], s)).toHaveLength(0);
        }
    });

    it("hides an Out for delivery order with an unfinished live unit from Handoff", () => {
        const order = makeOrder({ status: "Out for delivery", units: [makeUnit({ stage: "DONE" }), makeUnit({ unitId: 2, stage: "PACKING" })] });

        expect(ticketsForStation([order], "HANDOFF")).toHaveLength(0);
    });

    it("shows a Ready order with no units", () => {
        expect(ticketsForStation([makeOrder({ status: "Ready", units: [] })], "HANDOFF")).toHaveLength(1);
    });

    it("hides an order that is not Ready", () => {
        const order = makeOrder({ status: "Oven", units: [makeUnit({ stage: "DONE" })] });

        expect(ticketsForStation([order], "HANDOFF")).toHaveLength(0);
    });

    it("hides a Ready order that still has a unit in production", () => {
        const order = makeOrder({ status: "Ready", units: [makeUnit({ stage: "DONE" }), makeUnit({ unitId: 2, stage: "PACKING" })] });

        expect(ticketsForStation([order], "HANDOFF")).toHaveLength(0);
    });

    it("ignores removed units when deciding fully packed", () => {
        const order = makeOrder({ status: "Ready", units: [
            makeUnit({ unitId: 1, stage: "DONE" }),
            makeUnit({ unitId: 2, stage: "REMOVED", removedFromStage: "DOUGH" }),
        ] });

        expect(ticketsForStation([order], "HANDOFF")).toHaveLength(1);
    });

    it("shows an order with an undismissed unit removed from DONE, whatever its status", () => {
        const order = makeOrder({ status: "Cancelled", units: [makeUnit({ stage: "REMOVED", removedFromStage: "DONE" })] });

        expect(ticketsForStation([order], "HANDOFF")).toHaveLength(1);
    });
});

describe("orderedUnits", () => {
    it("orders Dough lines S, M, M Thin, L, L Thin, Brick", () => {
        const units = [...DOUGH_LABEL_ORDER].reverse().map((label, i) => makeUnit({ unitId: i + 1, doughLabel: label }));

        expect(orderedUnits(units, "DOUGH").map(u => u.doughLabel)).toEqual([...DOUGH_LABEL_ORDER]);
    });

    it("orders other stations by unit id", () => {
        const units = [makeUnit({ unitId: 3, doughLabel: "S" }), makeUnit({ unitId: 1, doughLabel: "Brick" })];

        expect(orderedUnits(units, "MAKELINE").map(u => u.unitId)).toEqual([1, 3]);
    });

    it("does not mutate its input", () => {
        const units = [makeUnit({ unitId: 2 }), makeUnit({ unitId: 1 })];

        orderedUnits(units, "PACKING");

        expect(units.map(u => u.unitId)).toEqual([2, 1]);
    });
});

describe("lineState", () => {
    it("is active at the unit's own stage", () => {
        expect(lineState(makeUnit({ stage: "MAKELINE" }), "MAKELINE")).toBe("active");
    });

    it("is inactive when the unit has not reached the station", () => {
        expect(lineState(makeUnit({ stage: "DOUGH" }), "PACKING")).toBe("inactive");
    });

    it("is done when the unit is past the station", () => {
        expect(lineState(makeUnit({ stage: "DONE" }), "DOUGH")).toBe("done");
    });

    it("is removed for a removed unit", () => {
        expect(lineState(makeUnit({ stage: "REMOVED", removedFromStage: "DOUGH" }), "DOUGH")).toBe("removed");
    });
});
