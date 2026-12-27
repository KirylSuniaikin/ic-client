import { describe, it, expect } from "@jest/globals";
import { makeModifierGroupSummary, makeModifierOption, onePrice, perSizePrices } from "../modifierGroupFixtures.testutil";
import type { OptionBranchTO } from "../modifierGroupTypes";
import { hasInlineEdits, hasInlineErrors, hasInlinePrice, planInlineWrites, priceRange, storedSwitch, withSwitchWritten } from "./optionInlineEdits";

const GROUP = makeModifierGroupSummary({ id: 60 });
const SYSTEM = makeModifierGroupSummary({ id: 1, kind: "SYSTEM", locked: { options: true, rule: true, pricing: true, archive: true } });

function branches(...available: boolean[]): OptionBranchTO[] {
    return available.map((on, index) => ({ branchId: `branch-${index}`, branchName: `Branch ${index}`, available: on }));
}

const RANCH = makeModifierOption({
    id: 601,
    prices: onePrice(0.5, 0.6),
    recipe: [{ componentId: 7, componentName: "Ranch", unit: "ML", amounts: [{ size: null, amount: 20 }] }],
    branches: branches(true, true),
});
const BBQ = makeModifierOption({ id: 602, name: "BBQ", prices: onePrice(0.3), branches: branches(false, false) });
const MIXED = makeModifierOption({ id: 603, name: "Garlic", branches: branches(true, false) });

describe("storedSwitch", () => {
    it.each([
        ["on", RANCH, GROUP],
        ["off", BBQ, GROUP],
        ["mixed", MIXED, GROUP],
        ["none", { ...RANCH, archived: true }, GROUP],
        ["none", { ...RANCH, branches: [] }, GROUP],
        ["none", RANCH, SYSTEM],
    ])("reads %s", (expected, option, group) => {
        expect(storedSwitch(option, group)).toBe(expected);
    });
});

describe("hasInlinePrice", () => {
    it("needs one price on a live, unlocked option", () => {
        expect(hasInlinePrice(RANCH, GROUP)).toBe(true);
        expect(hasInlinePrice({ ...RANCH, prices: perSizePrices({ S: 1, M: 2, L: 3 }) }, GROUP)).toBe(false);
        expect(hasInlinePrice({ ...RANCH, archived: true }, GROUP)).toBe(false);
        expect(hasInlinePrice(RANCH, SYSTEM)).toBe(false);
    });
});

describe("what counts as an edit", () => {
    it("ignores a price and a switch that are back to the stored value", () => {
        expect(hasInlineEdits([RANCH], { 601: { price: "0.50", available: true } }, GROUP)).toBe(false);
        expect(hasInlineEdits([RANCH], { 601: { price: "0.55" } }, GROUP)).toBe(true);
        expect(hasInlineEdits([RANCH], { 601: { available: false } }, GROUP)).toBe(true);
    });

    it("refuses a price that is empty or has too many decimals", () => {
        expect(hasInlineErrors([RANCH], { 601: { price: "" } }, GROUP)).toBe(true);
        expect(hasInlineErrors([RANCH], { 601: { price: "0.123" } }, GROUP)).toBe(true);
        expect(hasInlineErrors([RANCH], { 601: { price: "0.7" } }, GROUP)).toBe(false);
    });
});

describe("planInlineWrites", () => {
    it("writes only the changed options, with everything but our price as stored", () => {
        const { prices, switches } = planInlineWrites([RANCH, BBQ], { 601: { price: "0.75" } }, GROUP);

        expect(prices).toHaveLength(1);
        expect(prices[0].request).toEqual({
            name: "Ranch",
            nameAr: "رانش",
            photoId: null,
            clearPhoto: false,
            isNew: false,
            isDefault: false,
            prices: [{ size: null, price: 0.75, keetaPrice: 0.6, offered: true }],
            recipe: [{ componentId: 7, amounts: [{ size: null, amount: 20 }] }],
        });
        expect(switches).toEqual([]);
    });

    it("puts the options switched together into one all-branches request", () => {
        const { prices, switches } = planInlineWrites([RANCH, BBQ], { 601: { available: false }, 602: { available: true } }, GROUP);

        expect(prices).toEqual([]);
        expect(switches).toEqual([
            { branchId: "branch-0", allBranches: true, options: [{ optionId: 601, available: false }, { optionId: 602, available: true }] },
        ]);
    });

    it("never writes a switch over branches that differ", () => {
        expect(planInlineWrites([MIXED], { 603: { available: true } }, GROUP).switches).toEqual([]);
    });
});

describe("withSwitchWritten", () => {
    it("moves the branches the request covered, and only of its options", () => {
        const request = { branchId: "branch-0", allBranches: true, options: [{ optionId: 601, available: false }] };

        expect(withSwitchWritten(RANCH, request).branches.map(branch => branch.available)).toEqual([false, false]);
        expect(withSwitchWritten(BBQ, request)).toBe(BBQ);
        expect(withSwitchWritten(RANCH, { ...request, allBranches: false }).branches.map(branch => branch.available)).toEqual([false, true]);
    });
});

describe("priceRange", () => {
    it("reads one figure, or the lowest and highest size on offer", () => {
        expect(priceRange(onePrice(0.5))).toBe("0.500");
        expect(priceRange(perSizePrices({ S: 0.3, M: 0.4, L: 0.5 }))).toBe("0.300 – 0.500");
        expect(priceRange(perSizePrices({ S: 0.4, M: 0.4, L: 0.4 }))).toBe("0.400");
        expect(priceRange(perSizePrices({ S: 0.3, M: 0.4, L: 0.5 }).map(price => ({ ...price, offered: price.size !== "L" })))).toBe("0.300 – 0.400");
    });
});
