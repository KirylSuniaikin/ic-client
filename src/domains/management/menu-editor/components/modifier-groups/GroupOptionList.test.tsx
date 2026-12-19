import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import "../../../../../shared/i18n";

import { MenuAdminApiError } from "../../types";
import { makeModifierOption, onePrice, perSizePrices } from "../../modifierGroupFixtures.testutil";
import { dragBy, installPointerEvents, mockBoxes, stubPointerCapture } from "../../../_shared/sortableDrag.testutil";
import { GroupOptionList, priceSummary } from "./GroupOptionList";

installPointerEvents();

const RANCH = makeModifierOption({ id: 601, name: "Ranch", position: 10, isDefault: true });
const BBQ = makeModifierOption({ id: 602, name: "BBQ", nameAr: "باربكيو", position: 20, prices: perSizePrices({ S: 0.3, M: 0.4, L: 0.5 }) });
const GARLIC = makeModifierOption({ id: 603, name: "Garlic", position: 30 });
const OLD = makeModifierOption({ id: 609, name: "Old mayo", position: 40, archived: true });

const PITCH = 60;
const BOXES = {
    "modifier-group-option-601": { top: 0, height: 50 },
    "modifier-group-option-602": { top: PITCH, height: 50 },
    "modifier-group-option-603": { top: 2 * PITCH, height: 50 },
};

interface Props {
    options?: React.ComponentProps<typeof GroupOptionList>["options"];
    removeGroup?: boolean;
    locked?: boolean;
    disabled?: boolean;
    onReorder?: (ids: number[]) => Promise<void>;
}

function renderList({ options = [RANCH, BBQ, GARLIC, OLD], removeGroup = false, locked = false, disabled = false, onReorder }: Props = {}) {
    const reorder = onReorder ?? jest.fn<Promise<void>, [number[]]>().mockResolvedValue(undefined);
    render(<GroupOptionList options={options} removeGroup={removeGroup} locked={locked} disabled={disabled} onReorder={reorder} />);
    return reorder;
}

function handle(id: number): HTMLButtonElement {
    const element = screen.getByTestId(`modifier-group-option-handle-${id}`);
    if (!(element instanceof HTMLButtonElement)) throw new Error("not a button");
    return element;
}

function order(): string[] {
    return screen.getAllByTestId(/^modifier-group-option-\d+$/).map(row => row.getAttribute("data-testid")?.replace("modifier-group-option-", "") ?? "");
}

beforeEach(() => {
    stubPointerCapture();
    mockBoxes(BOXES);
});

describe("priceSummary", () => {
    it("words one price and a price per size", () => {
        expect(priceSummary(onePrice(0.5))).toBe("0.500");
        expect(priceSummary(perSizePrices({ S: 0.3, M: 0.4, L: 0.5 }))).toBe("S 0.300 · M 0.400 · L 0.500");
    });
});

describe("GroupOptionList", () => {
    it("lists live options in order, then archived ones, with handles on live rows only", () => {
        renderList();

        expect(order()).toEqual(["601", "602", "603", "609"]);
        expect(handle(601)).toBeTruthy();
        expect(screen.queryByTestId("modifier-group-option-handle-609")).toBeNull();
    });

    it("shows the price, the Arabic name, the Default chip and the Archived chip", () => {
        renderList();

        expect(screen.getByTestId("modifier-group-option-price-602").textContent).toBe("S 0.300 · M 0.400 · L 0.500");
        expect(screen.getByText("باربكيو").getAttribute("dir")).toBe("rtl");
        expect(screen.getByTestId("modifier-group-option-default-601").textContent).toBe("Default");
        expect(screen.queryByTestId("modifier-group-option-default-602")).toBeNull();
        expect(screen.getByTestId("modifier-group-option-archived-609").textContent).toBe("Archived");
    });

    it("sends exactly the live ids after a drag", async () => {
        const reorder = renderList();

        dragBy(handle(601), 25, 25 + PITCH);

        await waitFor(() => expect(reorder).toHaveBeenCalledWith([602, 601, 603]));
        expect(reorder).toHaveBeenCalledTimes(1);
    });

    it("shows the refusal and puts the order back when the reorder is refused", async () => {
        renderList({ onReorder: () => Promise.reject(new MenuAdminApiError(409, "STALE_LIST", "The list changed")) });

        dragBy(handle(601), 25, 25 + PITCH);

        expect((await screen.findByTestId("modifier-group-options-error")).textContent).toBe("The list changed");
        await waitFor(() => expect(order()).toEqual(["601", "602", "603", "609"]));
    });

    it("replaces the list with a note on a REMOVE group", () => {
        renderList({ options: [], removeGroup: true, locked: true });

        expect(screen.getByTestId("modifier-group-options-remove-note").textContent).toContain("ingredients");
        expect(screen.queryByTestId("modifier-group-options-empty")).toBeNull();
        expect(screen.queryByTestId("modifier-group-add-option")).toBeNull();
    });

    it("hides Add option and the handles when the options are locked", () => {
        renderList({ locked: true });

        expect(screen.queryByTestId("modifier-group-add-option")).toBeNull();
        expect(screen.queryByTestId("modifier-group-option-handle-601")).toBeNull();
        expect(order()).toEqual(["601", "602", "603", "609"]);
    });

    it("offers an Add option button that does nothing yet, and an empty text without options", () => {
        renderList({ options: [] });

        expect(screen.getByTestId("modifier-group-options-empty").textContent).toBe("No options yet.");
        expect(screen.getByTestId("modifier-group-add-option").hasAttribute("disabled")).toBe(true);
    });
});
