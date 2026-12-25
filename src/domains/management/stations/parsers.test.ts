import { describe, it, expect } from "@jest/globals";
import {
    parseStationConflict,
    parseStationEvent,
    parseStationEventBody,
    parseStationOrder,
    parseStationView,
    StationParseError,
} from "./parsers";
import { makeOrder, makeUnit } from "./testFixtures";

describe("parseStationOrder", () => {
    it("accepts a well-formed order and keeps every unit field", () => {
        const order = makeOrder({ units: [makeUnit({ note: "no onion", doughLabel: "M Thin" })] });

        expect(parseStationOrder(JSON.parse(JSON.stringify(order)))).toEqual(order);
    });

    it("reads missing nullable fields as null", () => {
        const raw = JSON.parse(JSON.stringify(makeOrder()));
        delete raw.orderNo;
        delete raw.units[0].parentName;

        const parsed = parseStationOrder(raw);

        expect(parsed.orderNo).toBeNull();
        expect(parsed.units[0].parentName).toBeNull();
    });

    it("rejects an unknown stage", () => {
        const raw = JSON.parse(JSON.stringify(makeOrder()));
        raw.units[0].stage = "OVEN";

        expect(() => parseStationOrder(raw)).toThrow(StationParseError);
    });

    it("rejects a unit whose id is not a number", () => {
        const raw = JSON.parse(JSON.stringify(makeOrder()));
        raw.units[0].unitId = "1";

        expect(() => parseStationOrder(raw)).toThrow(StationParseError);
    });

    it("rejects an unknown dough label", () => {
        const raw = JSON.parse(JSON.stringify(makeOrder()));
        raw.units[0].doughLabel = "XL";

        expect(() => parseStationOrder(raw)).toThrow(StationParseError);
    });

    it("parses customizations", () => {
        const raw = JSON.parse(JSON.stringify(makeOrder()));
        raw.units[0].customizations = [{ action: "ADD", toppingId: 3, name: "Olives", price: 0.5, quantity: 1 }];

        expect(parseStationOrder(raw).units[0].customizations[0]).toMatchObject({ action: "ADD", toppingId: 3, name: "Olives" });
    });

    it("rejects a non-object", () => {
        expect(() => parseStationOrder(null)).toThrow(StationParseError);
    });
});

describe("parseStationView", () => {
    it("parses settings and orders", () => {
        const raw = { branchId: "b1", generatedAt: "t", settings: { doughWidgetEnabled: false }, orders: [makeOrder()] };

        const view = parseStationView(JSON.parse(JSON.stringify(raw)));

        expect(view.settings.doughWidgetEnabled).toBe(false);
        expect(view.orders).toHaveLength(1);
    });

    it("rejects a view without settings", () => {
        expect(() => parseStationView({ branchId: "b1", generatedAt: "t", orders: [] })).toThrow(StationParseError);
    });
});

describe("parseStationEvent", () => {
    it("parses an ORDER_REMOVED frame with a null order", () => {
        const event = parseStationEvent({ ackKey: -5, type: "ORDER_REMOVED", branchId: "b1", orderId: 100, revision: 5, order: null });

        expect(event.order).toBeNull();
        expect(event.ackKey).toBe(-5);
    });

    it("parses an ORDER_CHANGED frame body", () => {
        const body = JSON.stringify({ ackKey: -6, type: "ORDER_CHANGED", branchId: "b1", orderId: 100, revision: 6, order: makeOrder({ revision: 6 }) });

        expect(parseStationEventBody(body).order?.revision).toBe(6);
    });

    it("rejects an unknown event type", () => {
        expect(() => parseStationEvent({ ackKey: 1, type: "X", branchId: "b", orderId: 1, revision: 1, order: null })).toThrow(StationParseError);
    });
});

describe("parseStationConflict", () => {
    it("parses code, message and fresh order", () => {
        const conflict = parseStationConflict(JSON.parse(JSON.stringify({ code: "STAGE_MISMATCH", message: "moved", order: makeOrder() })));

        expect(conflict.code).toBe("STAGE_MISMATCH");
        expect(conflict.order?.orderId).toBe(100);
    });

    it("rejects an unknown code", () => {
        expect(() => parseStationConflict({ code: "NOPE", message: "", order: null })).toThrow(StationParseError);
    });
});
