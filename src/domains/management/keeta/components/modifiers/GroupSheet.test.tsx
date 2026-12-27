import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { GroupSheet } from "./GroupSheet";
import { useKeetaGroupList, useKeetaGroups } from "../../hooks/useKeetaGroups";
import { useKeetaProductList } from "../../hooks/useKeetaProductList";
import { MenuNoticeProvider } from "../../../menu-editor/context/MenuNoticeContext";
import {
    fetchKeetaGroup,
    fetchKeetaGroups,
    reorderKeetaOptions,
    updateKeetaGroup,
} from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaGroupDetailTO, KeetaGroupSummaryTO } from "../../types";
import { makeGroup } from "../../keetaCatalogFixtures.testutil";
import { makeGroupDetail, makeOption } from "../../keetaGroupFixtures.testutil";
import { hintTextOf } from "../../../menu-editor/components/menuHint.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockGroups = jest.mocked(fetchKeetaGroups);
const mockGroup = jest.mocked(fetchKeetaGroup);
const mockUpdateGroup = jest.mocked(updateKeetaGroup);
const mockReorder = jest.mocked(reorderKeetaOptions);

const SAUCE = makeGroup({
    id: 41,
    code: "grp-41",
    role: "CUSTOM",
    name: "Sauce choice",
    nameAr: "اختيار الصوص",
    displayName: "Sauce choice",
    displayNameAr: "اختيار الصوص",
    minNumber: 1,
    maxNumber: 1,
    optionCount: 2,
});
const EXTRAS = makeGroup({ id: 3, code: "grp-3", role: "EXTRAS_M", name: "Extras", displayName: "Extras", minNumber: 0, maxNumber: null });
const REMOVE = makeGroup({ id: 7, code: "grp-7", role: "REMOVE", displayName: "Remove toppings" });

const GARLIC = makeOption({ id: 501, groupId: 41, code: "opt-501", sourceKind: null, sourceId: null, name: "Garlic mayo", displayName: "Garlic mayo", displayNameAr: "مايونيز بالثوم", keetaPrice: 0.2 });
const RANCH = makeOption({ id: 502, groupId: 41, code: "opt-502", sourceKind: null, sourceId: null, name: "Ranch", displayName: "Ranch", keetaPrice: null });
const DETAILS: Record<number, KeetaGroupDetailTO> = {
    41: makeGroupDetail({ group: SAUCE, options: [GARLIC, RANCH] }),
    3: makeGroupDetail({ group: EXTRAS, options: [makeOption({ id: 90, groupId: 3 })] }),
    7: makeGroupDetail({
        group: REMOVE,
        options: [
            makeOption({ id: 70, groupId: 7, sourceKind: "COMPONENT", displayName: "No onions" }),
            makeOption({ id: 71, groupId: 7, sourceKind: "COMPONENT", displayName: "No olives" }),
        ],
    }),
};

function Harness({ group, onClose }: { group: KeetaGroupSummaryTO; onClose: () => void }): React.JSX.Element {
    const list = useKeetaGroupList();
    const actions = useKeetaGroups(list.reload);
    const products = useKeetaProductList();
    return (
        <MenuNoticeProvider>
            <GroupSheet open group={group} groups={list} products={products} actions={actions} onClose={onClose} />
        </MenuNoticeProvider>
    );
}

// No @types/jest: the spy's type is inferred from jest.fn, never written out.
const makeOnClose = () => jest.fn<void, []>();

async function openSheet(group: KeetaGroupSummaryTO): Promise<{ onClose: ReturnType<typeof makeOnClose> }> {
    const onClose = makeOnClose();
    render(<Harness group={group} onClose={onClose} />);
    await screen.findByTestId("keeta-group-form");
    return { onClose };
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
    mockGroups.mockResolvedValue([SAUCE, EXTRAS, REMOVE]);
    mockGroup.mockImplementation(async id => DETAILS[id]);
});

describe("GroupSheet: reading the group", () => {
    it("shows the loader, then the group's stored values", async () => {
        const onClose = jest.fn<void, []>();
        render(<Harness group={SAUCE} onClose={onClose} />);

        expect(screen.getByTestId("keeta-group-loading")).toBeTruthy();
        await screen.findByTestId("keeta-group-form");
        expect(mockGroup).toHaveBeenCalledWith(41);
        expect(screen.getByTestId("keeta-group-sheet").textContent).toContain("Edit choice group");
        expect(field("keeta-group-name").value).toBe("Sauce choice");
        expect(field("keeta-group-name-ar").getAttribute("dir")).toBe("rtl");
        expect(field("keeta-group-min").value).toBe("1");
        expect(field("keeta-group-max").value).toBe("1");
        expect(field("keeta-group-repeatable").checked).toBe(false);
        expect(screen.getByTestId("keeta-group-save").textContent).toBe("Save");
    });

    it("says why the group cannot be read", async () => {
        mockGroup.mockRejectedValue(new KeetaApiError("Choice group 41 not found", 404));
        render(<Harness group={SAUCE} onClose={jest.fn<void, []>()} />);

        expect((await screen.findByTestId("keeta-group-load-error")).textContent).toBe("Could not load the choice group: Choice group 41 not found");
    });
});

describe("GroupSheet: editing", () => {
    it("sends a blank name of a seeded group as null, so it falls back to its standard wording, and closes", async () => {
        mockUpdateGroup.mockResolvedValue(DETAILS[3]);
        const { onClose } = await openSheet(EXTRAS);
        expect(await hintTextOf("keeta-group-name-hint")).toBe("Empty keeps the standard wording for this group.");

        type("keeta-group-name", "");
        fireEvent.click(screen.getByTestId("keeta-group-save"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdateGroup).toHaveBeenCalledWith(3, { name: null, nameAr: null, minNumber: 0, maxNumber: null, repeatable: 0 });
    });

    it("renames a seeded group in both languages and keeps its limits", async () => {
        mockUpdateGroup.mockResolvedValue(DETAILS[3]);
        const { onClose } = await openSheet(EXTRAS);

        type("keeta-group-name", "More toppings");
        type("keeta-group-name-ar", "إضافات أكثر");
        fireEvent.click(screen.getByTestId("keeta-group-save"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdateGroup).toHaveBeenCalledWith(3, { name: "More toppings", nameAr: "إضافات أكثر", minNumber: 0, maxNumber: null, repeatable: 0 });
    });

    it("shows a 422 word for word and stays open", async () => {
        const message = "The minimum (2) cannot be more than the number of options in the group (1)";
        mockUpdateGroup.mockRejectedValue(new KeetaApiError(message, 422));
        const { onClose } = await openSheet(SAUCE);

        type("keeta-group-min", "2");
        fireEvent.click(screen.getByTestId("keeta-group-save"));

        expect((await screen.findByTestId("keeta-group-error")).textContent).toBe(message);
        expect(mockUpdateGroup).toHaveBeenCalledWith(41, { name: "Sauce choice", nameAr: "اختيار الصوص", minNumber: 2, maxNumber: 1, repeatable: 0 });
        expect(onClose).not.toHaveBeenCalled();
        expect((screen.getByTestId("keeta-group-save") as HTMLButtonElement).disabled).toBe(false);
    });

    it("shows a malformed minimum and maximum under their fields and sends nothing", async () => {
        await openSheet(SAUCE);

        type("keeta-group-min", "-1");
        type("keeta-group-max", "0");
        fireEvent.click(screen.getByTestId("keeta-group-save"));

        expect(screen.getByText("Enter a whole number, 0 or more.")).toBeTruthy();
        expect(screen.getByText("Enter a whole number, 1 or more, or leave it empty.")).toBeTruthy();
        expect(mockUpdateGroup).not.toHaveBeenCalled();
    });

    it("sends the repeatable switch as 1", async () => {
        mockUpdateGroup.mockResolvedValue(DETAILS[41]);
        await openSheet(SAUCE);

        fireEvent.click(screen.getByTestId("keeta-group-repeatable"));
        fireEvent.click(screen.getByTestId("keeta-group-save"));

        await waitFor(() => expect(mockUpdateGroup).toHaveBeenCalledWith(41, expect.objectContaining({ repeatable: 1 })));
    });
});

describe("GroupSheet: what a seeded group cannot do (K3)", () => {
    it("offers no Delete and says why", async () => {
        await openSheet(EXTRAS);

        expect(screen.queryByTestId("keeta-group-delete")).toBeNull();
        expect(await hintTextOf("keeta-group-locked")).toBe(
            "This group is built from your menu, so it cannot be deleted here. Its names and limits can be changed."
        );
    });

    it("offers Delete on a custom group and no lock box", async () => {
        await openSheet(SAUCE);

        expect(screen.getByTestId("keeta-group-delete").textContent).toBe("Delete");
        expect(screen.queryByTestId("keeta-group-locked")).toBeNull();
    });
});

describe("GroupSheet: the options", () => {
    it("lists the options in order, each with its code, price and source", async () => {
        await openSheet(SAUCE);

        const rows = screen.getAllByTestId(/^keeta-option-row-\d+$/).map(row => row.getAttribute("data-testid"));
        expect(rows).toEqual(["keeta-option-row-501", "keeta-option-row-502"]);
        expect(screen.getByTestId("keeta-option-code-501").textContent).toBe("opt-501");
        expect(screen.getByTestId("keeta-option-price-501").textContent).toBe("BD 0.200");
        expect(screen.getByTestId("keeta-option-source-501").textContent).toBe("Keeta-only option");
        expect(screen.getByTestId("keeta-option-no-price-502").textContent).toBe("No Keeta price");
        expect(screen.queryByTestId("keeta-group-empty-required")).toBeNull();
        expect(screen.queryByTestId("keeta-options-reorder-locked")).toBeNull();
    });

    it("sends a keyboard move as the new order", async () => {
        mockReorder.mockResolvedValue([RANCH, GARLIC]);
        await openSheet(SAUCE);

        fireEvent.keyDown(screen.getByTestId("keeta-option-501-handle"), { key: "ArrowDown" });

        await waitFor(() => expect(mockReorder).toHaveBeenCalledWith(41, [502, 501]));
        await waitFor(() =>
            expect(screen.getAllByTestId(/^keeta-option-row-\d+$/).map(row => row.getAttribute("data-testid"))).toEqual([
                "keeta-option-row-502",
                "keeta-option-row-501",
            ])
        );
    });

    it("shows a stale-list refusal, reads the group again and puts the rows back", async () => {
        mockReorder.mockRejectedValue(new KeetaApiError("The list is out of date; reload and try again", 409));
        await openSheet(SAUCE);

        fireEvent.keyDown(screen.getByTestId("keeta-option-501-handle"), { key: "ArrowDown" });

        expect((await screen.findByTestId("keeta-options-error")).textContent).toBe("The list is out of date; reload and try again");
        expect(mockGroup).toHaveBeenCalledTimes(2);
        expect(screen.getAllByTestId(/^keeta-option-row-\d+$/).map(row => row.getAttribute("data-testid"))).toEqual([
            "keeta-option-row-501",
            "keeta-option-row-502",
        ]);
    });

    it("locks the order of an ingredient-removal group (K5): no handles, and says why", async () => {
        await openSheet(REMOVE);

        expect(await hintTextOf("keeta-options-reorder-locked")).toBe(
            "The order of ingredient-removal options follows the menu editor."
        );
        expect(screen.queryByTestId("keeta-option-70-handle")).toBeNull();
        expect(screen.queryByTestId("keeta-option-71-handle")).toBeNull();
        expect(screen.getByTestId("keeta-option-row-70")).toBeTruthy();
    });

    it("wraps a long Arabic option name inside its row", async () => {
        const longAr = "صلصة الثوم المحضرة يوميًا بزيت الزيتون والليمون الطازج ".repeat(4).trim();
        mockGroup.mockResolvedValue(makeGroupDetail({ group: SAUCE, options: [{ ...GARLIC, displayNameAr: longAr }, RANCH] }));
        await openSheet(SAUCE);

        const nameAr = within(screen.getByTestId("keeta-option-row-501")).getByText(longAr);
        expect(nameAr.getAttribute("dir")).toBe("rtl");
        expect(window.getComputedStyle(nameAr).wordBreak).toBe("break-word");
        expect(window.getComputedStyle(screen.getByTestId("keeta-option-open-501")).minWidth).toBe("0");
    });

    it("warns that a required group with no options will fail Check", async () => {
        mockGroup.mockResolvedValue(makeGroupDetail({ group: SAUCE, options: [] }));
        await openSheet(SAUCE);

        expect(screen.getByTestId("keeta-group-empty-required")).toBeTruthy();
        expect(screen.getByTestId("keeta-options-empty").textContent).toBe("This group has no options yet.");
    });
});

describe("GroupSheet: presentation", () => {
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

        await openSheet(SAUCE);

        // eslint-disable-next-line testing-library/no-node-access -- only the Dialog or Drawer root class tells the two sheet shapes apart; it has no role or test id
        expect(document.querySelector(".MuiDialog-root")).toBeTruthy();
        // eslint-disable-next-line testing-library/no-node-access -- only the Dialog or Drawer root class tells the two sheet shapes apart; it has no role or test id
        expect(document.querySelector(".MuiDrawer-root")).toBeNull();
    });

    it("slides up as a bottom sheet on a phone, with the same form", async () => {
        stubMatchMedia(true);

        await openSheet(SAUCE);

        // eslint-disable-next-line testing-library/no-node-access -- only the Dialog or Drawer root class tells the two sheet shapes apart; it has no role or test id
        expect(document.querySelector(".MuiDrawer-root")).toBeTruthy();
        // eslint-disable-next-line testing-library/no-node-access -- only the Dialog or Drawer root class tells the two sheet shapes apart; it has no role or test id
        expect(document.querySelector(".MuiDialog-root")).toBeNull();
        expect(field("keeta-group-name").value).toBe("Sauce choice");
        expect(screen.getByTestId("keeta-group-save")).toBeTruthy();
    });
});
