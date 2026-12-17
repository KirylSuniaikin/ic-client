import { describe, it, expect } from "@jest/globals";
import { KEETA_CANCEL_REASONS, describeKeetaActionResult, isKeetaActionDone } from "./keetaOrderText";
import { makeKeetaActionResult } from "../keetaOrderFixtures.testutil";
import type { KeetaOrderActionOutcome } from "../types";

function describeOutcome(
    outcome: KeetaOrderActionOutcome,
    keetaMessage: string | null = null,
    keetaCode: number | null = null
): string | null {
    return describeKeetaActionResult(makeKeetaActionResult({ outcome, keetaMessage, keetaCode }));
}

describe("KEETA_CANCEL_REASONS", () => {
    it("lists Keeta's four reasons in the order the picker shows them, the one that needs words last", () => {
        expect(KEETA_CANCEL_REASONS).toEqual([
            { code: 500001, label: "Out of ingredients" },
            { code: 500002, label: "Store temporarily closed" },
            { code: 500003, label: "Staff shortage" },
            { code: 500000, label: "Other (type the reason)" },
        ]);
    });
});

describe("isKeetaActionDone", () => {
    it.each(["DONE", "ALREADY_DONE"] as const)("is true for %s", outcome => {
        expect(isKeetaActionDone(outcome)).toBe(true);
    });

    it.each([
        "IN_PROGRESS",
        "RETRYING",
        "KEETA_REJECTED",
        "NOT_FOUND",
        "INVALID_REQUEST",
        "INVALID_STATE",
        "DISABLED",
        "NO_ACTIVE_TOKEN",
    ] as const)("is false for %s", outcome => {
        expect(isKeetaActionDone(outcome)).toBe(false);
    });
});

describe("describeKeetaActionResult", () => {
    it.each(["DONE", "ALREADY_DONE"] as const)("says nothing for %s", outcome => {
        expect(describeOutcome(outcome)).toBeNull();
    });

    it("tells staff to wait while Keeta is already being asked", () => {
        expect(describeOutcome("IN_PROGRESS")).toBe("Keeta is already being asked. Wait a moment.");
    });

    it("says it is being retried, with Keeta's words and code when they are there", () => {
        expect(describeOutcome("RETRYING")).toBe("Keeta has not confirmed yet; it is being retried");
        expect(describeOutcome("RETRYING", "Timed out", 504)).toBe(
            "Keeta has not confirmed yet; it is being retried: Timed out (code 504)"
        );
    });

    it("says Keeta refused, with its message and its code", () => {
        expect(describeOutcome("KEETA_REJECTED", "Order status does not support this", 2090006004)).toBe(
            "Keeta refused: Order status does not support this (code 2090006004)"
        );
    });

    it("leaves out the part of the detail Keeta did not give", () => {
        expect(describeOutcome("KEETA_REJECTED")).toBe("Keeta refused");
        expect(describeOutcome("KEETA_REJECTED", "Order status does not support this")).toBe(
            "Keeta refused: Order status does not support this"
        );
        expect(describeOutcome("KEETA_REJECTED", null, 2090006004)).toBe("Keeta refused (code 2090006004)");
    });

    it("treats a blank message as none", () => {
        expect(describeOutcome("KEETA_REJECTED", "   ", 5)).toBe("Keeta refused (code 5)");
    });

    it("keeps a code of 0 in the detail: zero is a code", () => {
        expect(describeOutcome("RETRYING", null, 0)).toBe("Keeta has not confirmed yet; it is being retried (code 0)");
    });

    it("says the order is not Keeta's any more", () => {
        expect(describeOutcome("NOT_FOUND")).toBe("This is not a Keeta order any more.");
    });

    it("gives the backend's own words for a request Keeta would refuse, else a text of its own", () => {
        expect(describeOutcome("INVALID_REQUEST", "A reason is needed for code 500000")).toBe(
            "A reason is needed for code 500000"
        );
        expect(describeOutcome("INVALID_REQUEST")).toBe("Keeta would refuse this.");
    });

    it("gives the backend's own words when the order has moved on, else a text of its own", () => {
        expect(describeOutcome("INVALID_STATE", "reject it instead")).toBe("reject it instead");
        expect(describeOutcome("INVALID_STATE")).toBe("The order has moved on; this is no longer possible.");
    });

    it("says the integration is switched off", () => {
        expect(describeOutcome("DISABLED")).toBe("The Keeta integration is switched off.");
    });

    it("tells staff to ask the owner to reconnect Keeta", () => {
        expect(describeOutcome("NO_ACTIVE_TOKEN")).toBe("Keeta is not connected. Ask the owner to reconnect it.");
    });
});
