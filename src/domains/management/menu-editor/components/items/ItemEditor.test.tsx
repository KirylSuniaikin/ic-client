import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { ItemEditor } from "./ItemEditor";
import { ItemModifiersSheet } from "../modifier-groups/ItemModifiersSheet";
import { useModifierGroupsFeature } from "../../../_shared/hooks/useModifierGroupsFeature";
import type { ItemWriteKind } from "../../hooks/useItemForm";
import { IngredientStoreProvider } from "../../context/IngredientStoreContext";
import { MenuNoticeProvider } from "../../context/MenuNoticeContext";
import { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { ManagementBranchScopeProvider } from "../../../_shared/context/ManagementBranchScope";
import {
    archiveMenuItem,
    createIngredient,
    createMenuItem,
    fetchIngredients,
    fetchMenuItem,
    previewMenuCost,
    restoreMenuItem,
    updateIngredient,
    updateMenuItem,
    uploadMenuPhoto,
} from "../../../../../shared/api/menuAdmin";
import { fetchProducts } from "../../../../../shared/api/management";
import { fetchKeetaGroups, fetchKeetaItemAvailableTime, fetchKeetaProduct } from "../../../../../shared/api/keeta";
import { makeItemAvailableTime, makeProduct } from "../../../keeta/keetaCatalogFixtures.testutil";
import { createModifierGroup, fetchModifierGroups, fetchModifierTargets } from "../../../../../shared/api/modifierGroups";
import { CONVERTED_GROUPS, makeModifierGroup, makeModifierGroupSummary, makeModifierTargets } from "../../modifierGroupFixtures.testutil";
import { MenuAdminApiError } from "../../types";
import type { CostPreviewRequest, IngredientRequest, IngredientTO, ItemGroupSaveRequest, MenuItemGroupTO } from "../../types";
import type { IBranch } from "../../../inventory/types";
import type { SizeKey } from "../../utils/menuRules";
import { OWN_MENU_PHOTO_PATH } from "../../../../../shared/utils/imageMap";
import {
    BUILT_IN_CATEGORIES,
    makeBranchVisibility,
    makeCategory,
    makeCostLine,
    makeCostSummary,
    makeGroup,
    makeIngredient,
    makeMenuPhoto,
    makeRecipeLine,
    makeSizeDetail,
} from "../../menuEditorFixtures.testutil";
import { hintTextOf } from "../menuHint.testutil";

jest.mock("../../../../../shared/api/menuAdmin");
// The ingredient sheet, opened from the recipe, reads the inventory products.
jest.mock("../../../../../shared/api/management");
// The Keeta selling time card reads its value when an existing item opens.
jest.mock("../../../../../shared/api/keeta");
// The sheet has its own tests; here only the entry is checked.
jest.mock("../../../../../shared/api/modifierGroups");
jest.mock("../modifier-groups/ItemModifiersSheet");
jest.mock("../../../_shared/hooks/useModifierGroupsFeature");

const mockFeature = jest.mocked(useModifierGroupsFeature);

const mockFetchItem = jest.mocked(fetchMenuItem);
const mockCreate = jest.mocked(createMenuItem);
const mockUpdate = jest.mocked(updateMenuItem);
const mockArchive = jest.mocked(archiveMenuItem);
const mockRestore = jest.mocked(restoreMenuItem);
const mockUpload = jest.mocked(uploadMenuPhoto);
const mockFetchIngredients = jest.mocked(fetchIngredients);
const mockPreview = jest.mocked(previewMenuCost);
const mockCreateIngredient = jest.mocked(createIngredient);
const mockUpdateIngredient = jest.mocked(updateIngredient);
const mockFetchProducts = jest.mocked(fetchProducts);

// The ingredients the owner can build a recipe from, as the store lists them (by name).
const MOZZARELLA = makeIngredient({ id: 7, name: "Mozzarella", defaultDeletable: false });
const PEPPERONI_INGREDIENT = makeIngredient({ id: 8, name: "Pepperoni", defaultDeletable: true });
const OLIVES = makeIngredient({ id: 9, name: "Olives", unit: "PIECES", label: "Black olives", defaultDeletable: true });
const INGREDIENT_LIST = [MOZZARELLA, OLIVES, PEPPERONI_INGREDIENT];

const OWN_PHOTO = `https://api.example.com${OWN_MENU_PHOTO_PATH}12.jpg`;
const UPLOADED_URL = `https://api.example.com${OWN_MENU_PHOTO_PATH}41.jpg`;
const LEGACY_LINK = "https://i.postimg.cc/abc123/old-photo.jpg";

function branch(id: string, name: string): IBranch {
    return { id, externalId: id, branchNo: 1, branchName: name, locale: "en", latitude: null, longitude: null };
}
const SCOPE_BRANCHES = [branch("branch-a", "Al Hidd"), branch("branch-b", "Riffa")];

const PEPPERONI = makeGroup();
const LOCKED = makeGroup({ groupId: 12, name: "Margherita", nameLocked: true, archivable: false });
const ARCHIVED = makeGroup({ groupId: 13, archived: true, visibleBranchIds: [] });
const COMBO = makeGroup({ groupId: 14, category: "Combo Deals", name: "Pizza Combo", nameLocked: true, archivable: false });
const SIDES = makeGroup({
    groupId: 30,
    category: "Sides",
    name: "Cheesy Garlic Baguette",
    nameAr: "باغيت بالجبن والثوم",
    description: "Garlic butter and mozzarella",
    descriptionAr: null,
    bestSeller: false,
    sizes: [
        makeSizeDetail({
            menuItemId: 301,
            size: null,
            price: 1.7,
            keetaPrice: 1.9,
            recipe: [makeRecipeLine({ componentId: 7, amount: 120, deletable: false, showToCustomer: true, position: 1 })],
        }),
    ],
    visibleBranchIds: ["branch-a"],
});

/** What the server answers to the create of the Truffle Pizza the tests type in. */
const CREATED = makeGroup({
    groupId: 77,
    name: "Truffle Pizza",
    nameAr: "بيتزا ترافل",
    description: null,
    bestSeller: true,
    position: 9,
    visibleBranchIds: [],
    sizes: [
        makeSizeDetail({ menuItemId: 771, size: "S", price: 3.5, keetaPrice: 3.9, recipe: [] }),
        makeSizeDetail({ menuItemId: 772, size: "M", price: 4.5, keetaPrice: 4.95, recipe: [] }),
        makeSizeDetail({ menuItemId: 773, size: "L", price: 5.5, keetaPrice: 5.99, recipe: [] }),
    ],
    branches: [
        makeBranchVisibility({ branchId: "branch-a", branchName: "Al Hidd", visible: false }),
        makeBranchVisibility({ branchId: "branch-b", branchName: "Riffa", visible: false }),
    ],
    warnings: [],
});

/** GET /categories: the 8 built-ins, then the custom "Wraps" (S/M/L, removable) and "Bowls" (one size, no removal). */
const CATEGORIES = [
    ...BUILT_IN_CATEGORIES,
    makeCategory(),
    makeCategory({ id: 10, category: "Bowls", nameAr: null, position: 100, sizes: "ONE", removableShown: false }),
];

const WRAP = makeGroup({
    groupId: 40,
    category: "Wraps",
    name: "Chicken Wrap",
    sizes: [
        makeSizeDetail({ menuItemId: 401, size: "S", price: 2, keetaPrice: 2.2, recipe: [] }),
        makeSizeDetail({ menuItemId: 402, size: "M", price: 2.5, keetaPrice: 2.75, recipe: [] }),
        makeSizeDetail({ menuItemId: 403, size: "L", price: 3, keetaPrice: 3.3, recipe: [] }),
    ],
});

interface RenderOptions {
    groupId?: number | null;
    initialCategory?: string;
    open?: boolean;
}

// Stands in for ItemsSection, which closes the editor once a write has gone through.
function Editor({ options, onSaved, onClose }: { options: RenderOptions; onSaved: (group: MenuItemGroupTO, kind: ItemWriteKind) => void; onClose: () => void }): React.JSX.Element {
    const [written, setWritten] = React.useState(false);
    return (
        <ManagementBranchScopeProvider branches={SCOPE_BRANCHES} homeBranch={SCOPE_BRANCHES[0]}>
            <IngredientStoreProvider>
                <MenuNoticeProvider>
                    <ItemEditor
                        open={(options.open ?? true) && !written}
                        groupId={options.groupId ?? null}
                        initialCategory={options.initialCategory ?? "Pizzas"}
                        categories={CATEGORIES}
                        onSaved={(group, kind) => {
                            onSaved(group, kind);
                            setWritten(true);
                        }}
                        onClose={onClose}
                    />
                </MenuNoticeProvider>
            </IngredientStoreProvider>
        </ManagementBranchScopeProvider>
    );
}

function renderEditor(options: RenderOptions = {}) {
    const onSaved = jest.fn<void, [MenuItemGroupTO, ItemWriteKind]>();
    const onClose = jest.fn<void, []>();
    const view = render(<Editor options={options} onSaved={onSaved} onClose={onClose} />);
    const rerenderWith = (next: RenderOptions): void => view.rerender(<Editor options={next} onSaved={onSaved} onClose={onClose} />);
    return { onSaved, onClose, rerenderWith };
}

async function renderLoaded(groupId: number): Promise<ReturnType<typeof renderEditor>> {
    const view = renderEditor({ groupId });
    await screen.findByTestId("menu-item-name");
    return view;
}

function field(testId: string): HTMLInputElement | HTMLTextAreaElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement) && !(element instanceof HTMLTextAreaElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function switchOf(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function change(testId: string, value: string): void {
    fireEvent.change(field(testId), { target: { value } });
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

function click(testId: string): void {
    fireEvent.click(screen.getByTestId(testId));
}

/** The helper text a field points to with aria-describedby (MUI links the two); empty when it has none. */
function helperTextOf(testId: string): string {
    const describedBy = field(testId).getAttribute("aria-describedby");
    if (describedBy === null) return "";
    return screen.getByText(/./, { selector: `[id="${describedBy}"]` }).textContent ?? "";
}

function submitButton(): HTMLElement {
    return screen.getByTestId("menu-item-submit");
}

function selectOf(testId: string): HTMLElement {
    return within(screen.getByTestId(testId)).getByRole("combobox");
}

function chooseCategory(label: string): void {
    fireEvent.mouseDown(selectOf("menu-item-category"));
    fireEvent.click(screen.getByRole("option", { name: label }));
}

function fillNewPizza(): void {
    change("menu-item-name", "  Truffle   Pizza ");
    change("menu-item-name-ar", " بيتزا ترافل ");
    change("menu-item-price-S", "3,5");
    change("menu-item-keeta-S", "3.9");
    change("menu-item-price-M", "4.5");
    change("menu-item-keeta-M", "4.950");
    change("menu-item-price-L", "5.5");
    change("menu-item-keeta-L", "5.99");
}

async function expectClosed(): Promise<void> {
    await waitFor(() => expect(screen.queryByTestId("menu-item-name")).toBeNull());
}

function chooseFile(file: File): void {
    fireEvent.change(screen.getByTestId("menu-item-photo-input"), { target: { files: [file] } });
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (failure: unknown) => void } {
    let resolve: (value: T) => void = () => undefined;
    let reject: (failure: unknown) => void = () => undefined;
    const promise = new Promise<T>((settle, fail) => {
        resolve = settle;
        reject = fail;
    });
    return { promise, resolve, reject };
}

const GROUPS = [PEPPERONI, LOCKED, ARCHIVED, COMBO, SIDES, WRAP];

beforeEach(() => {
    mockFeature.mockReturnValue({ loading: false, enabled: false });
    jest.mocked(ItemModifiersSheet).mockImplementation(({ open, itemGroupId, onClose }) =>
        open ? (
            <div data-testid="stub-item-modifier-groups" data-item={itemGroupId}>
                <button type="button" data-testid="stub-item-modifier-groups-close" onClick={onClose} />
            </div>
        ) : (
            <></>
        ),
    );
    window.localStorage.clear();
    mockFetchItem.mockImplementation(async groupId => GROUPS.find(group => group.groupId === groupId) ?? PEPPERONI);
    mockCreate.mockResolvedValue(CREATED);
    mockUpdate.mockImplementation(async (groupId, request) => makeGroup({ groupId, name: request.name }));
    mockArchive.mockImplementation(async groupId => makeGroup({ groupId, archived: true, visibleBranchIds: [] }));
    mockRestore.mockImplementation(async groupId => makeGroup({ groupId, archived: false, visibleBranchIds: [] }));
    mockUpload.mockResolvedValue(makeMenuPhoto({ id: 41, url: UPLOADED_URL }));
    // The recipe asks for the ingredient list as soon as the editor opens. It never answers unless a test lists the
    // ingredients (`listIngredients`), so a test that does not look at the list has no late update to wrap in act.
    mockFetchIngredients.mockReturnValue(new Promise(() => undefined));
    mockPreview.mockResolvedValue({ sizes: [{ key: "S", lines: [makeCostLine()], summary: makeCostSummary() }] });
    mockFetchProducts.mockResolvedValue([]);
    jest.mocked(fetchKeetaItemAvailableTime).mockResolvedValue(makeItemAvailableTime());
    // The editor reads the item's Keeta products (one per size) and the choice groups for its Channels and Modifiers cards.
    jest.mocked(fetchKeetaProduct).mockImplementation(async id => makeProduct({ id, menuItemId: null, groups: [] }));
    jest.mocked(fetchKeetaGroups).mockResolvedValue([]);
});

describe("ItemEditor: the shell", () => {
    it("is a full-screen dialog with a top bar titled New item, a Back button and a footer", () => {
        renderEditor();

        expect(screen.getByTestId("menu-item-editor")).toBeTruthy();
        expect(screen.getByRole("heading", { level: 6 }).textContent).toBe("New item");
        expect(screen.getByRole("button", { name: "back" })).toBeTruthy();
        expect(screen.getByTestId("menu-item-footer")).toBeTruthy();
    });

    it("renders nothing while it is not open", () => {
        renderEditor({ open: false });

        expect(screen.queryByTestId("menu-item-editor")).toBeNull();
        expect(mockFetchItem).not.toHaveBeenCalled();
    });

    it("puts Photo, Basics, Channels & prices, Modifiers and Recipe in the left column, and Cost and Branches in the right", () => {
        renderEditor();

        const left = screen.getByTestId("menu-item-column-left");
        const right = screen.getByTestId("menu-item-column-right");
        expect(within(left).getByTestId("menu-item-basics")).toBeTruthy();
        expect(within(left).getByTestId("menu-item-channels")).toBeTruthy();
        expect(within(left).getByTestId("menu-item-modifiers")).toBeTruthy();
        expect(within(left).getByTestId("menu-item-photo-card")).toBeTruthy();
        expect(within(left).getByTestId("menu-recipe")).toBeTruthy();
        expect(within(right).getByTestId("menu-cost")).toBeTruthy();
        expect(within(right).getByTestId("menu-item-branches")).toBeTruthy();
    });

    it("titles its cards", () => {
        renderEditor();

        expect(screen.getAllByRole("heading", { level: 2 }).map(heading => heading.textContent)).toEqual([
            "Photo",
            "Basics",
            "Channels & prices",
            "Modifiers",
            "Recipe",
            "Cost",
            "Branches",
        ]);
    });

    it("ends the left column with the Recipe and starts the right one with the Cost", () => {
        renderEditor();

        const left = within(screen.getByTestId("menu-item-column-left")).getAllByRole("heading", { level: 2 });
        const right = within(screen.getByTestId("menu-item-column-right")).getAllByRole("heading", { level: 2 });
        expect(left[left.length - 1].textContent).toBe("Recipe");
        expect(right[0].textContent).toBe("Cost");
    });

    it("stacks the left column before the right one, which is the order of a phone", () => {
        renderEditor();

        const left = screen.getByTestId("menu-item-column-left");
        const right = screen.getByTestId("menu-item-column-right");

        expect(left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("puts Archive after Branches in the right column of an item that can be archived", async () => {
        await renderLoaded(10);

        expect(screen.getAllByRole("heading", { level: 2 }).map(heading => heading.textContent)).toEqual([
            "Photo",
            "Basics",
            "Channels & prices",
            "Modifiers",
            "Recipe",
            "Cost",
            "Branches",
            "Archive",
        ]);
        expect(within(screen.getByTestId("menu-item-column-right")).getByTestId("menu-item-archive-card")).toBeTruthy();
    });

    it("holds its cards as plain cards: nothing to fold and nothing remembered", async () => {
        await renderLoaded(10);

        for (const card of ["menu-item-basics", "menu-item-channels", "menu-item-modifiers", "menu-item-photo-card", "menu-recipe", "menu-cost", "menu-item-branches", "menu-item-archive-card"]) {
            expect(screen.getByTestId(card)).toBeTruthy();
            expect(screen.queryByTestId(`${card}-toggle`)).toBeNull();
        }
        expect(window.localStorage.length).toBe(0);
    });

    it("starts each opening from a fresh form", async () => {
        const { rerenderWith } = renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");
        change("menu-item-name", "Pepperoni X");
        expect(field("menu-item-name").value).toBe("Pepperoni X");

        rerenderWith({ groupId: 10, open: false });
        await waitFor(() => expect(screen.queryByTestId("menu-item-editor")).toBeNull());
        rerenderWith({ groupId: 10, open: true });

        await screen.findByTestId("menu-item-name");
        expect(field("menu-item-name").value).toBe("Pepperoni");
    });
});

describe("ItemEditor: reading a stored item", () => {
    it("shows a spinner while the item is read, and the item's name in the top bar once it is", async () => {
        const pending = deferred<MenuItemGroupTO>();
        mockFetchItem.mockReturnValue(pending.promise);
        renderEditor({ groupId: 10 });

        expect(screen.getByTestId("menu-item-loading")).toBeTruthy();
        expect(screen.getByRole("heading", { level: 6 }).textContent).toBe("Edit item");
        expect(screen.queryByTestId("menu-item-name")).toBeNull();
        expect(screen.queryByTestId("menu-item-submit")).toBeNull();
        await act(async () => {
            pending.resolve(PEPPERONI);
            await pending.promise;
        });

        expect(screen.queryByTestId("menu-item-loading")).toBeNull();
        expect(screen.getByRole("heading", { level: 6 }).textContent).toBe("Pepperoni");
        expect(field("menu-item-name").value).toBe("Pepperoni");
    });

    it("shows a failed read with a Retry that reads again and then shows the form", async () => {
        mockFetchItem.mockRejectedValueOnce(new MenuAdminApiError(404, null, "No such item"));
        renderEditor({ groupId: 10 });

        const alert = await screen.findByTestId("menu-item-load-error");
        expect(alert.textContent).toContain("Could not load the item: No such item");
        expect(screen.queryByTestId("menu-item-submit")).toBeNull();
        fireEvent.click(screen.getByTestId("menu-item-load-retry"));

        await screen.findByTestId("menu-item-name");
        expect(screen.queryByTestId("menu-item-load-error")).toBeNull();
        expect(mockFetchItem).toHaveBeenCalledTimes(2);
    });

    it("closes at once from Cancel while the item is still being read", () => {
        mockFetchItem.mockReturnValue(new Promise(() => undefined));
        const { onClose } = renderEditor({ groupId: 10 });

        click("menu-item-cancel");

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("menu-item-discard-sheet")).toBeNull();
    });

    it("fills every field from the stored item", async () => {
        await renderLoaded(10);

        expect(field("menu-item-name").value).toBe("Pepperoni");
        expect(field("menu-item-name-ar").value).toBe("بيبروني");
        expect(field("menu-item-description").value).toBe("Beef pepperoni and mozzarella");
        expect(field("menu-item-description-ar").value).toBe("");
        expect(switchOf("menu-item-best-seller").checked).toBe(true);
        expect(field("menu-item-price-S").value).toBe("3.5");
        expect(field("menu-item-keeta-L").value).toBe("5.99");
    });
});

describe("ItemEditor: the basics of a new item", () => {
    it("offers every category that can be created, custom ones included, in the owner's order, and not Combo Deals", () => {
        renderEditor();

        fireEvent.mouseDown(selectOf("menu-item-category"));

        expect(screen.getAllByRole("option").map(option => option.textContent)).toEqual([
            "Ramadan",
            "Baguette Pizzas",
            "Brick Pizzas",
            "Pizzas",
            "Sides",
            "Sauces",
            "Beverages",
            "Wraps",
            "Bowls",
        ]);
    });

    it("raises the category list above the editor's own sheets, where it would otherwise be hidden", () => {
        renderEditor();

        fireEvent.mouseDown(selectOf("menu-item-category"));
        // eslint-disable-next-line testing-library/no-node-access -- the popover root is the only element that carries the stacking level
        const popover = screen.getAllByRole("option")[0].closest(".MuiPopover-root");
        if (!(popover instanceof HTMLElement)) throw new Error("the category list is not inside its popover");

        expect(Number(getComputedStyle(popover).zIndex)).toBe(SHEET_Z_INDEX + 10);
    });

    it("starts in the category it was given", () => {
        renderEditor({ initialCategory: "Beverages" });

        expect(selectOf("menu-item-category").textContent).toBe("Beverages");
    });

    it("gives a pizza the three sizes S, M and L", () => {
        renderEditor({ initialCategory: "Pizzas" });

        for (const key of ["S", "M", "L"]) {
            expect(screen.getByTestId(`menu-item-price-${key}`)).toBeTruthy();
            expect(screen.getByTestId(`menu-item-keeta-${key}`)).toBeTruthy();
        }
        expect(screen.queryByTestId("menu-item-price-single")).toBeNull();
    });

    it("gives the other categories one size", () => {
        renderEditor({ initialCategory: "Sides" });

        expect(screen.getByTestId("menu-item-price-single")).toBeTruthy();
        expect(screen.getByTestId("menu-item-keeta-single")).toBeTruthy();
        expect(screen.queryByTestId("menu-item-price-S")).toBeNull();
    });

    it("follows the category when it is changed: sizes come and go", () => {
        renderEditor({ initialCategory: "Pizzas" });

        chooseCategory("Sides");
        expect(screen.getByTestId("menu-item-price-single")).toBeTruthy();
        expect(screen.queryByTestId("menu-item-price-S")).toBeNull();

        chooseCategory("Pizzas");
        expect(screen.getByTestId("menu-item-price-M")).toBeTruthy();
        expect(screen.queryByTestId("menu-item-price-single")).toBeNull();
    });

    it("gives a custom S/M/L category the three price rows, and creates the item in it with its three sizes", async () => {
        renderEditor({ initialCategory: "Sides" });

        chooseCategory("Wraps");
        for (const key of ["S", "M", "L"]) {
            expect(screen.getByTestId(`menu-item-price-${key}`)).toBeTruthy();
        }
        expect(screen.queryByTestId("menu-item-price-single")).toBeNull();
        change("menu-item-name", "Chicken Wrap");
        change("menu-item-price-S", "2");
        change("menu-item-keeta-S", "2.2");
        change("menu-item-price-M", "2.5");
        change("menu-item-keeta-M", "2.75");
        change("menu-item-price-L", "3");
        change("menu-item-keeta-L", "3.3");
        fireEvent.click(submitButton());

        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        const body = mockCreate.mock.calls[0][0];
        expect(body.category).toBe("Wraps");
        expect(body.sizes.map(row => [row.size, row.price, row.keetaPrice])).toEqual([
            ["S", 2, 2.2],
            ["M", 2.5, 2.75],
            ["L", 3, 3.3],
        ]);
    });

    it("hides the removal switches of a custom category without removal, and says why in its own words", async () => {
        renderEditor({ initialCategory: "Bowls" });

        expect(screen.getByTestId("menu-item-price-single")).toBeTruthy();
        fireEvent.mouseOver(within(screen.getByTestId("menu-recipe-info")).getByRole("img", { name: "About Recipe" }));
        expect((await screen.findByRole("tooltip")).textContent).toBe(
            "Customers cannot remove ingredients from items in this category, so there are no switches here."
        );
    });

    it("types the Arabic name and description right to left, and not the English ones", () => {
        renderEditor();

        expect(field("menu-item-name-ar").getAttribute("dir")).toBe("rtl");
        expect(field("menu-item-description-ar").getAttribute("dir")).toBe("rtl");
        expect(field("menu-item-name").getAttribute("dir")).toBeNull();
        expect(field("menu-item-description").getAttribute("dir")).toBeNull();
    });

    it("types the descriptions in multi-line boxes and the names on a single line", () => {
        renderEditor();

        expect(field("menu-item-description")).toBeInstanceOf(HTMLTextAreaElement);
        expect(field("menu-item-description-ar")).toBeInstanceOf(HTMLTextAreaElement);
        expect(field("menu-item-name")).toBeInstanceOf(HTMLInputElement);
        expect(field("menu-item-name-ar")).toBeInstanceOf(HTMLInputElement);
    });

    it("has no Archive or Restore, since there is nothing to archive yet", () => {
        renderEditor();

        expect(screen.queryByTestId("menu-item-archive")).toBeNull();
        expect(screen.queryByTestId("menu-item-restore")).toBeNull();
        expect(screen.queryByTestId("menu-item-archive-card")).toBeNull();
    });

    it("words the button Create", () => {
        renderEditor();

        expect(submitButton().textContent).toBe("Create");
    });
});

describe("ItemEditor: the name of a stored item", () => {
    it("shows the category as a fixed line, not a choice", async () => {
        await renderLoaded(10);

        expect(textOf("menu-item-category-fixed")).toBe("Category: Pizzas");
        expect(screen.queryByTestId("menu-item-category")).toBeNull();
    });

    it("names a custom category as the owner spelled it", async () => {
        await renderLoaded(40);

        expect(textOf("menu-item-category-fixed")).toBe("Category: Wraps");
        expect(screen.getByTestId("menu-item-price-M")).toBeTruthy();
    });

    it("is editable, with no rename hint, until it is changed", async () => {
        await renderLoaded(10);

        expect(field("menu-item-name").disabled).toBe(false);
        expect(screen.queryByTestId("menu-item-rename-hint")).toBeNull();
    });

    it("explains, once the stored name is changed, that past orders, receipts, reports and the built-in photo follow", async () => {
        await renderLoaded(10);

        change("menu-item-name", "Pepperoni Deluxe");

        expect(await hintTextOf("menu-item-rename-hint")).toBe(
            "Renaming also renames this item on past orders, receipts and reports, and the built-in photo is matched by name."
        );
    });

    it("takes the rename hint away when the name is typed back", async () => {
        await renderLoaded(10);
        change("menu-item-name", "Pepperoni Deluxe");

        change("menu-item-name", "Pepperoni");

        expect(screen.queryByTestId("menu-item-rename-hint")).toBeNull();
    });

    it("never explains a rename for an item being created", () => {
        renderEditor();

        change("menu-item-name", "Anything at all");

        expect(screen.queryByTestId("menu-item-rename-hint")).toBeNull();
    });

    it("is disabled, with the reason behind an icon, when the apps recognise the item by it", async () => {
        await renderLoaded(12);

        expect(field("menu-item-name").disabled).toBe(true);
        expect(await hintTextOf("menu-item-name-locked-hint")).toBe("This name is fixed: the apps recognise the item by it.");
        expect(field("menu-item-name-ar").disabled).toBe(false);
    });

    it("is sent as it is stored for a locked item", async () => {
        await renderLoaded(12);
        change("menu-item-price-S", "3.6");

        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1].name).toBe("Margherita");
    });
});

describe("ItemEditor: sizes and prices", () => {
    it("names every price field for assistive technology", () => {
        renderEditor();

        expect(screen.getByRole("textbox", { name: "Our price, S" })).toBe(field("menu-item-price-S"));
        expect(screen.getByRole("textbox", { name: "Keeta price, L" })).toBe(field("menu-item-keeta-L"));
    });

    it("types prices as decimals", () => {
        renderEditor();

        expect(field("menu-item-price-S").getAttribute("inputmode")).toBe("decimal");
        expect(field("menu-item-keeta-S").getAttribute("inputmode")).toBe("decimal");
    });

    it("keeps the sizes of a stored item as they are: no size is added or removed", async () => {
        await renderLoaded(30);

        expect(screen.getByTestId("menu-item-price-single")).toBeTruthy();
        expect(screen.queryByTestId("menu-item-price-S")).toBeNull();
        expect(field("menu-item-price-single").value).toBe("1.7");
    });

    it("adds the size a stored pizza lacks as an empty row to fill in (D6)", async () => {
        mockFetchItem.mockResolvedValue(makeGroup({ sizes: [PEPPERONI.sizes[0], PEPPERONI.sizes[2]] }));
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");

        expect(field("menu-item-price-M").value).toBe("");
        click("menu-item-submit");
        expect(await screen.findByTestId("menu-item-fix")).toBeTruthy();
        expect(helperTextOf("menu-item-price-M")).toBe("Required.");
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("refuses to empty a Keeta price the item already has, since the server would read an empty one as leave it", async () => {
        await renderLoaded(10);
        change("menu-item-keeta-M", "");
        expect(helperTextOf("menu-item-keeta-M")).toBe("");

        click("menu-item-submit");

        expect(await screen.findByTestId("menu-item-fix")).toBeTruthy();
        expect(helperTextOf("menu-item-keeta-M")).toBe("Required.");
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("saves an item that never had a Keeta price without one, sending null", async () => {
        mockFetchItem.mockResolvedValue(
            makeGroup({ category: "Sides", name: "Wings", sizes: [makeSizeDetail({ menuItemId: 501, size: null, price: 2, keetaPrice: null, recipe: [] })] })
        );
        renderEditor({ groupId: 50 });
        await screen.findByTestId("menu-item-name");
        expect(field("menu-item-keeta-single").value).toBe("");
        change("menu-item-description", "Crispy");

        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1].sizes).toEqual([{ menuItemId: 501, size: null, price: 2, keetaPrice: null, recipe: [] }]);
    });

    it("allows three Keeta decimals for a pizza and two for a sauce", () => {
        renderEditor({ initialCategory: "Pizzas" });
        change("menu-item-keeta-S", "3.999");
        expect(helperTextOf("menu-item-keeta-S")).toBe("");
        change("menu-item-keeta-S", "3.9999");
        expect(helperTextOf("menu-item-keeta-S")).toBe("Use at most 3 decimals.");

        chooseCategory("Sauces");
        change("menu-item-keeta-single", "0.355");

        expect(helperTextOf("menu-item-keeta-single")).toBe("Use at most 2 decimals.");
    });
});

describe("ItemEditor: validation on Save", () => {
    it("sends nothing when Save is pressed on an empty form, and says what to fix in place", async () => {
        renderEditor();

        click("menu-item-submit");

        expect((await screen.findByTestId("menu-item-fix")).textContent).toBe("Fix the highlighted fields first.");
        expect(mockCreate).not.toHaveBeenCalled();
        expect(helperTextOf("menu-item-name")).toBe("Required.");
        expect(helperTextOf("menu-item-price-S")).toBe("Required.");
        expect(helperTextOf("menu-item-keeta-M")).toBe("Required.");
    });

    it("does not call a field required before Save was pressed", () => {
        renderEditor();

        expect(helperTextOf("menu-item-name")).toBe("");
        expect(helperTextOf("menu-item-price-S")).toBe("");
        expect(screen.queryByTestId("menu-item-fix")).toBeNull();
    });

    it("shows a malformed figure as it is typed, before Save", () => {
        renderEditor();

        change("menu-item-price-S", "abc");
        change("menu-item-price-M", "3.505");
        change("menu-item-price-L", "-1");

        expect(helperTextOf("menu-item-price-S")).toBe("Enter a number, such as 3.5.");
        expect(helperTextOf("menu-item-price-M")).toBe("Use at most 2 decimals.");
        expect(helperTextOf("menu-item-price-L")).toBe("Cannot be below 0.");
    });

    it("shows a name that is too long as it is typed", () => {
        renderEditor();

        change("menu-item-name", "a".repeat(256));

        expect(helperTextOf("menu-item-name")).toBe("Use at most 255 characters.");
    });

    it("keeps Save enabled while nothing is in flight, even with errors", () => {
        renderEditor();
        change("menu-item-price-S", "abc");

        expect(submitButton().hasAttribute("disabled")).toBe(false);
    });
});

describe("ItemEditor: creating an item", () => {
    it("shows every branch of the owner's scope as a live switch, starting off", async () => {
        renderEditor();

        for (const id of ["branch-a", "branch-b"]) {
            const control = switchOf(`menu-item-branch-${id}`);
            expect(control.checked).toBe(false);
            expect(control.disabled).toBe(false);
        }
        expect(screen.getByRole("switch", { name: "On the menu at Al Hidd" })).toBeTruthy();
        expect(screen.getByRole("switch", { name: "On the menu at Riffa" })).toBeTruthy();
        expect(await hintTextOf("menu-item-branches-info")).toBe("Stays hidden until you switch it on");
    });

    it("sends the branches switched on, sorted, with the create", async () => {
        renderEditor();
        fillNewPizza();
        click("menu-item-branch-branch-b");
        click("menu-item-branch-branch-a");

        click("menu-item-submit");

        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        expect(mockCreate.mock.calls[0][0].visibleBranchIds).toEqual(["branch-a", "branch-b"]);
    });

    it("sends the exact create body: the name cleaned, commas read, every size, the photo, hidden", async () => {
        const { onSaved } = renderEditor();
        fillNewPizza();
        click("menu-item-best-seller");
        chooseFile(new File(["jpeg"], "truffle.jpg", { type: "image/jpeg" }));
        await waitFor(() => expect(screen.getByTestId("menu-item-photo-source").textContent).toBe("Uploaded photo"));

        click("menu-item-submit");

        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        const expected: ItemGroupSaveRequest = {
            category: "Pizzas",
            name: "Truffle Pizza",
            nameAr: "بيتزا ترافل",
            description: null,
            descriptionAr: null,
            bestSeller: true,
            isNew: false,
            photoId: 41,
            clearPhoto: false,
            sizes: [
                { menuItemId: null, size: "S", price: 3.5, keetaPrice: 3.9, recipe: [] },
                { menuItemId: null, size: "M", price: 4.5, keetaPrice: 4.95, recipe: [] },
                { menuItemId: null, size: "L", price: 5.5, keetaPrice: 5.99, recipe: [] },
            ],
            visibleBranchIds: [],
            onKeeta: true,
        };
        expect(mockCreate.mock.calls[0][0]).toEqual(expected);
        expect(mockUpdate).not.toHaveBeenCalled();
        await waitFor(() => expect(onSaved).toHaveBeenCalledWith(CREATED, "created"));
    });

    it("closes on Create and shows 'Truffle Pizza created' with the server's remark", async () => {
        mockCreate.mockResolvedValue({ ...CREATED, warnings: [{ code: "KEETA_PENDING", message: "Keeta picks it up at the next sync." }] });
        const { onSaved } = renderEditor();
        fillNewPizza();

        click("menu-item-submit");

        expect(await screen.findByText("Truffle Pizza created Keeta picks it up at the next sync.")).toBeTruthy();
        expect(onSaved).toHaveBeenCalledTimes(1);
        await expectClosed();
        expect(mockFetchItem).not.toHaveBeenCalled();
    });

    it("shows a plain 'Truffle Pizza created' as a success when the server has nothing to remark", async () => {
        renderEditor();
        fillNewPizza();

        click("menu-item-submit");

        const message = await screen.findByText("Truffle Pizza created");
        expect(message.closest(".MuiAlert-root")?.className).toContain("MuiAlert-filledSuccess");
    });

    it("shows the taken name on the name field and nowhere else", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "An item called Truffle Pizza already exists"));
        renderEditor();
        fillNewPizza();

        click("menu-item-submit");

        await waitFor(() => expect(helperTextOf("menu-item-name")).toBe("An item called Truffle Pizza already exists"));
        expect(screen.queryByTestId("menu-item-error")).toBeNull();
        expect(field("menu-item-name").getAttribute("aria-invalid")).toBe("true");
        expect(submitButton().hasAttribute("disabled")).toBe(false);
    });

    it("clears the taken-name message when the name is edited", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "An item called Truffle Pizza already exists"));
        renderEditor();
        fillNewPizza();
        click("menu-item-submit");
        await waitFor(() => expect(helperTextOf("menu-item-name")).not.toBe(""));

        change("menu-item-name", "Truffle Pizza 2");

        expect(helperTextOf("menu-item-name")).toBe("");
    });

    it("shows any other refusal at the top and keeps what was typed", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "Pizzas need S, M and L"));
        renderEditor();
        fillNewPizza();

        click("menu-item-submit");

        expect((await screen.findByTestId("menu-item-error")).textContent).toBe("Pizzas need S, M and L");
        expect(field("menu-item-name").value).toBe("  Truffle   Pizza ");
        expect(submitButton().textContent).toBe("Create");
    });

    it("locks the button with a spinner while the save is in flight, and sends one request", async () => {
        const pending = deferred<MenuItemGroupTO>();
        mockCreate.mockReturnValue(pending.promise);
        renderEditor();
        fillNewPizza();

        click("menu-item-submit");
        await waitFor(() => expect(submitButton().hasAttribute("disabled")).toBe(true));
        fireEvent.click(submitButton());

        expect(within(submitButton()).getByRole("progressbar")).toBeTruthy();
        expect(mockCreate).toHaveBeenCalledTimes(1);
        await act(async () => {
            pending.resolve(CREATED);
            await pending.promise;
        });
        await expectClosed();
    });
});

describe("ItemEditor: the Keeta switch", () => {
    it("is on for a new item and explains what off means", async () => {
        renderEditor();

        expect(switchOf("menu-item-on-keeta").checked).toBe(true);
        expect(await hintTextOf("menu-item-on-keeta-hint")).toBe(
            "Off: left out of the Keeta menu at the next push. Our website, app and POS still sell it."
        );
        // Opening the explanation must not flip the switch beside it.
        fireEvent.click(within(screen.getByTestId("menu-item-on-keeta-hint")).getByRole("img"));
        expect(switchOf("menu-item-on-keeta").checked).toBe(true);
    });

    it("sends false to the update when it is turned off", async () => {
        await renderLoaded(30);
        fireEvent.click(switchOf("menu-item-on-keeta"));

        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1]).toEqual(expect.objectContaining({ onKeeta: false }));
    });

    it("is locked for an archived item", async () => {
        await renderLoaded(13);

        expect(switchOf("menu-item-on-keeta").disabled).toBe(true);
    });
});

describe("ItemEditor: saving a stored item", () => {
    it("sends the exact update body, the recipe as it was stored and the branches as they are", async () => {
        const { onSaved } = await renderLoaded(30);
        change("menu-item-price-single", "1,8");

        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][0]).toBe(30);
        const expected: ItemGroupSaveRequest = {
            category: "Sides",
            name: "Cheesy Garlic Baguette",
            nameAr: "باغيت بالجبن والثوم",
            description: "Garlic butter and mozzarella",
            descriptionAr: null,
            bestSeller: false,
            isNew: false,
            photoId: null,
            clearPhoto: false,
            sizes: [
                {
                    menuItemId: 301,
                    size: null,
                    price: 1.8,
                    keetaPrice: 1.9,
                    recipe: [{ componentId: 7, amount: 120, deletable: false, showToCustomer: true }],
                },
            ],
            visibleBranchIds: ["branch-a"],
            onKeeta: true,
        };
        expect(mockUpdate.mock.calls[0][1]).toEqual(expected);
        expect(mockCreate).not.toHaveBeenCalled();
        await waitFor(() => expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ groupId: 30 }), "updated"));
    });

    it("closes on Save and shows the rename remark with the saved name, as a warning", async () => {
        mockUpdate.mockResolvedValue(makeGroup({ name: "Pepperoni Deluxe", warnings: [{ code: "RENAMED", message: "Renamed on 12 past orders." }] }));
        const { onSaved } = await renderLoaded(10);
        change("menu-item-name", "Pepperoni Deluxe");

        click("menu-item-submit");

        const message = await screen.findByText("Pepperoni Deluxe saved Renamed on 12 past orders.");
        expect(message.closest(".MuiAlert-root")?.className).toContain("MuiAlert-filledWarning");
        expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ name: "Pepperoni Deluxe" }), "updated");
        await expectClosed();
    });

    it("lists every remark of the server in the snackbar", async () => {
        mockUpdate.mockResolvedValue(
            makeGroup({
                warnings: [
                    { code: "RENAMED", message: "Renamed on 12 past orders." },
                    { code: "KEETA_PENDING", message: "Keeta picks it up at the next sync." },
                ],
            })
        );
        await renderLoaded(10);
        change("menu-item-description", "Spicy");

        click("menu-item-submit");

        expect(await screen.findByText("Pepperoni saved Renamed on 12 past orders. Keeta picks it up at the next sync.")).toBeTruthy();
    });

    it("sends the Arabic description trimmed, and a description the owner emptied as null", async () => {
        await renderLoaded(10);
        change("menu-item-description-ar", "  بيبروني حار  ");
        change("menu-item-description", "   ");

        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ description: null, descriptionAr: "بيبروني حار" });
    });

    it("sends the best seller switch as the owner left it", async () => {
        await renderLoaded(10);
        expect(switchOf("menu-item-best-seller").checked).toBe(true);
        click("menu-item-best-seller");

        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1].bestSeller).toBe(false);
    });

    it("shows no snackbar and keeps the editor when the save is refused", async () => {
        mockUpdate.mockRejectedValue(new MenuAdminApiError(409, "ARCHIVED", "This item was archived elsewhere"));
        await renderLoaded(10);
        change("menu-item-description", "Spicy");

        click("menu-item-submit");

        await screen.findByTestId("menu-item-error");
        expect(screen.queryByText(/ saved/)).toBeNull();
        expect(screen.getByTestId("menu-item-name")).toBeTruthy();
    });

    it("shows a refusal at the top, such as an item archived elsewhere", async () => {
        mockUpdate.mockRejectedValue(new MenuAdminApiError(409, "ARCHIVED", "This item was archived elsewhere"));
        await renderLoaded(10);
        change("menu-item-description", "Spicy");

        click("menu-item-submit");

        expect((await screen.findByTestId("menu-item-error")).textContent).toBe("This item was archived elsewhere");
        expect(field("menu-item-description").value).toBe("Spicy");
    });
});

describe("ItemEditor: the photo", () => {
    // What is stored, then what the owner should see: the caption, the thumbnail (null: the placeholder) and whether Remove is offered.
    const PHOTO_CASES: Array<[string, string, string | null, string, string | null, boolean]> = [
        ["our own upload", "Truffle Pizza", OWN_PHOTO, "Uploaded photo", OWN_PHOTO, true],
        ["the built-in photo of a name the map knows", "Margherita", null, "Built-in photo, matched by name", "/menuImages/Margherita-Pizza.webp", false],
        ["a linked photo", "Truffle Pizza", LEGACY_LINK, "Linked photo", LEGACY_LINK, true],
        ["no photo", "Truffle Pizza", null, "No photo", null, false],
        ["a stored link the map overrides", "Margherita", LEGACY_LINK, "Built-in photo, matched by name", "/menuImages/Margherita-Pizza.webp", true],
    ];

    it.each(PHOTO_CASES)("shows %s with its caption, and offers Delete only for what is stored", async (_, name, stored, caption, thumbnail, removable) => {
        mockFetchItem.mockResolvedValue(makeGroup({ name, photo: stored }));
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");

        expect(textOf("menu-item-photo-source")).toBe(caption);
        // No thumbnail means the placeholder is showing instead.
        expect(screen.queryByTestId("menu-item-photo-thumb")?.getAttribute("src") ?? null).toBe(thumbnail);
        expect(screen.queryByTestId("menu-item-photo-placeholder") !== null).toBe(thumbnail === null);
        expect(screen.queryByTestId("menu-item-photo-remove") !== null).toBe(removable);
    });

    it("follows the name typed: a built-in photo appears when the name is one the map knows", () => {
        renderEditor();
        expect(textOf("menu-item-photo-source")).toBe("No photo");

        change("menu-item-name", "Margherita");

        expect(textOf("menu-item-photo-source")).toBe("Built-in photo, matched by name");
    });

    it("uploads at once, shows the photo as uploaded and shows what the server remarked", async () => {
        mockUpload.mockResolvedValue(makeMenuPhoto({ id: 41, url: UPLOADED_URL, warnings: ["Smaller than 600 × 450"] }));
        renderEditor();

        chooseFile(new File(["jpeg"], "truffle.jpg", { type: "image/jpeg" }));

        await waitFor(() => expect(textOf("menu-item-photo-source")).toBe("Uploaded photo"));
        expect(screen.getByTestId("menu-item-photo-thumb").getAttribute("src")).toBe(UPLOADED_URL);
        expect(textOf("menu-item-photo-warnings")).toBe("Smaller than 600 × 450");
        expect(mockUpload).toHaveBeenCalledTimes(1);
    });

    it("shows a refused upload on the field and leaves the photo as it was", async () => {
        mockUpload.mockRejectedValue(new MenuAdminApiError(400, "PHOTO_HOSTING_OFF", "Photo hosting is switched off"));
        renderEditor();

        chooseFile(new File(["jpeg"], "truffle.jpg", { type: "image/jpeg" }));

        expect((await screen.findByTestId("menu-item-photo-error")).textContent).toBe("Photo hosting is switched off");
        expect(textOf("menu-item-photo-source")).toBe("No photo");
    });

    it("sends clearPhoto when the photo is deleted and confirmed", async () => {
        mockFetchItem.mockResolvedValue(makeGroup({ photo: OWN_PHOTO }));
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");

        click("menu-item-photo-remove");
        fireEvent.click(await screen.findByTestId("menu-item-photo-delete-confirm-confirm"));
        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: true });
    });

    it("sends nothing to clear when the delete is cancelled", async () => {
        mockFetchItem.mockResolvedValue(makeGroup({ photo: OWN_PHOTO }));
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");

        click("menu-item-photo-remove");
        fireEvent.click(await screen.findByTestId("menu-item-photo-delete-confirm-cancel"));
        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: false });
        expect(textOf("menu-item-photo-source")).toBe("Uploaded photo");
    });

    it("asks with the built-in message, and hides Delete once confirmed, leaving the built-in photo showing", async () => {
        mockFetchItem.mockResolvedValue(makeGroup({ name: "Margherita", photo: LEGACY_LINK }));
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");

        const remove = screen.getByTestId("menu-item-photo-remove");
        expect(remove.textContent).toBe("Delete photo");
        expect(remove.querySelector("svg")).not.toBeNull();
        click("menu-item-photo-remove");
        const sheet = await screen.findByTestId("menu-item-photo-delete-confirm");
        expect(sheet.textContent).toContain("The website may keep showing the built-in photo matched by name, but Keeta gets no photo.");
        fireEvent.click(screen.getByTestId("menu-item-photo-delete-confirm-confirm"));

        await waitFor(() => expect(screen.queryByTestId("menu-item-photo-remove")).toBeNull());
        expect(textOf("menu-item-photo-source")).toBe("Built-in photo, matched by name");
        expect(screen.getByTestId("menu-item-photo-thumb").getAttribute("src")).toBe("/menuImages/Margherita-Pizza.webp");
        click("menu-item-submit");
        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: true });
    });

    it("keeps the hint behind the info icon of the photo", async () => {
        renderEditor();

        fireEvent.mouseOver(within(screen.getByTestId("menu-item-photo-hint")).getByRole("img"));
        expect((await screen.findByRole("tooltip")).textContent).toBe(
            "JPEG, PNG or WebP, up to 10 MB. Every photo becomes the same square size."
        );
    });

    it("sends the new photo, not clearPhoto, when a photo is uploaded after a removal", async () => {
        mockFetchItem.mockResolvedValue(makeGroup({ photo: OWN_PHOTO }));
        mockUpload.mockResolvedValue(makeMenuPhoto({ id: 41, url: UPLOADED_URL }));
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");

        click("menu-item-photo-remove");
        fireEvent.click(await screen.findByTestId("menu-item-photo-delete-confirm-confirm"));
        await waitFor(() => expect(screen.queryByTestId("menu-item-photo-remove")).toBeNull());
        chooseFile(new File(["jpeg"], "truffle.jpg", { type: "image/jpeg" }));
        await waitFor(() => expect(screen.getByTestId("menu-item-photo-thumb").getAttribute("src")).toBe(UPLOADED_URL));
        expect(screen.getByTestId("menu-item-photo-remove")).toBeTruthy();
        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: 41, clearPhoto: false });
    });
});

describe("ItemEditor: branches", () => {
    const BRANCHY = makeGroup({
        branches: [
            makeBranchVisibility({ branchId: "b1", branchName: "Al Hidd", active: true, visible: true, unavailableSizes: [] }),
            makeBranchVisibility({ branchId: "b2", branchName: "Riffa", active: true, visible: true, unavailableSizes: ["L", "S"] }),
            makeBranchVisibility({ branchId: "b3", branchName: "Muharraq", active: true, visible: true, unavailableSizes: ["S", "M", "L"] }),
            makeBranchVisibility({ branchId: "b4", branchName: "Isa Town", active: false, visible: false, unavailableSizes: [] }),
            makeBranchVisibility({ branchId: "b5", branchName: "Sitra", active: true, visible: false, unavailableSizes: ["S"] }),
            makeBranchVisibility({ branchId: "b6", branchName: "Manama", active: false, visible: true, unavailableSizes: ["S"] }),
        ],
        visibleBranchIds: ["b1", "b2", "b3", "b6"],
    });

    it("shows one row per branch of the item, switched on where the item is", async () => {
        mockFetchItem.mockResolvedValue(BRANCHY);
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");

        expect(["b1", "b2", "b3", "b4", "b5", "b6"].map(id => switchOf(`menu-item-branch-${id}`).checked)).toEqual([
            true,
            true,
            true,
            false,
            false,
            true,
        ]);
        expect(screen.getByRole("switch", { name: "On the menu at Riffa" })).toBe(switchOf("menu-item-branch-b2"));
        expect(screen.queryByTestId("menu-item-branches-info")).toBeNull();
    });

    it("says what each branch's stock makes of it", async () => {
        mockFetchItem.mockResolvedValue(BRANCHY);
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");

        expect(textOf("menu-item-branch-status-b1")).toBe("Available");
        expect(textOf("menu-item-branch-status-b2")).toBe("Sold out: S, L");
        expect(textOf("menu-item-branch-status-b3")).toBe("Sold out");
        expect(textOf("menu-item-branch-status-b4")).toBe("Branch inactive");
        expect(textOf("menu-item-branch-status-b6")).toBe("Branch inactive");
    });

    it("names a sold-out size the web does not know as the server spelled it", async () => {
        mockFetchItem.mockResolvedValue(
            makeGroup({
                branches: [makeBranchVisibility({ branchId: "b1", branchName: "Al Hidd", visible: true, unavailableSizes: ["XL", "S"] })],
                visibleBranchIds: ["b1"],
            })
        );
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");

        expect(textOf("menu-item-branch-status-b1")).toBe("Sold out: S, XL");
    });

    it("says nothing about a branch the item is not on", async () => {
        mockFetchItem.mockResolvedValue(BRANCHY);
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");

        expect(screen.queryByTestId("menu-item-branch-status-b5")).toBeNull();
    });

    // The spec leaves open how the server names the one size of a single-size item, so any listed size counts.
    it.each([["single"], ["ONE"], ["M"]])("calls an item of one size sold out whenever any size is listed, even when the server names it %s", async listed => {
        mockFetchItem.mockResolvedValue(
            makeGroup({
                category: "Sides",
                sizes: [makeSizeDetail({ menuItemId: 301, size: null })],
                branches: [makeBranchVisibility({ branchId: "b1", branchName: "Al Hidd", visible: true, unavailableSizes: [listed] })],
                visibleBranchIds: ["b1"],
            })
        );
        renderEditor({ groupId: 30 });
        await screen.findByTestId("menu-item-name");

        expect(textOf("menu-item-branch-status-b1")).toBe("Sold out");
    });

    it("describes the branch as stored, not the switch as it stands", async () => {
        mockFetchItem.mockResolvedValue(BRANCHY);
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");

        click("menu-item-branch-b1");

        expect(switchOf("menu-item-branch-b1").checked).toBe(false);
        expect(textOf("menu-item-branch-status-b1")).toBe("Available");
    });

    it("sends the branches the switches are on for, sorted", async () => {
        mockFetchItem.mockResolvedValue(BRANCHY);
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");

        click("menu-item-branch-b5");
        click("menu-item-branch-b1");
        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1].visibleBranchIds).toEqual(["b2", "b3", "b5", "b6"]);
    });
});

describe("ItemEditor: the dirty guard", () => {
    it("closes at once from Back when nothing was changed", async () => {
        const { onClose } = await renderLoaded(10);

        fireEvent.click(screen.getByRole("button", { name: "back" }));

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("menu-item-discard-sheet")).toBeNull();
    });

    it("closes at once from Cancel when nothing was changed", async () => {
        const { onClose } = await renderLoaded(10);

        click("menu-item-cancel");

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("closes at once from Escape when nothing was changed", async () => {
        const { onClose } = await renderLoaded(10);

        fireEvent.keyDown(screen.getByTestId("menu-item-editor"), { key: "Escape" });

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("closes a form that was never touched, a new one included", () => {
        const { onClose } = renderEditor();

        fireEvent.click(screen.getByRole("button", { name: "back" }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it.each([
        ["Back", () => fireEvent.click(screen.getByRole("button", { name: "back" }))],
        ["Cancel", () => click("menu-item-cancel")],
        ["Escape", () => fireEvent.keyDown(screen.getByTestId("menu-item-editor"), { key: "Escape" })],
    ])("asks before %s closes a changed form", async (_, close) => {
        const { onClose } = await renderLoaded(10);
        change("menu-item-description", "Spicy");

        close();

        const sheet = await screen.findByTestId("menu-item-discard-sheet");
        expect(within(sheet).getByText("Discard changes?")).toBeTruthy();
        expect(within(sheet).getByText("Your edits to this item are not saved.")).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("keeps the editor, and the edits, when the owner chooses Keep editing", async () => {
        const { onClose } = await renderLoaded(10);
        change("menu-item-description", "Spicy");
        click("menu-item-cancel");
        await screen.findByTestId("menu-item-discard-sheet");

        click("menu-item-discard-sheet-cancel");

        await waitFor(() => expect(screen.queryByTestId("menu-item-discard-sheet")).toBeNull());
        expect(onClose).not.toHaveBeenCalled();
        expect(field("menu-item-description").value).toBe("Spicy");
    });

    it("closes when the owner chooses Discard", async () => {
        const { onClose } = await renderLoaded(10);
        change("menu-item-description", "Spicy");
        click("menu-item-cancel");
        await screen.findByTestId("menu-item-discard-sheet");

        click("menu-item-discard-sheet-confirm");

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("closes only the question when Escape is pressed on it, and leaves the editor and the edits", async () => {
        const { onClose } = await renderLoaded(10);
        change("menu-item-description", "Spicy");
        click("menu-item-cancel");
        const sheet = await screen.findByTestId("menu-item-discard-sheet");

        fireEvent.keyDown(sheet, { key: "Escape" });

        await waitFor(() => expect(screen.queryByTestId("menu-item-discard-sheet")).toBeNull());
        expect(onClose).not.toHaveBeenCalled();
        expect(field("menu-item-description").value).toBe("Spicy");
    });

    it("labels the choices Discard and Keep editing", async () => {
        await renderLoaded(10);
        change("menu-item-description", "Spicy");
        click("menu-item-cancel");
        await screen.findByTestId("menu-item-discard-sheet");

        expect(textOf("menu-item-discard-sheet-confirm")).toBe("Discard");
        expect(textOf("menu-item-discard-sheet-cancel")).toBe("Keep editing");
    });

    it("counts an uploaded photo as a change, since the photo is part of the draft", async () => {
        const { onClose } = await renderLoaded(10);
        chooseFile(new File(["jpeg"], "pepperoni.jpg", { type: "image/jpeg" }));
        await waitFor(() => expect(textOf("menu-item-photo-source")).toBe("Uploaded photo"));

        click("menu-item-cancel");

        expect(await screen.findByTestId("menu-item-discard-sheet")).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("counts a branch switch as a change", async () => {
        const { onClose } = await renderLoaded(10);
        click("menu-item-branch-branch-b");

        click("menu-item-cancel");

        expect(await screen.findByTestId("menu-item-discard-sheet")).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("cannot be walked away from while a save is in flight", async () => {
        const pending = deferred<MenuItemGroupTO>();
        mockUpdate.mockReturnValue(pending.promise);
        const { onClose } = await renderLoaded(10);
        change("menu-item-description", "Spicy");
        click("menu-item-submit");
        await waitFor(() => expect(submitButton().hasAttribute("disabled")).toBe(true));

        fireEvent.click(screen.getByRole("button", { name: "back" }));
        fireEvent.keyDown(screen.getByTestId("menu-item-editor"), { key: "Escape" });

        expect(onClose).not.toHaveBeenCalled();
        expect(screen.queryByTestId("menu-item-discard-sheet")).toBeNull();
        expect(screen.getByTestId("menu-item-cancel").hasAttribute("disabled")).toBe(true);
        await act(async () => {
            pending.resolve(makeGroup());
            await pending.promise;
        });
    });
});

describe("ItemEditor: archiving", () => {
    it("offers Archive for an item that can be archived, and asks first", async () => {
        const { onClose, onSaved } = await renderLoaded(10);

        click("menu-item-archive");

        const sheet = await screen.findByTestId("menu-item-archive-sheet");
        expect(within(sheet).getByText("Archive item?")).toBeTruthy();
        expect(within(sheet).getByText(/Archive “Pepperoni”\? It leaves the menu at every branch\./)).toBeTruthy();
        expect(mockArchive).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        expect(onSaved).not.toHaveBeenCalled();
    });

    it("words the question in full, naming the item and what happens to it", async () => {
        await renderLoaded(10);

        click("menu-item-archive");

        const sheet = await screen.findByTestId("menu-item-archive-sheet");
        expect(
            within(sheet).getByText(
                "Archive “Pepperoni”? It leaves the menu at every branch. You can restore it later; it stays hidden until you switch branches on again."
            )
        ).toBeTruthy();
        expect(textOf("menu-item-archive-sheet-confirm")).toBe("Archive");
        expect(textOf("menu-item-archive-sheet-cancel")).toBe("Cancel");
    });

    it("sends nothing when the owner backs out of the confirm", async () => {
        await renderLoaded(10);
        click("menu-item-archive");
        await screen.findByTestId("menu-item-archive-sheet");

        click("menu-item-archive-sheet-cancel");

        await waitFor(() => expect(screen.queryByTestId("menu-item-archive-sheet")).toBeNull());
        expect(mockArchive).not.toHaveBeenCalled();
    });

    it("archives, reports the write, closes the editor and shows 'Pepperoni archived'", async () => {
        const { onSaved } = await renderLoaded(10);
        click("menu-item-archive");
        await screen.findByTestId("menu-item-archive-sheet");

        click("menu-item-archive-sheet-confirm");

        expect(await screen.findByText("Pepperoni archived")).toBeTruthy();
        expect(mockArchive).toHaveBeenCalledWith(10);
        expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ groupId: 10, archived: true }), "archived");
        await expectClosed();
    });

    it("keeps the confirm open with the server's refusal when the archive is refused", async () => {
        mockArchive.mockRejectedValue(new MenuAdminApiError(409, "NOT_ARCHIVABLE", "This item cannot be archived"));
        const { onClose } = await renderLoaded(10);
        click("menu-item-archive");
        await screen.findByTestId("menu-item-archive-sheet");

        click("menu-item-archive-sheet-confirm");

        expect((await screen.findByTestId("menu-item-archive-sheet-error")).textContent).toBe("This item cannot be archived");
        expect(onClose).not.toHaveBeenCalled();
    });

    it("hides Archive for an item that cannot be archived", async () => {
        await renderLoaded(14);

        expect(screen.queryByTestId("menu-item-archive")).toBeNull();
        expect(screen.queryByTestId("menu-item-archive-card")).toBeNull();
    });

    it("keeps a combo's name locked and its sizes as stored", async () => {
        mockFetchItem.mockResolvedValue(COMBO);
        renderEditor({ groupId: 14 });
        await screen.findByTestId("menu-item-name");

        expect(field("menu-item-name").disabled).toBe(true);
        expect(textOf("menu-item-category-fixed")).toBe("Category: Combo Deals");
        expect(["S", "M", "L"].every(key => screen.queryByTestId(`menu-item-price-${key}`) !== null)).toBe(true);
    });

    it("saves a combo with the sizes it has and no recipe, under the name it is stored with", async () => {
        mockFetchItem.mockResolvedValue(COMBO);
        renderEditor({ groupId: 14 });
        await screen.findByTestId("menu-item-name");
        change("menu-item-description", "Two pizzas and a drink");

        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        const body = mockUpdate.mock.calls[0][1];
        expect(body).toMatchObject({ category: "Combo Deals", name: "Pizza Combo", description: "Two pizzas and a drink" });
        expect(body.sizes.map(row => [row.menuItemId, row.size, row.recipe])).toEqual([
            [101, "S", []],
            [102, "M", []],
            [103, "L", []],
        ]);
    });
});

describe("ItemEditor: an item of a category the web does not know", () => {
    const DESSERT = makeGroup({
        groupId: 40,
        category: "Desserts",
        name: "Tiramisu",
        sizes: [makeSizeDetail({ menuItemId: 401, size: null, price: 2, keetaPrice: 2.2, recipe: [] })],
        visibleBranchIds: [],
    });

    it("shows the category as the server spelled it, with the sizes as stored and no way to change either", async () => {
        mockFetchItem.mockResolvedValue(DESSERT);
        renderEditor({ groupId: 40 });
        await screen.findByTestId("menu-item-name");

        expect(textOf("menu-item-category-fixed")).toBe("Category: Desserts");
        expect(screen.queryByTestId("menu-item-category")).toBeNull();
        expect(field("menu-item-price-single").value).toBe("2");
        expect(screen.queryByTestId("menu-item-price-S")).toBeNull();
    });

    it("checks its Keeta price with two decimals, and saves it under its own category", async () => {
        mockFetchItem.mockResolvedValue(DESSERT);
        renderEditor({ groupId: 40 });
        await screen.findByTestId("menu-item-name");

        change("menu-item-keeta-single", "2.255");
        expect(helperTextOf("menu-item-keeta-single")).toBe("Use at most 2 decimals.");
        change("menu-item-keeta-single", "2.25");
        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ category: "Desserts", name: "Tiramisu" });
        expect(mockUpdate.mock.calls[0][1].sizes[0]).toMatchObject({ menuItemId: 401, size: null, price: 2, keetaPrice: 2.25 });
    });
});

describe("ItemEditor: an archived item", () => {
    it("is read-only: every field and switch locked, no Save, and a note saying why", async () => {
        await renderLoaded(13);

        expect(textOf("menu-item-archived-note")).toBe("Archived: restore it to edit.");
        for (const testId of ["menu-item-name", "menu-item-name-ar", "menu-item-description", "menu-item-description-ar", "menu-item-price-S", "menu-item-keeta-L"]) {
            expect(field(testId).disabled).toBe(true);
        }
        expect(switchOf("menu-item-best-seller").disabled).toBe(true);
        expect(switchOf("menu-item-branch-branch-a").disabled).toBe(true);
        expect(screen.getByTestId("menu-item-photo-upload").hasAttribute("disabled")).toBe(true);
        expect(screen.queryByTestId("menu-item-submit")).toBeNull();
        expect(screen.queryByTestId("menu-item-archive")).toBeNull();
    });

    it("offers Restore, and asks first", async () => {
        await renderLoaded(13);

        click("menu-item-restore");

        const sheet = await screen.findByTestId("menu-item-restore-sheet");
        expect(within(sheet).getByText("Restore item?")).toBeTruthy();
        expect(within(sheet).getByText("Restore “Pepperoni”? It comes back hidden; switch it on for the branches that should sell it.")).toBeTruthy();
        expect(textOf("menu-item-restore-sheet-confirm")).toBe("Restore");
        expect(mockRestore).not.toHaveBeenCalled();
    });

    it("restores, closes and shows 'Pepperoni restored'", async () => {
        const { onSaved } = await renderLoaded(13);
        click("menu-item-restore");
        await screen.findByTestId("menu-item-restore-sheet");

        click("menu-item-restore-sheet-confirm");

        expect(await screen.findByText("Pepperoni restored")).toBeTruthy();
        expect(mockRestore).toHaveBeenCalledWith(13);
        expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ groupId: 13, archived: false }), "restored");
        await expectClosed();
    });

    it("keeps the confirm open with the server's refusal when the restore is refused", async () => {
        mockRestore.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "Another item now has this name"));
        await renderLoaded(13);
        click("menu-item-restore");
        await screen.findByTestId("menu-item-restore-sheet");

        click("menu-item-restore-sheet-confirm");

        expect((await screen.findByTestId("menu-item-restore-sheet-error")).textContent).toBe("Another item now has this name");
        expect(textOf("menu-item-archived-note")).toBe("Archived: restore it to edit.");
    });

    it("closes at once from Back, since an archived form cannot be changed", async () => {
        const { onClose } = await renderLoaded(13);

        fireEvent.click(screen.getByRole("button", { name: "back" }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });
});

// ---- The recipe and the live cost ----

function commitAmount(componentId: number, key: SizeKey, text: string): void {
    const testId = `menu-recipe-amount-${componentId}-${key}`;
    change(testId, text);
    fireEvent.blur(field(testId));
}

/** Lets the ingredient list arrive; the test then waits for what it needs from it (a picker entry, a warning's name). */
function listIngredients(list: IngredientTO[] = INGREDIENT_LIST): void {
    mockFetchIngredients.mockResolvedValue(list);
}

/** Picks an ingredient from the recipe's picker by what its entry reads, waiting for the ingredient list to arrive. */
async function addToRecipe(entry: string): Promise<void> {
    fireEvent.focus(field("menu-recipe-add"));
    fireEvent.click(await screen.findByRole("option", { name: entry }));
    fireEvent.blur(field("menu-recipe-add"));
}

/** Opens the "⋯" of a recipe row, where its switches and its removal are. */
function openRecipeMenu(componentId: number): void {
    click(`menu-recipe-more-${componentId}`);
}

/** The switches of the row whose menu is open. */
function recipeSwitches(componentId: number): HTMLElement[] {
    return within(screen.getByTestId(`menu-recipe-menu-${componentId}`)).queryAllByRole("switch");
}

/** The cost request of the stored Pepperoni pizza, as the item stands when it opens. */
const STORED_PEPPERONI_COST_REQUEST: CostPreviewRequest = {
    sizes: [
        { key: "S", price: 3.5, keetaPrice: 3.9, lines: [{ componentId: 7, amount: 90 }, { componentId: 8, amount: 40 }] },
        { key: "M", price: 4.5, keetaPrice: 4.95, lines: [{ componentId: 7, amount: 120 }, { componentId: 8, amount: 55 }] },
        { key: "L", price: 5.5, keetaPrice: 5.99, lines: [{ componentId: 7, amount: 160 }, { componentId: 8, amount: 75 }] },
    ],
};

describe("ItemEditor: the recipe of a stored item", () => {
    it("shows the recipe the item has, a row per ingredient with an amount per size", async () => {
        await renderLoaded(10);

        expect(screen.getByTestId("menu-recipe-row-7")).toBeTruthy();
        expect(screen.getByTestId("menu-recipe-row-8")).toBeTruthy();
        expect(field("menu-recipe-amount-7-S").value).toBe("90");
        expect(field("menu-recipe-amount-8-L").value).toBe("75");
        openRecipeMenu(7);
        expect(recipeSwitches(7)).toHaveLength(2);
    });

    it("reads the ingredient list once it opens", async () => {
        await renderLoaded(10);

        await waitFor(() => expect(mockFetchIngredients).toHaveBeenCalledTimes(1));
    });

    it("sends the recipe back unchanged when only a price was edited", async () => {
        await renderLoaded(10);
        change("menu-item-price-M", "4.6");

        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        const line = (componentId: number, amount: number, deletable: boolean) => ({ componentId, amount, deletable, showToCustomer: true });
        expect(mockUpdate.mock.calls[0][1].sizes.map(row => row.recipe)).toEqual([
            [line(7, 90, false), line(8, 40, true)],
            [line(7, 120, false), line(8, 55, true)],
            [line(7, 160, false), line(8, 75, true)],
        ]);
    });

    it("sends an edited amount, a comma read as the decimal point, in that size only", async () => {
        await renderLoaded(10);

        commitAmount(7, "M", "125,5");
        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        const amounts = mockUpdate.mock.calls[0][1].sizes.map(row => row.recipe.map(line => line.amount));
        expect(amounts).toEqual([[90, 40], [125.5, 55], [160, 75]]);
    });

    it("takes a size out of an ingredient's use when its amount is emptied", async () => {
        await renderLoaded(10);

        commitAmount(8, "L", "");
        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1].sizes.map(row => row.recipe.map(line => line.componentId))).toEqual([[7, 8], [7, 8], [7]]);
    });

    it("sends a removed ingredient in no size", async () => {
        await renderLoaded(10);

        openRecipeMenu(8);
        click("menu-recipe-remove-8");
        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1].sizes.map(row => row.recipe.map(line => line.componentId))).toEqual([[7], [7], [7]]);
    });

    it("sends the flags the owner set, hiding an ingredient also making it unremovable, on every size", async () => {
        await renderLoaded(10);

        openRecipeMenu(7);
        click("menu-recipe-removable-7");
        openRecipeMenu(8);
        click("menu-recipe-shown-8");
        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        for (const row of mockUpdate.mock.calls[0][1].sizes) {
            expect(row.recipe[0]).toMatchObject({ componentId: 7, deletable: true, showToCustomer: true });
            expect(row.recipe[1]).toMatchObject({ componentId: 8, deletable: false, showToCustomer: false });
        }
    });

    it("counts a change to the recipe as a change, so closing asks first", async () => {
        const { onClose } = await renderLoaded(10);
        commitAmount(7, "S", "95");

        click("menu-item-cancel");

        expect(await screen.findByTestId("menu-item-discard-sheet")).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("locks the whole recipe for an archived item", async () => {
        await renderLoaded(13);

        expect(field("menu-recipe-amount-7-S").disabled).toBe(true);
        expect(field("menu-recipe-add").disabled).toBe(true);
        openRecipeMenu(7);
        expect(screen.getByTestId("menu-recipe-remove-7").hasAttribute("disabled")).toBe(true);
        expect(switchOf("menu-recipe-shown-7").disabled).toBe(true);
    });

    it("locks the whole recipe while a save is in flight, so an edit cannot be lost to the answer", async () => {
        const pending = deferred<MenuItemGroupTO>();
        mockUpdate.mockReturnValue(pending.promise);
        await renderLoaded(10);
        click("menu-item-submit");
        await waitFor(() => expect(submitButton().hasAttribute("disabled")).toBe(true));

        expect(field("menu-recipe-amount-7-S").disabled).toBe(true);
        expect(field("menu-recipe-add").disabled).toBe(true);
        openRecipeMenu(7);
        expect(screen.getByTestId("menu-recipe-remove-7").hasAttribute("disabled")).toBe(true);
        expect(switchOf("menu-recipe-shown-7").disabled).toBe(true);
        openRecipeMenu(8);
        expect(switchOf("menu-recipe-removable-8").disabled).toBe(true);
        await act(async () => {
            pending.resolve(makeGroup());
            await pending.promise;
        });

        await expectClosed();
    });
});

describe("ItemEditor: the recipe of a new item", () => {
    beforeEach(() => {
        listIngredients();
    });

    it("starts with no ingredient, and the picker to add one", async () => {
        renderEditor();
        await act(async () => undefined);

        expect(screen.queryAllByTestId(/^menu-recipe-row-\d+$/)).toHaveLength(0);
        expect(screen.getByTestId("menu-recipe-add")).toBeTruthy();
    });

    it("sends the exact create body with the recipe built in the grid: the array order is the position", async () => {
        renderEditor();
        fillNewPizza();
        await addToRecipe("Mozzarella");
        await addToRecipe("Pepperoni");
        commitAmount(7, "S", "90");
        commitAmount(7, "M", "120,5");
        commitAmount(7, "L", "160");
        commitAmount(8, "M", "55");
        commitAmount(8, "L", "75");

        click("menu-item-submit");

        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        const expected: ItemGroupSaveRequest = {
            category: "Pizzas",
            name: "Truffle Pizza",
            nameAr: "بيتزا ترافل",
            description: null,
            descriptionAr: null,
            bestSeller: false,
            isNew: false,
            photoId: null,
            clearPhoto: false,
            sizes: [
                { menuItemId: null, size: "S", price: 3.5, keetaPrice: 3.9, recipe: [{ componentId: 7, amount: 90, deletable: false, showToCustomer: true }] },
                {
                    menuItemId: null,
                    size: "M",
                    price: 4.5,
                    keetaPrice: 4.95,
                    recipe: [
                        { componentId: 7, amount: 120.5, deletable: false, showToCustomer: true },
                        { componentId: 8, amount: 55, deletable: true, showToCustomer: true },
                    ],
                },
                {
                    menuItemId: null,
                    size: "L",
                    price: 5.5,
                    keetaPrice: 5.99,
                    recipe: [
                        { componentId: 7, amount: 160, deletable: false, showToCustomer: true },
                        { componentId: 8, amount: 75, deletable: true, showToCustomer: true },
                    ],
                },
            ],
            visibleBranchIds: [],
            onKeeta: true,
        };
        expect(mockCreate.mock.calls[0][0]).toEqual(expected);
    });

    it("starts an ingredient flagged as its defaults say, and a new item's rows keep those flags", async () => {
        renderEditor();
        await addToRecipe("Olives · Black olives");

        openRecipeMenu(9);
        expect(switchOf("menu-recipe-shown-9").checked).toBe(true);
        expect(switchOf("menu-recipe-removable-9").checked).toBe(true);
        await addToRecipe("Mozzarella");
        openRecipeMenu(7);
        expect(switchOf("menu-recipe-removable-7").checked).toBe(false);
    });

    it("lists each ingredient once: one in the recipe leaves the picker", async () => {
        renderEditor();
        await addToRecipe("Mozzarella");

        fireEvent.focus(field("menu-recipe-add"));
        const options = await screen.findAllByRole("option");

        expect(options.map(option => option.textContent)).toEqual(["Olives · Black olives", "Pepperoni"]);
    });

    it("holds the save of an ingredient with no amount, says so beside it and at the top, and sends nothing", async () => {
        renderEditor();
        fillNewPizza();
        await addToRecipe("Mozzarella");
        expect(screen.queryByTestId("menu-recipe-row-error-7")).toBeNull();

        click("menu-item-submit");

        expect((await screen.findByTestId("menu-item-fix")).textContent).toBe("Fix the highlighted fields first.");
        expect(textOf("menu-recipe-row-error-7")).toBe("Enter an amount for at least one size, or remove the ingredient.");
        expect(mockCreate).not.toHaveBeenCalled();
    });

    it("lets the save through once the row has an amount, in one size or more", async () => {
        renderEditor();
        fillNewPizza();
        await addToRecipe("Mozzarella");
        click("menu-item-submit");
        await screen.findByTestId("menu-recipe-row-error-7");

        commitAmount(7, "M", "120");

        expect(screen.queryByTestId("menu-recipe-row-error-7")).toBeNull();
        expect(screen.queryByTestId("menu-item-fix")).toBeNull();
        click("menu-item-submit");
        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        expect(mockCreate.mock.calls[0][0].sizes.map(row => row.recipe.length)).toEqual([0, 1, 0]);
    });

    it("lets the owner remove the ingredient instead of filling it in", async () => {
        renderEditor();
        fillNewPizza();
        await addToRecipe("Mozzarella");
        click("menu-item-submit");
        await screen.findByTestId("menu-recipe-row-error-7");

        openRecipeMenu(7);
        click("menu-recipe-remove-7");

        expect(screen.queryByTestId("menu-recipe-row-7")).toBeNull();
        expect(screen.queryByTestId("menu-item-fix")).toBeNull();
        click("menu-item-submit");
        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    });

    it.each([
        ["0", "Must be more than 0."],
        ["-2", "Cannot be below 0."],
        ["lots", "Enter a number, such as 3.5."],
        ["1.23456", "Use at most 4 decimals."],
    ])("refuses the amount %s with its reason, once Save was pressed", async (text, reason) => {
        renderEditor();
        fillNewPizza();
        await addToRecipe("Mozzarella");
        commitAmount(7, "S", text);
        expect(screen.queryByTestId("menu-recipe-row-error-7")).toBeNull();

        click("menu-item-submit");

        expect((await screen.findByTestId("menu-recipe-row-error-7")).textContent).toBe(reason);
        expect(field("menu-recipe-amount-7-S").getAttribute("aria-invalid")).toBe("true");
        expect(mockCreate).not.toHaveBeenCalled();
    });

    it("keeps the ingredients but drops the amounts of the sizes that are gone when the category changes", async () => {
        renderEditor({ initialCategory: "Pizzas" });
        fillNewPizza();
        await addToRecipe("Mozzarella");
        commitAmount(7, "S", "90");
        commitAmount(7, "M", "120");

        chooseCategory("Sides");

        expect(screen.getByTestId("menu-recipe-row-7")).toBeTruthy();
        expect(field("menu-recipe-amount-7-single").value).toBe("");
        expect(screen.queryByTestId("menu-recipe-amount-7-S")).toBeNull();
        change("menu-item-price-single", "1.8");
        change("menu-item-keeta-single", "1.9");
        click("menu-item-submit");
        expect(await screen.findByTestId("menu-recipe-row-error-7")).toBeTruthy();
        expect(mockCreate).not.toHaveBeenCalled();
    });
});

describe("ItemEditor: a recipe row when a new item changes category", () => {
    beforeEach(() => {
        listIngredients();
    });

    it("gives a row that has no amount yet the cell of the new category's one size in place of the pizza's three", async () => {
        renderEditor({ initialCategory: "Pizzas" });
        await addToRecipe("Mozzarella");
        expect(field("menu-recipe-amount-7-S").value).toBe("");

        // Brick Pizzas keep the switches, so the size cells are all that tells the untouched row to redraw.
        chooseCategory("Brick Pizzas");

        expect(screen.queryByTestId("menu-recipe-amount-7-S")).toBeNull();
        expect(screen.queryByTestId("menu-recipe-amount-7-L")).toBeNull();
        expect(field("menu-recipe-amount-7-single").value).toBe("");
    });
});

describe("ItemEditor: the categories whose customers see no removal options", () => {
    it("shows no switch for a Sides item, and says why once", async () => {
        await renderLoaded(30);

        openRecipeMenu(7);
        expect(recipeSwitches(7)).toHaveLength(0);
        expect(screen.getAllByTestId("menu-recipe-info")).toHaveLength(1);
        expect(field("menu-recipe-amount-7-single").value).toBe("120");
        expect(screen.getByTestId("menu-recipe-remove-7")).toBeTruthy();
    });

    it("sends the stored flags of a Sides line unchanged", async () => {
        await renderLoaded(30);
        change("menu-item-price-single", "1,8");

        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1].sizes[0].recipe).toEqual([{ componentId: 7, amount: 120, deletable: false, showToCustomer: true }]);
    });

    it("gives a line added to a Sides item the ingredient's defaults, though no switch shows them", async () => {
        listIngredients();
        await renderLoaded(30);
        await addToRecipe("Pepperoni");
        commitAmount(8, "single", "30");

        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1].sizes[0].recipe).toEqual([
            { componentId: 7, amount: 120, deletable: false, showToCustomer: true },
            { componentId: 8, amount: 30, deletable: true, showToCustomer: true },
        ]);
    });

    it("shows the switches again for a category that has them", async () => {
        await renderLoaded(10);

        expect(screen.queryByTestId("menu-recipe-info")).toBeNull();
    });
});

describe("ItemEditor: a combo", () => {
    it("shows the note instead of a recipe, with no picker, and no cost to show", async () => {
        await renderLoaded(14);

        expect(await hintTextOf("menu-recipe-info")).toBe("Combo deals have no recipe: their cost comes from the items the customer picks.");
        expect(screen.queryByTestId("menu-recipe-add")).toBeNull();
        expect(textOf("menu-cost-no-recipe")).toBe("No recipe, so no cost to show.");
        expect(screen.queryByTestId("menu-cost-strip")).toBeNull();
    });

    it("sends no recipe in any size", async () => {
        await renderLoaded(14);
        change("menu-item-description", "Two pizzas and a drink");

        click("menu-item-submit");

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1].sizes.every(row => row.recipe.length === 0)).toBe(true);
    });

    it("asks the server for no cost", async () => {
        await renderLoaded(14);

        await act(async () => {
            await new Promise(resolve => setTimeout(resolve, 600));
        });

        expect(mockPreview).not.toHaveBeenCalled();
    });
});

describe("ItemEditor: creating an ingredient from the recipe", () => {
    const TRUFFLE_OIL = makeIngredient({ id: 20, name: "Truffle oil", unit: "GRAMS", defaultDeletable: false, defaultShowToCustomer: true, usedByLines: 0 });

    beforeEach(() => {
        listIngredients();
        mockCreateIngredient.mockResolvedValue(TRUFFLE_OIL);
    });

    async function askToCreate(typed: string): Promise<void> {
        fireEvent.focus(field("menu-recipe-add"));
        change("menu-recipe-add", typed);
        fireEvent.click(await screen.findByRole("option", { name: `Create “${typed.trim().replace(/\s+/g, " ")}”…` }));
    }

    it("opens an empty ingredient sheet with the typed name, over the editor", async () => {
        renderEditor();

        await askToCreate("  Truffle   oil ");

        const sheet = await screen.findByTestId("menu-ingredient-sheet");
        expect(within(sheet).getByText("Add ingredient")).toBeTruthy();
        expect(field("menu-ingredient-name").value).toBe("Truffle oil");
        expect(screen.getByTestId("menu-item-editor")).toBeTruthy();
    });

    it("adds the ingredient to the recipe as a new row once it is saved, and closes the sheet", async () => {
        renderEditor();
        await askToCreate("Truffle oil");
        await screen.findByTestId("menu-ingredient-sheet");

        click("menu-ingredient-save");

        expect(await screen.findByTestId("menu-recipe-row-20")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-sheet")).toBeNull());
        const expected: IngredientRequest = {
            name: "Truffle oil",
            unit: "GRAMS",
            label: null,
            labelAr: null,
            defaultDeletable: false,
            defaultShowToCustomer: true,
            productId: null,
            manualCost: null,
        };
        expect(mockCreateIngredient).toHaveBeenCalledWith(expected);
        expect(field("menu-recipe-amount-20-S").value).toBe("");
    });

    it("adds it once, and no longer offers it in the picker", async () => {
        renderEditor();
        await askToCreate("Truffle oil");
        await screen.findByTestId("menu-ingredient-sheet");
        click("menu-ingredient-save");
        await screen.findByTestId("menu-recipe-row-20");
        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-sheet")).toBeNull());

        fireEvent.focus(field("menu-recipe-add"));
        const options = await screen.findAllByRole("option");

        expect(screen.getAllByTestId("menu-recipe-row-20")).toHaveLength(1);
        expect(options.map(option => option.textContent)).toEqual(["Mozzarella", "Olives · Black olives", "Pepperoni"]);
    });

    it("adds no row when the sheet is cancelled", async () => {
        renderEditor();
        await askToCreate("Truffle oil");
        await screen.findByTestId("menu-ingredient-sheet");

        click("menu-ingredient-cancel");

        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-sheet")).toBeNull());
        expect(screen.queryByTestId("menu-recipe-row-20")).toBeNull();
        expect(mockCreateIngredient).not.toHaveBeenCalled();
    });

    it("adds no row when the server refuses the ingredient, and keeps the sheet open with the reason", async () => {
        mockCreateIngredient.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "An ingredient called Truffle oil already exists"));
        renderEditor();
        await askToCreate("Truffle oil");
        await screen.findByTestId("menu-ingredient-sheet");

        click("menu-ingredient-save");

        await waitFor(() => expect(screen.getByTestId("menu-ingredient-sheet").textContent).toContain("An ingredient called Truffle oil already exists"));
        expect(screen.queryByTestId("menu-recipe-row-20")).toBeNull();
    });

    it("lets the owner fill in the new row and save the item with it", async () => {
        renderEditor();
        fillNewPizza();
        await askToCreate("Truffle oil");
        await screen.findByTestId("menu-ingredient-sheet");
        click("menu-ingredient-save");
        await screen.findByTestId("menu-recipe-row-20");
        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-sheet")).toBeNull());
        commitAmount(20, "M", "5");

        click("menu-item-submit");

        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        expect(mockCreate.mock.calls[0][0].sizes[1].recipe).toEqual([{ componentId: 20, amount: 5, deletable: false, showToCustomer: true }]);
    });
});

describe("ItemEditor: the live cost", () => {
    afterEach(() => {
        jest.useRealTimers();
    });

    /** Lets the clock run on, the way a wait in a test does, inside the act the updates it causes need. */
    async function pass(milliseconds: number): Promise<void> {
        await act(async () => {
            jest.advanceTimersByTime(milliseconds);
        });
    }

    it("asks for the cost of the item once it has loaded, not before and not twice", async () => {
        jest.useFakeTimers();
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");

        await pass(300);
        expect(mockPreview).not.toHaveBeenCalled();
        await pass(1000);

        expect(mockPreview).toHaveBeenCalledTimes(1);
        expect(mockPreview.mock.calls[0][0]).toEqual(STORED_PEPPERONI_COST_REQUEST);
    });

    it("asks again 400 ms after an amount is committed, with the item as it now stands", async () => {
        jest.useFakeTimers();
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");
        await pass(1000);
        expect(mockPreview).toHaveBeenCalledTimes(1);

        commitAmount(7, "S", "95");
        await pass(399);
        expect(mockPreview).toHaveBeenCalledTimes(1);
        await pass(1);

        expect(mockPreview).toHaveBeenCalledTimes(2);
        expect(mockPreview.mock.calls[1][0].sizes[0]).toEqual({
            key: "S",
            price: 3.5,
            keetaPrice: 3.9,
            lines: [{ componentId: 7, amount: 95 }, { componentId: 8, amount: 40 }],
        });
        expect(mockPreview.mock.calls[1][0].sizes.slice(1)).toEqual(STORED_PEPPERONI_COST_REQUEST.sizes.slice(1));
    });

    it("asks once, 400 ms after the last keystroke, while a price is typed", async () => {
        jest.useFakeTimers();
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");
        await pass(1000);
        mockPreview.mockClear();

        for (const price of ["4", "4.5", "4.7"]) {
            change("menu-item-price-M", price);
            await pass(300);
        }
        expect(mockPreview).not.toHaveBeenCalled();
        await pass(100);

        expect(mockPreview).toHaveBeenCalledTimes(1);
        expect(mockPreview.mock.calls[0][0].sizes[1]).toMatchObject({ key: "M", price: 4.7 });
    });

    it("does not ask again after a save that leaves everything the cost depends on as it was", async () => {
        jest.useFakeTimers();
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-item-name");
        await pass(1000);
        expect(mockPreview).toHaveBeenCalledTimes(1);

        change("menu-item-description", "Spicy");
        click("menu-item-submit");
        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        await pass(2000);

        expect(mockPreview).toHaveBeenCalledTimes(1);
    });

    it("asks nothing for a new item until an ingredient has an amount, then asks about the sizes that have one", async () => {
        listIngredients();
        jest.useFakeTimers();
        renderEditor();
        fillNewPizza();
        await addToRecipe("Mozzarella");
        await pass(1000);
        expect(mockPreview).not.toHaveBeenCalled();

        commitAmount(7, "M", "120");
        await pass(400);

        expect(mockPreview).toHaveBeenCalledTimes(1);
        expect(mockPreview.mock.calls[0][0]).toEqual({
            sizes: [{ key: "M", price: 4.5, keetaPrice: 4.95, lines: [{ componentId: 7, amount: 120 }] }],
        });
    });

    it("asks nothing once the last ingredient is removed, and goes back to asking for ingredients", async () => {
        mockPreview.mockResolvedValue({ sizes: [{ key: "single", lines: [makeCostLine()], summary: makeCostSummary() }] });
        jest.useFakeTimers();
        renderEditor({ groupId: 30 });
        await screen.findByTestId("menu-item-name");
        await pass(1000);
        expect(mockPreview).toHaveBeenCalledTimes(1);
        await screen.findByTestId("menu-cost-single-total");

        openRecipeMenu(7);
        click("menu-recipe-remove-7");
        await pass(2000);

        expect(mockPreview).toHaveBeenCalledTimes(1);
        expect(textOf("menu-cost-empty")).toBe("Add ingredients to see the cost.");
        expect(screen.queryByTestId("menu-cost-size-single")).toBeNull();
    });

    it("shows what the server worked out in the Cost card and, for a phone, in the strip", async () => {
        mockPreview.mockResolvedValue({
            sizes: [
                { key: "S", lines: [makeCostLine()], summary: makeCostSummary({ totalCost: 0.9, margin: 2.6, foodCostPercent: 25.7 }) },
                { key: "M", lines: [makeCostLine()], summary: makeCostSummary({ totalCost: 1.2, margin: -0.2, foodCostPercent: 26.7 }) },
            ],
        });
        renderEditor({ groupId: 10 });

        expect(await screen.findByTestId("menu-cost-S-total", {}, { timeout: 3000 })).toBeTruthy();

        expect(textOf("menu-cost-S-total")).toBe("0.900");
        expect(textOf("menu-cost-S-food-cost")).toBe("25.7%");
        expect(screen.getByTestId("menu-cost-M-margin").getAttribute("data-negative")).toBe("true");
        expect(textOf("menu-cost-size-L")).toContain("No ingredients in this size.");
        expect(textOf("menu-cost-strip-S")).toBe("S 25.7%");
        expect(textOf("menu-cost-strip-M")).toBe("M 26.7%");
        expect(textOf("menu-cost-strip-L")).toBe("L —");
    });

    it("keeps the last figures, dimmed, while the next ones are worked out", async () => {
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-cost-S-total", {}, { timeout: 3000 });
        mockPreview.mockReturnValue(new Promise(() => undefined));

        commitAmount(7, "S", "95");

        expect(textOf("menu-cost-S-total")).toBe("0.900");
        // eslint-disable-next-line testing-library/no-node-access -- the busy region is the figures' wrapper, which has no test id of its own
        const region = screen.getByTestId("menu-cost-S-total").closest("[aria-busy]");
        expect(region?.getAttribute("aria-busy")).toBe("true");
        expect(screen.getByTestId("menu-cost-strip").getAttribute("aria-busy")).toBe("true");
    });

    it("shows a failure to work out the cost with Retry, and a Retry that asks at once", async () => {
        mockPreview.mockRejectedValueOnce(new MenuAdminApiError(502, null, "Request failed (HTTP 502)"));
        renderEditor({ groupId: 10 });

        const alert = await screen.findByTestId("menu-cost-error", {}, { timeout: 3000 });
        expect(alert.textContent).toContain("Could not work out the cost: Request failed (HTTP 502)");
        fireEvent.click(screen.getByTestId("menu-cost-retry"));

        await waitFor(() => expect(screen.queryByTestId("menu-cost-error")).toBeNull());
        expect(mockPreview).toHaveBeenCalledTimes(2);
        expect(await screen.findByTestId("menu-cost-S-total")).toBeTruthy();
    });

    it("puts the strip above the footer, outside it, and not in the Cost card", async () => {
        await renderLoaded(10);

        const strip = screen.getByTestId("menu-cost-strip");
        const footer = screen.getByTestId("menu-item-footer");
        expect(strip.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(footer.contains(strip)).toBe(false);
        expect(screen.getByTestId("menu-cost").contains(strip)).toBe(false);
    });

    it("shows no strip before the item has loaded", () => {
        mockFetchItem.mockReturnValue(new Promise(() => undefined));
        renderEditor({ groupId: 10 });

        expect(screen.queryByTestId("menu-cost-strip")).toBeNull();
    });
});

describe("ItemEditor: a warning in the cost", () => {
    const MOZZARELLA_UNPRICED = makeIngredient({ id: 7, name: "Mozzarella", productId: null, productName: null, productPrice: null, costSource: "MISSING", unitCost: 0 });

    function missingCostFor(componentId: number): void {
        mockPreview.mockResolvedValue({
            sizes: [
                {
                    key: "S",
                    lines: [makeCostLine({ componentId, componentName: "Mozzarella", costSource: "MISSING", unitCost: 0, lineCost: 0 })],
                    summary: makeCostSummary({
                        complete: false,
                        warnings: [{ code: "COMPONENT_COST_MISSING", componentId, message: "No cost for component 7" }],
                    }),
                },
            ],
        });
    }

    beforeEach(() => {
        missingCostFor(7);
        mockFetchIngredients.mockResolvedValue([MOZZARELLA_UNPRICED, OLIVES, PEPPERONI_INGREDIENT]);
    });

    it("names the ingredient and opens its sheet from the link", async () => {
        renderEditor({ groupId: 10 });
        const warning = await screen.findByTestId("menu-cost-warning-0", {}, { timeout: 3000 });
        expect(warning.textContent).toContain("No cost: Mozzarella");

        click("menu-cost-warning-0-open");

        const sheet = await screen.findByTestId("menu-ingredient-sheet");
        expect(within(sheet).getByText("Edit ingredient")).toBeTruthy();
        expect(field("menu-ingredient-name").value).toBe("Mozzarella");
        expect(screen.getByTestId("menu-item-editor")).toBeTruthy();
    });

    it("asks for the cost again once the ingredient is saved, and adds no row", async () => {
        mockUpdateIngredient.mockResolvedValue(makeIngredient({ id: 7, name: "Mozzarella", manualCost: 4.5, costSource: "MANUAL", unitCost: 0.0045 }));
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-cost-warning-0", {}, { timeout: 3000 });
        expect(mockPreview).toHaveBeenCalledTimes(1);
        click("menu-cost-warning-0-open");
        await screen.findByTestId("menu-ingredient-sheet");
        change("menu-ingredient-manual-cost", "4.5");

        click("menu-ingredient-save");

        await waitFor(() => expect(mockUpdateIngredient).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(mockPreview).toHaveBeenCalledTimes(2), { timeout: 3000 });
        expect(screen.getAllByTestId(/^menu-recipe-row-\d+$/)).toHaveLength(2);
    });

    it("does not put the ingredient a warning is about into the recipe when it is saved from there: only a new one joins", async () => {
        // A warning can be about an ingredient the item does not list itself, such as one inside a batch recipe.
        missingCostFor(9);
        mockUpdateIngredient.mockResolvedValue(makeIngredient({ id: 9, name: "Olives", unit: "PIECES", manualCost: 0.05, costSource: "MANUAL", unitCost: 0.05 }));
        renderEditor({ groupId: 10 });
        const warning = await screen.findByTestId("menu-cost-warning-0", {}, { timeout: 3000 });
        expect(warning.textContent).toContain("No cost: Olives");
        click("menu-cost-warning-0-open");
        await screen.findByTestId("menu-ingredient-sheet");
        change("menu-ingredient-manual-cost", "0.05");

        click("menu-ingredient-save");

        await waitFor(() => expect(mockUpdateIngredient).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-sheet")).toBeNull());
        expect(screen.queryByTestId("menu-recipe-row-9")).toBeNull();
        expect(screen.getAllByTestId(/^menu-recipe-row-\d+$/)).toHaveLength(2);
    });

    it("does not touch the recipe when the sheet is closed without saving", async () => {
        renderEditor({ groupId: 10 });
        await screen.findByTestId("menu-cost-warning-0", {}, { timeout: 3000 });
        click("menu-cost-warning-0-open");
        await screen.findByTestId("menu-ingredient-sheet");

        click("menu-ingredient-cancel");

        await waitFor(() => expect(screen.queryByTestId("menu-ingredient-sheet")).toBeNull());
        expect(mockUpdateIngredient).not.toHaveBeenCalled();
        expect(screen.getAllByTestId(/^menu-recipe-row-\d+$/)).toHaveLength(2);
    });
});

describe("ItemEditor: modifier groups switched off", () => {
    it("has no Our channels row and no sheet, only the Keeta part", async () => {
        await renderLoaded(10);

        expect(screen.getByTestId("menu-item-modifiers")).toBeTruthy();
        expect(screen.queryByTestId("menu-item-modifiers-ours")).toBeNull();
        expect(screen.queryByTestId("menu-item-modifiers-edit-groups")).toBeNull();
        expect(screen.queryByTestId("stub-item-modifier-groups")).toBeNull();
        expect(jest.mocked(ItemModifiersSheet)).not.toHaveBeenCalled();
    });

    it("has no Our channels row while the flag is loading", async () => {
        mockFeature.mockReturnValue({ loading: true, enabled: false });

        await renderLoaded(10);

        expect(screen.getByTestId("menu-item-modifiers")).toBeTruthy();
        expect(screen.queryByTestId("menu-item-modifiers-ours")).toBeNull();
    });
});

describe("ItemEditor: modifier groups sheet", () => {
    beforeEach(() => {
        mockFeature.mockReturnValue({ loading: false, enabled: true });
    });

    it("opens the sheet for the item's group from Edit modifier groups, and closing returns to the editor", async () => {
        await renderLoaded(10);
        expect(screen.queryByTestId("stub-item-modifier-groups")).toBeNull();

        click("menu-item-modifiers-edit-groups");

        expect(screen.getByTestId("stub-item-modifier-groups").getAttribute("data-item")).toBe("10");
        click("stub-item-modifier-groups-close");
        await waitFor(() => expect(screen.queryByTestId("stub-item-modifier-groups")).toBeNull());
        expect(screen.getByTestId("menu-item-name")).toBeTruthy();
    });

    it("chooses a new item's groups on the page itself, and never mounts the sheet", async () => {
        renderEditor();

        expect(await screen.findByTestId("new-item-modifiers")).toBeTruthy();
        expect(screen.queryByTestId("menu-item-modifiers-edit-groups")).toBeNull();
        expect(screen.queryByTestId("stub-item-modifier-groups")).toBeNull();
    });
});

describe("ItemEditor: the modifier groups of a new item", () => {
    const SAUCES = makeModifierGroupSummary({ id: 60, name: "Sauces", priority: 60, attachments: [] });

    beforeEach(() => {
        mockFeature.mockReturnValue({ loading: false, enabled: true });
        jest.mocked(fetchModifierGroups).mockResolvedValue([...CONVERTED_GROUPS, SAUCES]);
        jest.mocked(fetchModifierTargets).mockResolvedValue(makeModifierTargets());
    });

    async function pickSauces(): Promise<void> {
        click("new-item-add-group");
        fireEvent.click(await screen.findByRole("option", { name: "Sauces" }));
        await screen.findByTestId("new-item-group-60");
    }

    it("creates the item with a picked group and without a switched-off one, in one request", async () => {
        renderEditor();
        fillNewPizza();
        fireEvent.click(await screen.findByTestId("new-item-group-switch-4"));
        await pickSauces();

        click("menu-item-submit");
        await expectClosed();

        expect(mockCreate.mock.calls[0][0].modifiers).toEqual({
            overrides: [{ groupId: 4, hidden: true, priority: null, min: null, max: null, options: [] }],
            itemGroupIds: [60],
        });
    });

    it("says nothing about modifiers when nothing was changed, or a picked group was taken off again", async () => {
        renderEditor();
        fillNewPizza();
        await screen.findByTestId("new-item-group-4");
        await pickSauces();
        click("new-item-group-remove-60");

        click("menu-item-submit");
        await expectClosed();

        expect("modifiers" in mockCreate.mock.calls[0][0]).toBe(false);
    });

    it("adds a group made on the page to the item, which stays as it was typed", async () => {
        jest.mocked(createModifierGroup).mockResolvedValue(makeModifierGroup({ id: 77, name: "Dips", attachments: [], options: [] }));
        renderEditor();
        fillNewPizza();
        await screen.findByTestId("new-item-group-4");

        click("new-item-new-group");
        await screen.findByTestId("menu-modifier-group-rule");
        change("menu-modifier-group-name", "Dips");
        click("menu-modifier-group-save");

        expect((await screen.findByTestId("new-item-group-77")).textContent).toContain("Dips");
        click("menu-item-submit");
        await expectClosed();
        expect(mockCreate.mock.calls[0][0].modifiers).toEqual({ overrides: [], itemGroupIds: [77] });
        expect(mockCreate.mock.calls[0][0].name).toBe("Truffle Pizza");
    });

    it("shows a failed read with Retry", async () => {
        jest.mocked(fetchModifierGroups).mockRejectedValueOnce(new MenuAdminApiError(500, null, "Server is down"));
        renderEditor();

        expect((await screen.findByTestId("new-item-modifiers-error")).textContent).toContain("Server is down");
        click("new-item-modifiers-retry");

        expect(await screen.findByTestId("new-item-group-4")).toBeTruthy();
        expect(screen.queryByTestId("new-item-modifiers-error")).toBeNull();
    });
});

describe("ItemEditor: a refused save", () => {
    const original = Element.prototype.scrollIntoView;
    const scrolled = jest.fn<void, [string]>();

    beforeEach(() => {
        scrolled.mockClear();
        Element.prototype.scrollIntoView = function (this: Element): void {
            scrolled(this.textContent ?? "");
        };
    });
    afterEach(() => {
        Element.prototype.scrollIntoView = original;
    });

    it("brings the message into view on every press, for a missing field and for a server refusal", async () => {
        renderEditor();
        click("menu-item-submit");
        await waitFor(() => expect(scrolled).toHaveBeenCalledTimes(1));
        expect(scrolled.mock.calls[0][0]).toBe("Fix the highlighted fields first.");

        fillNewPizza();
        mockCreate.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Server is down"));
        click("menu-item-submit");
        await waitFor(() => expect(scrolled).toHaveBeenCalledTimes(2));
        expect(scrolled.mock.calls[1][0]).toContain("Server is down");
    });
});
