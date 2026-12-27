import { describe, it, expect } from "@jest/globals";
import type { KeetaRequiredGroupEffectTO } from "../../keeta/types";
import { allBranchesOn, planBranchWrites, requiredGroupSentence, setEveryBranch, settleBranches } from "./optionBranchPlan";
import type { BranchSwitchDraft } from "./optionBranchPlan";

function draft(branchId: string, stored: boolean, available: boolean): BranchSwitchDraft {
    return { branchId, branchName: `Branch ${branchId}`, stored, available };
}

describe("planBranchWrites", () => {
    it.each([
        ["no branch changed", [draft("a", true, true), draft("b", false, false)], []],
        ["no branches at all", [], []],
        ["one branch changed", [draft("a", true, true), draft("b", true, false)], [{ branchId: "b", allBranches: false, available: false }]],
        [
            "a mix: one on, one off",
            [draft("a", false, true), draft("b", true, false)],
            [
                { branchId: "a", allBranches: false, available: true },
                { branchId: "b", allBranches: false, available: false },
            ],
        ],
        ["every branch set off", [draft("a", true, false), draft("b", true, false)], [{ branchId: "a", allBranches: true, available: false }]],
        ["every branch set on, one already on", [draft("a", true, true), draft("b", false, true)], [{ branchId: "a", allBranches: true, available: true }]],
        ["a single branch changed", [draft("a", true, false)], [{ branchId: "a", allBranches: false, available: false }]],
        [
            "three branches, two switched off and the third already off",
            [draft("a", true, false), draft("b", true, false), draft("c", false, false)],
            [{ branchId: "a", allBranches: true, available: false }],
        ],
        [
            "three branches, two changed, the third stays on",
            [draft("a", true, false), draft("b", true, false), draft("c", true, true)],
            [
                { branchId: "a", allBranches: false, available: false },
                { branchId: "b", allBranches: false, available: false },
            ],
        ],
    ])("%s", (_label, drafts, expected) => {
        expect(planBranchWrites(drafts)).toEqual(expected);
    });
});

describe("the master switch", () => {
    it.each([
        [[draft("a", true, true), draft("b", true, true)], true],
        [[draft("a", true, true), draft("b", true, false)], false],
        [[], false],
    ])("allBranchesOn is true only when every branch is on", (drafts, expected) => {
        expect(allBranchesOn(drafts)).toBe(expected);
    });

    it("setEveryBranch sets every branch and keeps the stored values", () => {
        expect(setEveryBranch([draft("a", true, true), draft("b", false, false)], false).map(row => [row.stored, row.available])).toEqual([
            [true, false],
            [false, false],
        ]);
    });
});

describe("settleBranches", () => {
    it("settles only the branch a per-branch write covered", () => {
        const settled = settleBranches([draft("a", true, false), draft("b", true, false)], { branchId: "a", allBranches: false, available: false });

        expect(settled.map(row => [row.branchId, row.stored, row.available])).toEqual([
            ["a", false, false],
            ["b", true, false],
        ]);
    });

    it("settles every branch after an all-branches write", () => {
        const settled = settleBranches([draft("a", true, false), draft("b", true, false)], { branchId: "a", allBranches: true, available: false });

        expect(settled.every(row => !row.stored && !row.available)).toBe(true);
    });
});

describe("requiredGroupSentence", () => {
    const effect: KeetaRequiredGroupEffectTO = {
        groupId: 5,
        groupCode: "G5",
        groupName: "Size",
        products: [
            { id: 1, displayName: "Margherita", code: "P1" },
            { id: 2, displayName: null, code: "P2" },
        ],
    };

    it("names the products by display name, falling back to the code, through the Keeta wording", () => {
        const translate = (key: string, values: { products: string }): string => `${key}|${values.products}`;

        expect(requiredGroupSentence(effect, translate)).toBe("modifiers.status.toast.requiredGroup|Margherita, P2");
    });
});
