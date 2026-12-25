import { describe, it, expect } from "@jest/globals";
import {
    PrepDraftInvalidError,
    addComponentLine,
    addProductLine,
    draftFromPrep,
    emptyPrepDraft,
    hasPrepErrors,
    prepErrors,
    removeLine,
    samePrepDraft,
    setLineAmount,
    toPrepRequest,
} from "./prepDraft";
import type { PrepTO } from "../types";

const STORED: PrepTO = {
    id: 5,
    name: "Marinara",
    unit: "GRAMS",
    batchYield: 16500,
    lineCount: 2,
    unitCost: 0.002,
    costSource: "BATCH",
    batchCost: 33,
    warnings: [],
    lines: [
        { productId: 41, componentId: null, name: "Tomatoes", unit: "GRAMS", amount: 12000, lineCost: 24 },
        { productId: null, componentId: 17, name: "Salt", unit: "GRAMS", amount: 350, lineCost: 1 },
    ],
};

describe("prepDraft", () => {
    it("reads a stored prep into text and back into the same request", () => {
        const request = toPrepRequest(draftFromPrep(STORED));
        expect(request).toEqual({
            name: "Marinara",
            unit: "GRAMS",
            batchYield: 16500,
            lines: [
                { productId: 41, componentId: null, amount: 12000 },
                { productId: null, componentId: 17, amount: 350 },
            ],
        });
    });

    it("reads a component with no yet as an empty yield and no lines", () => {
        const draft = draftFromPrep({ ...STORED, batchYield: null, lines: [], lineCount: 0 });
        expect(draft.batchYield).toBe("");
        expect(draft.lines).toEqual([]);
    });

    it("asks for a name, a yield and a line on an empty draft", () => {
        const errors = prepErrors(emptyPrepDraft());
        expect(errors.name).toBe("required");
        expect(errors.batchYield).toBe("required");
        expect(errors.noLines).toBe(true);
        expect(hasPrepErrors(errors)).toBe(true);
    });

    it("flags a line with no amount, a zero amount and too many decimals", () => {
        let draft = addProductLine(emptyPrepDraft(), { id: 1, name: "A", unit: "GRAMS" });
        draft = addProductLine(draft, { id: 2, name: "B", unit: "GRAMS" });
        draft = addComponentLine(draft, { id: 3, name: "C", unit: "PIECES" });
        draft = setLineAmount(draft, "p2", "0");
        draft = setLineAmount(draft, "c3", "1.23456");
        const { lines } = prepErrors({ ...draft, name: "X", batchYield: "10" });
        expect(lines.get("p1")).toBe("required");
        expect(lines.get("p2")).toBe("notPositive");
        expect(lines.get("c3")).toBe("tooManyDecimals");
    });

    it("refuses a name that is too long and a yield that is not a number", () => {
        const errors = prepErrors({ ...draftFromPrep(STORED), name: "x".repeat(300), batchYield: "abc" });
        expect(errors.name).toBe("tooLong");
        expect(errors.batchYield).toBe("notNumber");
    });

    it("has no errors for a complete draft", () => {
        expect(hasPrepErrors(prepErrors(draftFromPrep(STORED)))).toBe(false);
    });

    it("does not add the same ingredient twice, and keeps the other lines' identity on an edit", () => {
        const draft = draftFromPrep(STORED);
        expect(addProductLine(draft, { id: 41, name: "Tomatoes", unit: "GRAMS" })).toBe(draft);
        const edited = setLineAmount(draft, "c17", "400");
        expect(edited.lines[0]).toBe(draft.lines[0]);
        expect(edited.lines[1].amount).toBe("400");
        expect(setLineAmount(edited, "c17", " 400 ").lines[1]).toBe(edited.lines[1]);
    });

    it("removes a line by key", () => {
        expect(removeLine(draftFromPrep(STORED), "p41").lines.map(line => line.key)).toEqual(["c17"]);
    });

    it("compares drafts by what is editable, not by costs", () => {
        const draft = draftFromPrep(STORED);
        expect(samePrepDraft(draft, { ...draft, lines: draft.lines.map(line => ({ ...line, lineCost: null })) })).toBe(true);
        expect(samePrepDraft(draft, setLineAmount(draft, "p41", "1"))).toBe(false);
        expect(samePrepDraft(draft, { ...draft, name: "Other" })).toBe(false);
    });

    it("throws a typed error when asked to send an invalid draft", () => {
        expect(() => toPrepRequest(emptyPrepDraft())).toThrow(PrepDraftInvalidError);
    });
});
