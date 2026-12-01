import {jest, describe, it, expect} from "@jest/globals";
import React from "react";
import {fireEvent, render, screen, within} from "@testing-library/react";
import CategoryClassificationDrawer from "./CategoryClassificationDrawer";
import type {CategoryClassification} from "../../types";
import {PNL_CLASS_LABELS} from "./businessFormat";

const row: CategoryClassification = {
    id: 7,
    name: "N/A",
    type: "CREDIT",
    pnlClass: null,
    kpiTag: null,
    entryCount: 1,
    lifetimeTotal: 656.193,
};

function renderDrawer(onChange = jest.fn()) {
    render(
        <CategoryClassificationDrawer
            open
            categories={[row]}
            savingIds={new Set()}
            saveError={null}
            onDismissSaveError={jest.fn()}
            onClose={jest.fn()}
            onChange={onChange}
        />
    );
    return {onChange};
}

function zIndexOfModal(element: HTMLElement): number {
    const root = element.closest(".MuiModal-root") ?? element.closest(".MuiPopover-root");
    return Number(window.getComputedStyle(root as HTMLElement).zIndex);
}

describe("CategoryClassificationDrawer", () => {
    // jsdom ignores stacking order, so a menu opened BEHIND the drawer still "works" in a test.
    // Asserting the layers directly is what catches the empty-looking dropdown.
    it.each([
        ["P&L class", "pnl"],
        ["KPI tag", "kpi"],
    ])("opens the %s menu above the drawer", (_label, prefix) => {
        renderDrawer();
        const drawerZ = zIndexOfModal(screen.getByText("N/A"));

        fireEvent.mouseDown(screen.getByLabelText(_label));

        const listbox = screen.getByRole("listbox");
        expect(listbox.getAttribute("aria-labelledby")).toContain(`${prefix}-${row.id}`);
        expect(zIndexOfModal(listbox)).toBeGreaterThan(drawerZ);
    });

    it("lets a category be excluded from all totals", () => {
        const {onChange} = renderDrawer();

        fireEvent.mouseDown(screen.getByLabelText("P&L class"));
        fireEvent.click(within(screen.getByRole("listbox")).getByText(PNL_CLASS_LABELS.EXCLUDED));

        expect(onChange).toHaveBeenCalledWith(row.id, {pnlClass: "EXCLUDED"});
    });
});
