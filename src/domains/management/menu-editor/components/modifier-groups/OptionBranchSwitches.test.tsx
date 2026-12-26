import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "../../../../../shared/i18n";

import type { BranchSwitchDraft } from "../../utils/optionBranchPlan";
import { OptionBranchSwitches } from "./OptionBranchSwitches";

const LONG_NAME = "Muharraq Marina Bay Branch of the Very Long Named Pizza Restaurant";
const BRANCHES: BranchSwitchDraft[] = [
    { branchId: "branch-a", branchName: "Al Hidd", stored: true, available: true },
    { branchId: "branch-b", branchName: LONG_NAME, stored: true, available: false },
];

function renderSwitches(branches: BranchSwitchDraft[] = BRANCHES, extra: { disabled?: boolean; error?: string | null; allBranches?: boolean } = {}) {
    const onBranch = jest.fn<void, [string, boolean]>();
    const onAll = jest.fn<void, [boolean]>();
    render(
        <OptionBranchSwitches
            branches={branches}
            allBranches={extra.allBranches ?? false}
            disabled={extra.disabled ?? false}
            error={extra.error ?? null}
            onBranch={onBranch}
            onAll={onAll}
        />
    );
    return { onBranch, onAll };
}

function input(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

describe("OptionBranchSwitches", () => {
    it("titles the section, shows the master and one switch per branch, long names included", () => {
        renderSwitches();

        expect(screen.getByText("Available at")).toBeTruthy();
        expect(screen.getByText("All branches")).toBeTruthy();
        expect(input("menu-modifier-option-branch-branch-a").checked).toBe(true);
        expect(input("menu-modifier-option-branch-branch-b").checked).toBe(false);
        expect(screen.getByText(LONG_NAME)).toBeTruthy();
    });

    it("gives every row a 40 px target", () => {
        renderSwitches();

        for (const testId of ["menu-modifier-option-branches-all", "menu-modifier-option-branch-branch-a", "menu-modifier-option-branch-branch-b"]) {
            const row = input(testId).closest("label");
            if (row === null) throw new Error(`${testId} has no row`);
            expect(getComputedStyle(row).minHeight).toBe("40px");
        }
    });

    it("reports a branch switch and the master switch", () => {
        const { onBranch, onAll } = renderSwitches();

        fireEvent.click(input("menu-modifier-option-branch-branch-b"));
        fireEvent.click(input("menu-modifier-option-branches-all"));

        expect(onBranch).toHaveBeenCalledWith("branch-b", true);
        expect(onAll).toHaveBeenCalledWith(true);
    });

    it("shows the master as on when told every branch is", () => {
        renderSwitches(BRANCHES.map(branch => ({ ...branch, available: true })), { allBranches: true });

        expect(input("menu-modifier-option-branches-all").checked).toBe(true);
    });

    it("disables every switch while saving", () => {
        renderSwitches(BRANCHES, { disabled: true });

        expect(input("menu-modifier-option-branches-all").disabled).toBe(true);
        expect(input("menu-modifier-option-branch-branch-a").disabled).toBe(true);
    });

    it("shows a refused branch write above the switches", () => {
        renderSwitches(BRANCHES, { error: "The option was saved, but the branch switches were not: boom" });

        expect(screen.getByTestId("menu-modifier-option-branch-error").textContent).toContain("boom");
    });
});
