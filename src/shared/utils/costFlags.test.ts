import { describe, it, expect } from "@jest/globals";
import { FOOD_COST_LIMIT_PERCENT, isAboveTarget, isFoodCostAboveLimit } from "./costFlags";

describe("isFoodCostAboveLimit", () => {
    it("draws the line at 30%", () => {
        expect(FOOD_COST_LIMIT_PERCENT).toBe(30);
    });

    it("flags a food cost above 30%", () => {
        expect(isFoodCostAboveLimit(30.1)).toBe(true);
        expect(isFoodCostAboveLimit(32.6)).toBe(true);
    });

    it("does not flag exactly 30%", () => {
        expect(isFoodCostAboveLimit(30)).toBe(false);
    });

    it("does not flag a food cost below 30%", () => {
        expect(isFoodCostAboveLimit(29.999)).toBe(false);
    });

    it("does not flag an item with no food cost figure", () => {
        expect(isFoodCostAboveLimit(null)).toBe(false);
        expect(isFoodCostAboveLimit(undefined)).toBe(false);
    });
});

describe("isAboveTarget", () => {
    it("flags a price above its target", () => {
        expect(isAboveTarget(0.0031, 0.0028)).toBe(true);
    });

    it("does not flag a price equal to its target", () => {
        expect(isAboveTarget(0.07, 0.07)).toBe(false);
    });

    it("does not flag a price below its target", () => {
        expect(isAboveTarget(0.0025, 0.0028)).toBe(false);
    });

    it("does not flag equal prices that differ only by floating-point noise", () => {
        // 0.1 + 0.2 is 0.30000000000000004.
        expect(isAboveTarget(0.1 + 0.2, 0.3)).toBe(false);
    });

    it("does not flag an ingredient with no target", () => {
        expect(isAboveTarget(0.0031, null)).toBe(false);
        expect(isAboveTarget(0.0031, undefined)).toBe(false);
    });

    it("does not flag a missing price", () => {
        expect(isAboveTarget(null, 0.0028)).toBe(false);
    });
});
