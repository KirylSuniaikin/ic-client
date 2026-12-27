import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { GroupSheet } from "./GroupSheet";
import { useKeetaGroupList, useKeetaGroups } from "../../hooks/useKeetaGroups";
import { useKeetaProductList } from "../../hooks/useKeetaProductList";
import { MenuNoticeProvider } from "../../../menu-editor/context/MenuNoticeContext";
import {
    createKeetaOption,
    deleteKeetaOption,
    fetchKeetaCategories,
    fetchKeetaGroup,
    fetchKeetaGroups,
    fetchKeetaProducts,
    updateKeetaOption,
} from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaGroupDetailTO, KeetaGroupSummaryTO, KeetaOptionTO } from "../../types";
import { makeGroup } from "../../keetaCatalogFixtures.testutil";
import { makeGroupDetail, makeOption } from "../../keetaGroupFixtures.testutil";
import { hintTextOf } from "../../../menu-editor/components/menuHint.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockGroups = jest.mocked(fetchKeetaGroups);
const mockGroup = jest.mocked(fetchKeetaGroup);
const mockCreateOption = jest.mocked(createKeetaOption);
const mockUpdateOption = jest.mocked(updateKeetaOption);
const mockDeleteOption = jest.mocked(deleteKeetaOption);

const SAUCE = makeGroup({ id: 41, code: "grp-41", role: "CUSTOM", name: "Sauce choice", displayName: "Sauce choice", minNumber: 1, maxNumber: 1 });
const EXTRAS = makeGroup({ id: 3, code: "grp-3", role: "EXTRAS_M", displayName: "Extras" });
const BETTER = makeGroup({ id: 9, code: "grp-9", role: "BETTER_TOGETHER", displayName: "Better together" });

const GARLIC = makeOption({ id: 501, groupId: 41, code: "opt-501", sourceKind: null, sourceId: null, name: "Garlic mayo", displayName: "Garlic mayo", keetaPrice: 0.2 });
const RANCH = makeOption({ id: 502, groupId: 41, code: "opt-502", sourceKind: null, sourceId: null, name: "Ranch", displayName: "Ranch", keetaPrice: 0.3 });
const MUSHROOM = makeOption({ id: 90, groupId: 3, code: "opt-90", sourceKind: "EXTRA", name: null, displayName: "Mushrooms", keetaPrice: 0.5 });
const COKE = makeOption({ id: 95, groupId: 9, code: "opt-95", sourceKind: "MENU_ITEM", name: null, displayName: "Coke", keetaPrice: 0.4 });

const DETAILS: Record<number, KeetaGroupDetailTO> = {
    41: makeGroupDetail({ group: SAUCE, options: [GARLIC, RANCH] }),
    3: makeGroupDetail({ group: EXTRAS, options: [MUSHROOM] }),
    9: makeGroupDetail({ group: BETTER, options: [COKE] }),
};

function Harness({ group }: { group: KeetaGroupSummaryTO }): React.JSX.Element {
    const list = useKeetaGroupList();
    const actions = useKeetaGroups(list.reload);
    const products = useKeetaProductList();
    return (
        <MenuNoticeProvider>
            <GroupSheet open group={group} groups={list} products={products} actions={actions} onClose={() => undefined} />
        </MenuNoticeProvider>
    );
}

async function openOption(group: KeetaGroupSummaryTO, optionId: number | null): Promise<void> {
    render(<Harness group={group} />);
    await screen.findByTestId("keeta-group-form");
    fireEvent.click(screen.getByTestId(optionId === null ? "keeta-option-add" : `keeta-option-open-${optionId}`));
    await screen.findByTestId("keeta-option-form");
}

function sheet(): HTMLElement {
    return screen.getByTestId("keeta-option-sheet");
}

function field(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function type(testId: string, value: string): void {
    fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

beforeEach(() => {
    mockGroups.mockResolvedValue([SAUCE, EXTRAS, BETTER]);
    mockGroup.mockImplementation(async id => DETAILS[id]);
    // The sheet reads the products for its related-product field when it opens.
    jest.mocked(fetchKeetaProducts).mockResolvedValue([]);
    jest.mocked(fetchKeetaCategories).mockResolvedValue([]);
});

describe("OptionSheet: a new free option", () => {
    it("opens empty, titled for the group", async () => {
        await openOption(SAUCE, null);

        expect(sheet().textContent).toContain("Add option");
        expect(sheet().textContent).toContain("Sauce choice");
        expect(field("keeta-option-name").value).toBe("");
        expect(field("keeta-option-name-ar").getAttribute("dir")).toBe("rtl");
        expect(field("keeta-option-price").value).toBe("");
        expect(screen.queryByTestId("keeta-option-made-from")).toBeNull();
        expect(screen.queryByTestId("keeta-option-delete")).toBeNull();
        expect(screen.getByTestId("keeta-option-save").textContent).toBe("Create");
    });

    it("shows Required on a blank name at Save and sends nothing", async () => {
        await openOption(SAUCE, null);

        fireEvent.click(screen.getByTestId("keeta-option-save"));

        expect(within(sheet()).getByText("Required")).toBeTruthy();
        expect(mockCreateOption).not.toHaveBeenCalled();
    });

    it("creates it from nothing, re-reads the group and closes", async () => {
        const created = makeOption({ id: 503, groupId: 41, code: "opt-503", sourceKind: null, sourceId: null, name: "Garlic mayo", displayName: "Garlic mayo", keetaPrice: 0.2 });
        mockCreateOption.mockResolvedValue(created);
        await openOption(SAUCE, null);
        mockGroup.mockResolvedValue(makeGroupDetail({ group: SAUCE, options: [GARLIC, RANCH, created] }));

        type("keeta-option-name", "Garlic mayo");
        type("keeta-option-price", "0.20");
        fireEvent.click(screen.getByTestId("keeta-option-save"));

        await waitFor(() => expect(mockCreateOption).toHaveBeenCalledWith(41, { name: "Garlic mayo", nameAr: null, keetaPrice: 0.2, source: null }));
        expect(await screen.findByTestId("keeta-option-row-503")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("keeta-option-sheet")).toBeNull());
    });

    it("shows a 422 on Create word for word, stays open and leaves the group alone", async () => {
        const message = "The group allows at most 1 option(s); remove one first";
        mockCreateOption.mockRejectedValue(new KeetaApiError(message, 422));
        await openOption(SAUCE, null);

        type("keeta-option-name", "Aioli");
        fireEvent.click(screen.getByTestId("keeta-option-save"));

        expect((await screen.findByTestId("keeta-option-error")).textContent).toBe(message);
        expect(screen.getByTestId("keeta-option-form")).toBeTruthy();
        expect(field("keeta-option-name").value).toBe("Aioli");
        expect(mockGroup).toHaveBeenCalledTimes(1);
    });

    it("sends one request for a double click on Create", async () => {
        let answer: (option: KeetaOptionTO) => void = () => undefined;
        mockCreateOption.mockImplementation(() => new Promise(resolve => {
            answer = resolve;
        }));
        await openOption(SAUCE, null);
        type("keeta-option-name", "Dip");

        fireEvent.click(screen.getByTestId("keeta-option-save"));
        fireEvent.click(screen.getByTestId("keeta-option-save"));
        await act(async () => answer(GARLIC));

        expect(mockCreateOption).toHaveBeenCalledTimes(1);
    });
});

describe("OptionSheet: editing an option", () => {
    it("sends a new price", async () => {
        mockUpdateOption.mockResolvedValue({ ...GARLIC, keetaPrice: 0.35 });
        await openOption(SAUCE, 501);
        expect(sheet().textContent).toContain("Edit option");
        expect(field("keeta-option-price").value).toBe("0.2");

        type("keeta-option-price", "0.35");
        fireEvent.click(screen.getByTestId("keeta-option-save"));

        await waitFor(() => expect(mockUpdateOption).toHaveBeenCalledWith(501, { name: "Garlic mayo", nameAr: null, keetaPrice: 0.35 }));
    });

    it("shows a price with three decimals as an error and sends nothing", async () => {
        await openOption(SAUCE, 501);

        type("keeta-option-price", "0.123");
        fireEvent.click(screen.getByTestId("keeta-option-save"));

        expect(within(sheet()).getByText("At most 2 decimals")).toBeTruthy();
        expect(mockUpdateOption).not.toHaveBeenCalled();
    });

    it("shows a refusal word for word and stays open", async () => {
        mockUpdateOption.mockRejectedValue(new KeetaApiError("This change conflicts with another edit; reload and try again", 409));
        await openOption(SAUCE, 501);

        type("keeta-option-name", "Aioli");
        fireEvent.click(screen.getByTestId("keeta-option-save"));

        expect((await screen.findByTestId("keeta-option-error")).textContent).toBe("This change conflicts with another edit; reload and try again");
        expect(screen.getByTestId("keeta-option-form")).toBeTruthy();
    });

    it("closes without a write when nothing changed", async () => {
        await openOption(SAUCE, 501);

        fireEvent.click(screen.getByTestId("keeta-option-save"));

        await waitFor(() => expect(screen.queryByTestId("keeta-option-sheet")).toBeNull());
        expect(mockUpdateOption).not.toHaveBeenCalled();
    });
});

describe("OptionSheet: deleting an option", () => {
    it("keeps the option when the group would break its limits, with the server's words on the confirm", async () => {
        const message = "Removing this option would leave fewer options than the group's minimum (1)";
        mockDeleteOption.mockRejectedValue(new KeetaApiError(message, 409));
        await openOption(SAUCE, 501);

        fireEvent.click(screen.getByTestId("keeta-option-delete"));
        expect(screen.getByTestId("keeta-option-delete-sheet").textContent).toContain(
            "Delete “Garlic mayo”? It leaves the Keeta menu at the next send."
        );
        fireEvent.click(screen.getByTestId("keeta-option-delete-sheet-confirm"));

        expect((await screen.findByTestId("keeta-option-delete-sheet-error")).textContent).toBe(message);
        expect(mockDeleteOption).toHaveBeenCalledWith(501);
        expect(screen.getByTestId("keeta-option-row-501")).toBeTruthy();
    });

    it("re-reads the group after a delete, and the row is gone", async () => {
        mockDeleteOption.mockResolvedValue(undefined);
        await openOption(SAUCE, 501);
        mockGroup.mockResolvedValue(makeGroupDetail({ group: SAUCE, options: [RANCH] }));

        fireEvent.click(screen.getByTestId("keeta-option-delete"));
        fireEvent.click(screen.getByTestId("keeta-option-delete-sheet-confirm"));

        await waitFor(() => expect(screen.queryByTestId("keeta-option-row-501")).toBeNull());
        expect(mockGroup).toHaveBeenCalledTimes(2);
        await waitFor(() => expect(screen.queryByTestId("keeta-option-sheet")).toBeNull());
    });
});

describe("OptionSheet: what the follower owns (K5)", () => {
    it("shows an extra's price read-only and sends the stored price with a rename", async () => {
        mockUpdateOption.mockResolvedValue({ ...MUSHROOM, name: "Mushroom" });
        await openOption(EXTRAS, 90);

        expect(screen.queryByTestId("keeta-option-price")).toBeNull();
        const locked = screen.getByTestId("keeta-option-price-locked");
        expect(locked.textContent).toContain("0.500");
        expect(await hintTextOf("keeta-option-price-locked-hint")).toBe("Follows the menu editor's Keeta price.");
        expect(screen.getByTestId("keeta-option-made-from").textContent).toBe("Made from: Extra. This cannot be changed.");
        expect(await hintTextOf("keeta-option-name-hint")).toBe("Empty keeps the wording taken from the item the option is made from.");

        type("keeta-option-name", "Mushroom");
        fireEvent.click(screen.getByTestId("keeta-option-save"));

        await waitFor(() => expect(mockUpdateOption).toHaveBeenCalledWith(90, { name: "Mushroom", nameAr: null, keetaPrice: 0.5 }));
    });

    it("locks the price of a Better together option", async () => {
        await openOption(BETTER, 95);

        expect(screen.getByTestId("keeta-option-price-locked").textContent).toContain("0.400");
        expect(screen.queryByTestId("keeta-option-price")).toBeNull();
    });

    it("leaves a free option's price editable", async () => {
        await openOption(SAUCE, 501);

        expect(screen.queryByTestId("keeta-option-price-locked")).toBeNull();
        expect(field("keeta-option-price")).toBeTruthy();
    });
});

describe("OptionSheet: presentation", () => {
    afterEach(() => {
        // A leftover stub would flip every later test in this file to the phone layout.
        Reflect.deleteProperty(window, "matchMedia");
    });

    // jsdom implements no matchMedia, so useMediaQuery reads false (desktop) unless stubbed --
    // same convention as ResponsiveSheet.test.tsx.
    function stubMatchMedia(matches: boolean): void {
        Object.defineProperty(window, "matchMedia", {
            writable: true,
            configurable: true,
            value: (query: string) => ({
                matches,
                media: query,
                onchange: null,
                addListener: (): void => {},
                removeListener: (): void => {},
                addEventListener: (): void => {},
                removeEventListener: (): void => {},
                dispatchEvent: (): boolean => false,
            }),
        });
    }

    it("opens as a centred dialog on a wide screen", async () => {
        stubMatchMedia(false);

        await openOption(SAUCE, 501);

        // eslint-disable-next-line testing-library/no-node-access -- only the Dialog or Drawer root class tells the two sheet shapes apart; it has no role or test id
        expect(sheet().closest(".MuiDialog-root")).toBeTruthy();
        // eslint-disable-next-line testing-library/no-node-access -- only the Dialog or Drawer root class tells the two sheet shapes apart; it has no role or test id
        expect(sheet().closest(".MuiDrawer-root")).toBeNull();
    });

    it("slides up as a bottom sheet on a phone, with the same form", async () => {
        stubMatchMedia(true);

        await openOption(SAUCE, 501);

        // eslint-disable-next-line testing-library/no-node-access -- only the Dialog or Drawer root class tells the two sheet shapes apart; it has no role or test id
        expect(sheet().closest(".MuiDrawer-root")).toBeTruthy();
        // eslint-disable-next-line testing-library/no-node-access -- only the Dialog or Drawer root class tells the two sheet shapes apart; it has no role or test id
        expect(sheet().closest(".MuiDialog-root")).toBeNull();
        expect(field("keeta-option-name").value).toBe("Garlic mayo");
        expect(screen.getByTestId("keeta-option-delete")).toBeTruthy();
    });
});
