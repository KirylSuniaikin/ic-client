import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { AddonsSection } from "./AddonsSection";
import { useAddons } from "../../hooks/useAddons";
import {
    archiveExtra,
    archiveTopping,
    createExtra,
    fetchExtras,
    fetchToppings,
    reorderExtras,
    reorderToppings,
    restoreExtra,
    restoreTopping,
    updateExtra,
    updateTopping,
} from "../../../../../shared/api/menuAdmin";
import { MenuAdminApiError } from "../../types";
import type { ExtraGroupTO } from "../../types";
import { OWN_MENU_PHOTO_PATH } from "../../../../../shared/utils/imageMap";
import { makeExtraGroup, makeTopping } from "../../menuEditorFixtures.testutil";
import { dragBy, installPointerEvents, mockBoxes, stubPointerCapture } from "../../../_shared/sortableDrag.testutil";

jest.mock("../../../../../shared/api/menuAdmin");

installPointerEvents();

const mockFetchExtras = jest.mocked(fetchExtras);
const mockFetchToppings = jest.mocked(fetchToppings);
const mockReorderExtras = jest.mocked(reorderExtras);
const mockReorderToppings = jest.mocked(reorderToppings);
const mockCreateExtra = jest.mocked(createExtra);
const mockUpdateExtra = jest.mocked(updateExtra);
const mockArchiveExtra = jest.mocked(archiveExtra);
const mockRestoreExtra = jest.mocked(restoreExtra);
const mockRestoreTopping = jest.mocked(restoreTopping);
const mockUpdateTopping = jest.mocked(updateTopping);
const mockArchiveTopping = jest.mocked(archiveTopping);

const OWN_PHOTO = `https://api.example.com${OWN_MENU_PHOTO_PATH}12.jpg`;
const LEGACY_LINK = "https://i.postimg.cc/abc123/old-photo.jpg";

const CHEESE = makeExtraGroup({
    groupId: 20,
    name: "Extra Cheese",
    nameAr: "جبنة إضافية",
    photo: OWN_PHOTO,
    position: 1,
    sizes: [
        { extraId: 201, size: "S", price: 0.3, keetaPrice: 0.35, available: true },
        { extraId: 202, size: "M", price: 0.4, keetaPrice: 0.45, available: true },
        { extraId: 203, size: "L", price: 0.5, keetaPrice: 0.55, available: true },
    ],
});
const BACON = makeExtraGroup({
    groupId: 21,
    name: "Bacon",
    nameAr: null,
    photo: null,
    position: 2,
    sizes: [
        { extraId: 211, size: "S", price: 0.25, keetaPrice: null, available: true },
        { extraId: 212, size: "M", price: 0.35, keetaPrice: 0.4, available: false },
        { extraId: 213, size: "L", price: 0.45, keetaPrice: 0.5, available: false },
    ],
});
const OLIVES = makeExtraGroup({
    groupId: 22,
    name: "Olives",
    nameAr: "زيتون",
    photo: null,
    position: 3,
    sizes: [
        { extraId: 221, size: "S", price: 0.2, keetaPrice: 0.25, available: false },
        { extraId: 222, size: "M", price: 0.3, keetaPrice: 0.35, available: false },
        { extraId: 223, size: "L", price: 0.4, keetaPrice: 0.45, available: false },
    ],
});
const OLD_MUSHROOMS = makeExtraGroup({ groupId: 23, name: "Old Mushrooms", nameAr: null, position: 4, archived: true });

const RANCH = makeTopping({
    id: 30,
    name: "Ranch Drizzle",
    nameAr: "صوص رانش",
    photo: "https://i.postimg.cc/abc123/ranch.jpg",
    price: 0.3,
    keetaPrice: 0.35,
    available: true,
    position: 1,
});
const GARLIC = makeTopping({ id: 31, name: "Garlic Drizzle", nameAr: null, photo: null, price: 0.25, keetaPrice: null, available: false, position: 2 });
const OLD_PESTO = makeTopping({ id: 32, name: "Old Pesto", nameAr: null, position: 3, archived: true });

function Harness(): React.JSX.Element {
    const addons = useAddons();
    return <AddonsSection addons={addons} />;
}

async function renderLoaded(): Promise<void> {
    render(<Harness />);
    await screen.findByTestId("menu-extra-row-20");
}

function rowNames(kind: "extra" | "drizzle"): string[] {
    return screen.getAllByTestId(new RegExp(`^menu-${kind}-open-`)).map(row => row.textContent ?? "");
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

function handleOf(kind: "extra" | "drizzle", id: number): HTMLButtonElement {
    const element = screen.getByTestId(`menu-${kind}-${id}-handle`);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`The handle of ${kind} ${id} is not a button`);
    return element;
}

function inputOf(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function archivedSwitch(): HTMLInputElement {
    const element = screen.getByRole("switch", { name: "Show archived" });
    if (!(element instanceof HTMLInputElement)) throw new Error("The archived switch is not an input");
    return element;
}

// The rows as they stand on screen: 50 px tall, with the list's 8 px gap between them.
const ROW_PITCH = 58;
const BOXES = {
    "menu-extra-row-20": { top: 0, height: 50 },
    "menu-extra-row-21": { top: ROW_PITCH, height: 50 },
    "menu-extra-row-22": { top: 2 * ROW_PITCH, height: 50 },
    "menu-drizzle-row-30": { top: 0, height: 50 },
    "menu-drizzle-row-31": { top: ROW_PITCH, height: 50 },
};
// Where a press lands; only how far the pointer travels from there decides the drop.
const PRESS_Y = 25;

function dragHandle(kind: "extra" | "drizzle", id: number, distance: number): void {
    dragBy(handleOf(kind, id), PRESS_Y, PRESS_Y + distance);
}

interface HeldReorder<T> {
    answer: (rows: T[]) => void;
    refuse: (failure: unknown) => void;
}

function holdExtraReorder(): HeldReorder<ExtraGroupTO> {
    const held: HeldReorder<ExtraGroupTO> = { answer: () => undefined, refuse: () => undefined };
    mockReorderExtras.mockImplementation(() => new Promise<ExtraGroupTO[]>((resolve, reject) => {
        held.answer = resolve;
        held.refuse = reject;
    }));
    return held;
}

async function reorderAnswered(kind: "extra" | "drizzle", id: number): Promise<void> {
    await waitFor(() => expect(handleOf(kind, id).disabled).toBe(false));
}

beforeEach(() => {
    window.localStorage.clear();
    mockFetchExtras.mockImplementation(async (includeArchived?: boolean) => (includeArchived === true ? [CHEESE, BACON, OLIVES, OLD_MUSHROOMS] : [CHEESE, BACON, OLIVES]));
    mockFetchToppings.mockImplementation(async (includeArchived?: boolean) => (includeArchived === true ? [RANCH, GARLIC, OLD_PESTO] : [RANCH, GARLIC]));
    stubPointerCapture();
    mockBoxes(BOXES);
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("AddonsSection: reading", () => {
    it("reads the extras and the drizzles together, once, when it mounts", async () => {
        await renderLoaded();

        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
        expect(mockFetchExtras).toHaveBeenCalledWith(false);
        expect(mockFetchToppings).toHaveBeenCalledTimes(1);
        expect(mockFetchToppings).toHaveBeenCalledWith(false);
    });

    it("shows a spinner, not the empty text, while the first read is out", () => {
        mockFetchExtras.mockReturnValue(new Promise(() => undefined));
        render(<Harness />);

        expect(screen.getByTestId("menu-addons-loading")).toBeTruthy();
        expect(screen.queryByTestId("menu-addons-empty")).toBeNull();
    });

    it("says so when there is nothing to list", async () => {
        mockFetchExtras.mockResolvedValue([]);
        mockFetchToppings.mockResolvedValue([]);
        render(<Harness />);

        expect(await screen.findByTestId("menu-addons-empty")).toBeTruthy();
        expect(textOf("menu-addons-empty")).toBe("Nothing here yet.");
        expect(screen.queryByTestId("menu-addons-loading")).toBeNull();
    });

    it("shows a failed read with a Retry that reads again", async () => {
        mockFetchExtras.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        render(<Harness />);

        const alert = await screen.findByTestId("menu-addons-error");
        expect(alert.textContent).toContain("Could not load the extras and drizzles: Request failed (HTTP 500)");
        fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));

        await screen.findByTestId("menu-extra-row-20");
        expect(screen.queryByTestId("menu-addons-error")).toBeNull();
        expect(mockFetchExtras).toHaveBeenCalledTimes(2);
    });
});

describe("AddonsSection: the two chips", () => {
    it("counts each list, Extras first and chosen", async () => {
        await renderLoaded();

        expect(textOf("menu-addons-extras")).toBe("Extras (3)");
        expect(textOf("menu-addons-drizzles")).toBe("Drizzles (2)");
        expect(screen.getByTestId("menu-addons-extras").getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByTestId("menu-addons-drizzles").getAttribute("aria-pressed")).toBe("false");
    });

    it("shows a dash, never a zero, for a count it does not know yet", () => {
        mockFetchExtras.mockReturnValue(new Promise(() => undefined));
        render(<Harness />);

        expect(textOf("menu-addons-extras")).toBe("Extras (—)");
        expect(textOf("menu-addons-drizzles")).toBe("Drizzles (—)");
    });

    it("counts zero once a list has answered empty", async () => {
        mockFetchToppings.mockResolvedValue([]);
        await renderLoaded();

        expect(textOf("menu-addons-drizzles")).toBe("Drizzles (0)");
    });

    it("swaps the rows for the drizzles when Drizzles is chosen, and swaps them back", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));

        expect(screen.getByTestId("menu-drizzle-row-30")).toBeTruthy();
        expect(screen.getByTestId("menu-drizzle-row-31")).toBeTruthy();
        expect(screen.queryByTestId("menu-extra-row-20")).toBeNull();
        expect(screen.getByTestId("menu-addons-drizzles").getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByTestId("menu-addons-extras").getAttribute("aria-pressed")).toBe("false");
        fireEvent.click(screen.getByTestId("menu-addons-extras"));
        expect(screen.getByTestId("menu-extra-row-20")).toBeTruthy();
        expect(screen.queryByTestId("menu-drizzle-row-30")).toBeNull();
    });

    it("keeps both lists loaded when the chips are switched: one pair of requests in all", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));
        fireEvent.click(screen.getByTestId("menu-addons-extras"));
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));

        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
        expect(mockFetchToppings).toHaveBeenCalledTimes(1);
        expect(textOf("menu-addons-extras")).toBe("Extras (3)");
    });

    it("words the Add button after the chosen list", async () => {
        await renderLoaded();
        expect(textOf("menu-addons-add")).toBe("Add extra");

        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));

        expect(textOf("menu-addons-add")).toBe("Add drizzle");
    });
});

describe("AddonsSection: extra rows", () => {
    it("lists the extras in the order the hook holds them, with both names", async () => {
        await renderLoaded();

        expect(screen.getAllByTestId(/^menu-extra-row-/).map(row => row.getAttribute("data-testid"))).toEqual([
            "menu-extra-row-20",
            "menu-extra-row-21",
            "menu-extra-row-22",
        ]);
        expect(rowNames("extra")[0]).toContain("Extra Cheese");
        expect(rowNames("extra")[0]).toContain("جبنة إضافية");
    });

    it("writes the Arabic name right to left, and leaves a missing one out", async () => {
        await renderLoaded();

        expect(screen.getByText("جبنة إضافية").getAttribute("dir")).toBe("rtl");
        expect(rowNames("extra")[1]).toContain("Bacon");
        expect(rowNames("extra")[1]).not.toMatch(/[\u0600-\u06FF]/);
    });

    it("shows the photo as it is stored, or a placeholder", async () => {
        await renderLoaded();

        expect(screen.getByTestId("menu-extra-thumb-20").getAttribute("src")).toBe(OWN_PHOTO);
        expect(screen.getByTestId("menu-extra-no-thumb-21")).toBeTruthy();
        expect(screen.queryByTestId("menu-extra-thumb-21")).toBeNull();
    });

    it("shows a stored link as it is and never lends the bundled photo of a name the map knows", async () => {
        // Both names are in the bundled photo map; an item of that name would show the bundled photo over the link.
        mockFetchExtras.mockResolvedValue([
            makeExtraGroup({ groupId: 40, name: "Margherita", nameAr: null, photo: null, position: 1 }),
            makeExtraGroup({ groupId: 41, name: "Pepperoni", nameAr: null, photo: LEGACY_LINK, position: 2 }),
        ]);
        render(<Harness />);
        await screen.findByTestId("menu-extra-row-40");

        expect(screen.getByTestId("menu-extra-no-thumb-40")).toBeTruthy();
        expect(screen.queryByTestId("menu-extra-thumb-40")).toBeNull();
        expect(screen.getByTestId("menu-extra-thumb-41").getAttribute("src")).toBe(LEGACY_LINK);
    });

    it("shows a chip per size with our price and the Keeta price", async () => {
        await renderLoaded();

        expect(textOf("menu-extra-size-20-S")).toBe("S 0.300 · Keeta 0.350");
        expect(textOf("menu-extra-size-20-M")).toBe("M 0.400 · Keeta 0.450");
        expect(textOf("menu-extra-size-20-L")).toBe("L 0.500 · Keeta 0.550");
    });

    it("warns about a size without a Keeta price, and only that size", async () => {
        await renderLoaded();

        expect(textOf("menu-extra-size-21-S")).toBe("S 0.250");
        expect(textOf("menu-extra-no-keeta-21-S")).toBe("No Keeta price");
        expect(screen.queryByTestId("menu-extra-no-keeta-21-M")).toBeNull();
        expect(screen.queryByTestId("menu-extra-no-keeta-20-S")).toBeNull();
    });

    it("says Not offered when no size is offered", async () => {
        await renderLoaded();

        expect(textOf("menu-extra-not-offered-22")).toBe("Not offered");
    });

    it("names the sizes that are not offered when some are", async () => {
        await renderLoaded();

        expect(textOf("menu-extra-not-offered-21")).toBe("Not offered: M, L");
    });

    it("says nothing about offering when every size is offered", async () => {
        await renderLoaded();

        expect(screen.queryByTestId("menu-extra-not-offered-20")).toBeNull();
    });

    it("lists the sizes S, M, L even when the server gave them in another order", async () => {
        mockFetchExtras.mockResolvedValue([{ ...CHEESE, sizes: [...CHEESE.sizes].reverse() }]);
        await renderLoaded();

        const chips = screen.getAllByTestId(/^menu-extra-size-20-/).map(chip => chip.getAttribute("data-testid"));
        expect(chips).toEqual(["menu-extra-size-20-S", "menu-extra-size-20-M", "menu-extra-size-20-L"]);
    });

    it("carries no Archived chip on a live row", async () => {
        await renderLoaded();

        expect(screen.queryByTestId("menu-extra-archived-20")).toBeNull();
    });
});

describe("AddonsSection: drizzle rows", () => {
    async function renderDrizzles(): Promise<void> {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));
    }

    it("lists the drizzles with both names, the Arabic one right to left", async () => {
        await renderDrizzles();

        expect(rowNames("drizzle")[0]).toContain("Ranch Drizzle");
        expect(screen.getByText("صوص رانش").getAttribute("dir")).toBe("rtl");
        expect(within(screen.getByTestId("menu-drizzle-open-31")).getByText("Garlic Drizzle")).toBeTruthy();
    });

    it("shows the photo as it is stored, or a placeholder", async () => {
        await renderDrizzles();

        expect(screen.getByTestId("menu-drizzle-thumb-30").getAttribute("src")).toBe("https://i.postimg.cc/abc123/ranch.jpg");
        expect(screen.getByTestId("menu-drizzle-no-thumb-31")).toBeTruthy();
    });

    it("never lends a drizzle the bundled photo of a name the map knows", async () => {
        mockFetchToppings.mockResolvedValue([
            makeTopping({ id: 40, name: "Margherita", nameAr: null, photo: null, position: 1 }),
            makeTopping({ id: 41, name: "Pepperoni", nameAr: null, photo: LEGACY_LINK, position: 2 }),
        ]);
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));

        expect(screen.getByTestId("menu-drizzle-no-thumb-40")).toBeTruthy();
        expect(screen.getByTestId("menu-drizzle-thumb-41").getAttribute("src")).toBe(LEGACY_LINK);
    });

    it("shows its price with the Keeta price", async () => {
        await renderDrizzles();

        expect(textOf("menu-drizzle-price-30")).toBe("0.300 · Keeta 0.350");
        expect(screen.queryByTestId("menu-drizzle-no-keeta-30")).toBeNull();
    });

    it("warns about a missing Keeta price", async () => {
        await renderDrizzles();

        expect(textOf("menu-drizzle-price-31")).toBe("0.250");
        expect(textOf("menu-drizzle-no-keeta-31")).toBe("No Keeta price");
    });

    it("says Not offered for a drizzle that is not offered, and nothing for one that is", async () => {
        await renderDrizzles();

        expect(textOf("menu-drizzle-not-offered-31")).toBe("Not offered");
        expect(screen.queryByTestId("menu-drizzle-not-offered-30")).toBeNull();
    });
});

describe("AddonsSection: archived rows", () => {
    it("starts with archived rows hidden", async () => {
        await renderLoaded();

        expect(archivedSwitch().checked).toBe(false);
        expect(screen.queryByTestId("menu-extra-row-23")).toBeNull();
    });

    it("reads both lists again with archived rows when the switch is turned on, and marks them", async () => {
        await renderLoaded();

        fireEvent.click(archivedSwitch());

        await screen.findByTestId("menu-extra-row-23");
        expect(mockFetchExtras).toHaveBeenLastCalledWith(true);
        expect(mockFetchToppings).toHaveBeenLastCalledWith(true);
        expect(textOf("menu-extra-archived-23")).toBe("Archived");
        expect(textOf("menu-addons-extras")).toBe("Extras (4)");
        expect(textOf("menu-addons-drizzles")).toBe("Drizzles (3)");
    });

    it("marks an archived drizzle, too", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));

        fireEvent.click(archivedSwitch());

        await screen.findByTestId("menu-drizzle-row-32");
        expect(textOf("menu-drizzle-archived-32")).toBe("Archived");
        expect(screen.getByTestId("menu-addons-drizzles").getAttribute("aria-pressed")).toBe("true");
    });

    it("reads without archived rows again when the switch is turned off", async () => {
        await renderLoaded();
        fireEvent.click(archivedSwitch());
        await screen.findByTestId("menu-extra-row-23");

        fireEvent.click(archivedSwitch());

        await waitFor(() => expect(screen.queryByTestId("menu-extra-row-23")).toBeNull());
        expect(mockFetchExtras).toHaveBeenLastCalledWith(false);
    });

    it("shows no drag handles while archived rows are shown, and brings them back after", async () => {
        await renderLoaded();
        expect(screen.getByTestId("menu-extra-20-handle")).toBeTruthy();

        fireEvent.click(archivedSwitch());
        await screen.findByTestId("menu-extra-row-23");
        expect(screen.queryByTestId("menu-extra-20-handle")).toBeNull();
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));
        expect(screen.queryByTestId("menu-drizzle-30-handle")).toBeNull();

        fireEvent.click(archivedSwitch());
        await screen.findByTestId("menu-drizzle-30-handle");
    });

    it("opens an archived row read-only, with Restore", async () => {
        await renderLoaded();
        fireEvent.click(archivedSwitch());
        await screen.findByTestId("menu-extra-row-23");

        fireEvent.click(screen.getByTestId("menu-extra-open-23"));

        await screen.findByTestId("menu-extra-form");
        expect(screen.getByTestId("menu-extra-restore")).toBeTruthy();
        expect(screen.queryByTestId("menu-extra-save")).toBeNull();
    });

    it("opens an archived drizzle read-only, with Restore", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));
        fireEvent.click(archivedSwitch());
        await screen.findByTestId("menu-drizzle-row-32");

        fireEvent.click(screen.getByTestId("menu-drizzle-open-32"));

        await screen.findByTestId("menu-drizzle-form");
        expect(screen.getByTestId("menu-drizzle-restore")).toBeTruthy();
        expect(screen.queryByTestId("menu-drizzle-save")).toBeNull();
        expect(inputOf("menu-drizzle-name").disabled).toBe(true);
    });

    it("drops the Archived chip from an extra once its sheet restores it, and keeps the row listed", async () => {
        mockRestoreExtra.mockResolvedValue({ ...OLD_MUSHROOMS, archived: false });
        await renderLoaded();
        fireEvent.click(archivedSwitch());
        await screen.findByTestId("menu-extra-row-23");
        fireEvent.click(screen.getByTestId("menu-extra-open-23"));
        await screen.findByTestId("menu-extra-form");

        fireEvent.click(screen.getByTestId("menu-extra-restore"));
        fireEvent.click(await screen.findByTestId("menu-extra-restore-sheet-confirm"));

        await waitFor(() => expect(screen.queryByTestId("menu-extra-archived-23")).toBeNull());
        expect(mockRestoreExtra).toHaveBeenCalledWith(23);
        expect(screen.getByTestId("menu-extra-row-23")).toBeTruthy();
        expect(textOf("menu-addons-extras")).toBe("Extras (4)");
        expect(mockFetchExtras).toHaveBeenCalledTimes(2);
    });

    it("drops the Archived chip from a drizzle once its sheet restores it, and keeps the row listed", async () => {
        mockRestoreTopping.mockResolvedValue({ ...OLD_PESTO, archived: false });
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));
        fireEvent.click(archivedSwitch());
        await screen.findByTestId("menu-drizzle-row-32");
        fireEvent.click(screen.getByTestId("menu-drizzle-open-32"));
        await screen.findByTestId("menu-drizzle-form");

        fireEvent.click(screen.getByTestId("menu-drizzle-restore"));
        fireEvent.click(await screen.findByTestId("menu-drizzle-restore-sheet-confirm"));

        await waitFor(() => expect(screen.queryByTestId("menu-drizzle-archived-32")).toBeNull());
        expect(mockRestoreTopping).toHaveBeenCalledWith(32);
        expect(screen.getByTestId("menu-drizzle-row-32")).toBeTruthy();
        expect(textOf("menu-addons-drizzles")).toBe("Drizzles (3)");
    });

    it("keeps an archived row in the list, marked, when its sheet archives it while archived rows are shown", async () => {
        mockArchiveExtra.mockResolvedValue({ ...OLIVES, archived: true });
        await renderLoaded();
        fireEvent.click(archivedSwitch());
        await screen.findByTestId("menu-extra-row-23");
        fireEvent.click(screen.getByTestId("menu-extra-open-22"));
        await screen.findByTestId("menu-extra-form");

        fireEvent.click(screen.getByTestId("menu-extra-archive"));
        fireEvent.click(await screen.findByTestId("menu-extra-archive-sheet-confirm"));

        await waitFor(() => expect(textOf("menu-extra-archived-22")).toBe("Archived"));
        expect(textOf("menu-addons-extras")).toBe("Extras (4)");
    });
});

describe("AddonsSection: order", () => {
    it("sends every extra's id in the new order when one is dragged below the next, and shows the order that comes back", async () => {
        mockReorderExtras.mockResolvedValue([{ ...BACON, position: 1 }, { ...CHEESE, position: 2 }, { ...OLIVES, position: 3 }]);
        await renderLoaded();

        dragHandle("extra", 20, ROW_PITCH);

        await waitFor(() => expect(rowNames("extra")[0]).toContain("Bacon"));
        expect(mockReorderExtras).toHaveBeenCalledTimes(1);
        expect(mockReorderExtras).toHaveBeenCalledWith([21, 20, 22]);
        await reorderAnswered("extra", 20);
        expect(screen.getAllByTestId(/^menu-extra-row-/).map(row => row.getAttribute("data-testid"))).toEqual([
            "menu-extra-row-21",
            "menu-extra-row-20",
            "menu-extra-row-22",
        ]);
    });

    it("sends the drizzles' ids when a drizzle is dragged", async () => {
        mockReorderToppings.mockResolvedValue([{ ...GARLIC, position: 1 }, { ...RANCH, position: 2 }]);
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));

        dragHandle("drizzle", 30, ROW_PITCH);

        await waitFor(() => expect(mockReorderToppings).toHaveBeenCalledWith([31, 30]));
        expect(mockReorderExtras).not.toHaveBeenCalled();
        await reorderAnswered("drizzle", 30);
        expect(screen.getAllByTestId(/^menu-drizzle-row-/).map(row => row.getAttribute("data-testid"))).toEqual([
            "menu-drizzle-row-31",
            "menu-drizzle-row-30",
        ]);
    });

    it("sends the same list when an arrow key moves an extra down", async () => {
        mockReorderExtras.mockResolvedValue([{ ...BACON, position: 1 }, { ...CHEESE, position: 2 }, { ...OLIVES, position: 3 }]);
        await renderLoaded();

        fireEvent.keyDown(handleOf("extra", 20), { key: "ArrowDown" });

        await waitFor(() => expect(mockReorderExtras).toHaveBeenCalledWith([21, 20, 22]));
        await reorderAnswered("extra", 20);
    });

    it("shows the new order at once, before the server has answered, and locks every handle meanwhile", async () => {
        const held = holdExtraReorder();
        await renderLoaded();

        dragHandle("extra", 20, ROW_PITCH);

        expect(screen.getAllByTestId(/^menu-extra-row-/).map(row => row.getAttribute("data-testid"))).toEqual([
            "menu-extra-row-21",
            "menu-extra-row-20",
            "menu-extra-row-22",
        ]);
        expect(handleOf("extra", 20).disabled).toBe(true);
        expect(handleOf("extra", 22).disabled).toBe(true);
        held.answer([{ ...BACON, position: 1 }, { ...CHEESE, position: 2 }, { ...OLIVES, position: 3 }]);
        await reorderAnswered("extra", 20);
        expect(mockReorderExtras).toHaveBeenCalledTimes(1);
    });

    it("puts the old order back and shows the refusal when the server refuses the move", async () => {
        const held = holdExtraReorder();
        await renderLoaded();

        dragHandle("extra", 20, ROW_PITCH);
        held.refuse(new MenuAdminApiError(422, "INVALID", "The new order is not valid"));

        expect((await screen.findByTestId("menu-addons-action-error")).textContent).toBe("The new order is not valid");
        expect(screen.getAllByTestId(/^menu-extra-row-/).map(row => row.getAttribute("data-testid"))).toEqual([
            "menu-extra-row-20",
            "menu-extra-row-21",
            "menu-extra-row-22",
        ]);
        expect(handleOf("extra", 20).disabled).toBe(false);
        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
    });

    it("reads the lists again as well when the server says the list is stale", async () => {
        const held = holdExtraReorder();
        await renderLoaded();
        mockFetchExtras.mockResolvedValue([BACON, CHEESE]);

        dragHandle("extra", 20, ROW_PITCH);
        held.refuse(new MenuAdminApiError(409, "STALE_LIST", "The list is out of date; reload and try again"));

        expect((await screen.findByTestId("menu-addons-action-error")).textContent).toContain("out of date");
        await waitFor(() => expect(screen.queryByTestId("menu-extra-row-22")).toBeNull());
        expect(mockFetchExtras).toHaveBeenCalledTimes(2);
    });

    it("clears an earlier refusal as the next move starts", async () => {
        mockReorderExtras
            .mockRejectedValueOnce(new MenuAdminApiError(422, "INVALID", "The new order is not valid"))
            .mockResolvedValue([{ ...BACON, position: 1 }, { ...CHEESE, position: 2 }, { ...OLIVES, position: 3 }]);
        await renderLoaded();
        dragHandle("extra", 20, ROW_PITCH);
        await screen.findByTestId("menu-addons-action-error");

        dragHandle("extra", 20, ROW_PITCH);

        expect(screen.queryByTestId("menu-addons-action-error")).toBeNull();
        await reorderAnswered("extra", 20);
    });

    it("drops the refusal of a reorder when the other chip is chosen", async () => {
        mockReorderExtras.mockRejectedValueOnce(new MenuAdminApiError(422, "INVALID", "The new order is not valid"));
        await renderLoaded();
        dragHandle("extra", 20, ROW_PITCH);
        await screen.findByTestId("menu-addons-action-error");

        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));

        expect(screen.queryByTestId("menu-addons-action-error")).toBeNull();
    });

    it("puts the old drizzle order back and shows the refusal when the server refuses the move", async () => {
        mockReorderToppings.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "The new order is not valid"));
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));

        dragHandle("drizzle", 30, ROW_PITCH);

        expect((await screen.findByTestId("menu-addons-action-error")).textContent).toBe("The new order is not valid");
        expect(screen.getAllByTestId(/^menu-drizzle-row-/).map(row => row.getAttribute("data-testid"))).toEqual([
            "menu-drizzle-row-30",
            "menu-drizzle-row-31",
        ]);
        expect(handleOf("drizzle", 30).disabled).toBe(false);
        expect(mockFetchToppings).toHaveBeenCalledTimes(1);
    });

    it("reads the lists again as well when the server says the drizzle list is stale", async () => {
        mockReorderToppings.mockRejectedValue(new MenuAdminApiError(409, "STALE_LIST", "The list is out of date; reload and try again"));
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));
        mockFetchToppings.mockResolvedValue([GARLIC]);

        dragHandle("drizzle", 30, ROW_PITCH);

        expect((await screen.findByTestId("menu-addons-action-error")).textContent).toContain("out of date");
        await waitFor(() => expect(screen.queryByTestId("menu-drizzle-row-30")).toBeNull());
        expect(screen.getByTestId("menu-drizzle-row-31")).toBeTruthy();
        expect(mockFetchToppings).toHaveBeenCalledTimes(2);
        expect(mockFetchExtras).toHaveBeenCalledTimes(2);
    });

    it("sends the same list when an arrow key moves a drizzle down", async () => {
        mockReorderToppings.mockResolvedValue([{ ...GARLIC, position: 1 }, { ...RANCH, position: 2 }]);
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));

        fireEvent.keyDown(handleOf("drizzle", 30), { key: "ArrowDown" });

        await waitFor(() => expect(mockReorderToppings).toHaveBeenCalledWith([31, 30]));
        await reorderAnswered("drizzle", 30);
        expect(mockReorderExtras).not.toHaveBeenCalled();
    });

    it("names each handle after its row", async () => {
        await renderLoaded();

        expect(screen.getByRole("button", { name: "Move Extra Cheese: drag, or use the arrow keys" })).toBe(handleOf("extra", 20));
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));
        expect(screen.getByRole("button", { name: "Move Ranch Drizzle: drag, or use the arrow keys" })).toBe(handleOf("drizzle", 30));
    });

    it("locks the handle of a lone row, which has nowhere to go", async () => {
        mockFetchExtras.mockResolvedValue([CHEESE]);

        await renderLoaded();

        expect(handleOf("extra", 20).disabled).toBe(true);
    });

    it("sends nothing when a row is dragged less than half way past the next", async () => {
        await renderLoaded();

        dragHandle("extra", 20, 20);

        expect(mockReorderExtras).not.toHaveBeenCalled();
        expect(handleOf("extra", 20).disabled).toBe(false);
    });

    it("opens nothing when a handle is dragged", async () => {
        mockReorderExtras.mockResolvedValue([{ ...BACON, position: 1 }, { ...CHEESE, position: 2 }, { ...OLIVES, position: 3 }]);
        await renderLoaded();

        dragHandle("extra", 21, -ROW_PITCH);
        fireEvent.click(handleOf("extra", 21));
        await reorderAnswered("extra", 21);

        expect(screen.queryByTestId("menu-extra-sheet")).toBeNull();
    });
});

describe("AddonsSection: the sheets", () => {
    it("opens an empty extra sheet from Add extra", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-addons-add"));

        await screen.findByTestId("menu-extra-form");
        expect(textOf("menu-extra-sheet")).toContain("Add extra");
        expect(inputOf("menu-extra-name").value).toBe("");
        expect(screen.queryByTestId("menu-drizzle-sheet")).toBeNull();
    });

    it("opens an empty drizzle sheet from Add drizzle", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));

        fireEvent.click(screen.getByTestId("menu-addons-add"));

        await screen.findByTestId("menu-drizzle-form");
        expect(textOf("menu-drizzle-sheet")).toContain("Add drizzle");
        expect(screen.queryByTestId("menu-extra-sheet")).toBeNull();
    });

    it("opens the extra that was clicked, on its stored values", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-extra-open-21"));

        await screen.findByTestId("menu-extra-form");
        expect(textOf("menu-extra-sheet")).toContain("Edit extra");
        expect(inputOf("menu-extra-name").value).toBe("Bacon");
        expect(inputOf("menu-extra-price-S").value).toBe("0.25");
    });

    it("opens the drizzle that was clicked, on its stored values", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));

        fireEvent.click(screen.getByTestId("menu-drizzle-open-31"));

        await screen.findByTestId("menu-drizzle-form");
        expect(textOf("menu-drizzle-sheet")).toContain("Edit drizzle");
        expect(inputOf("menu-drizzle-name").value).toBe("Garlic Drizzle");
        expect(inputOf("menu-drizzle-price").value).toBe("0.25");
    });

    it("keeps an edit sheet on its extra while it fades out", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-extra-open-21"));
        await screen.findByTestId("menu-extra-form");

        fireEvent.click(screen.getByTestId("menu-extra-cancel"));

        expect(screen.getByTestId("menu-extra-sheet").textContent).toContain("Edit extra");
        await waitFor(() => expect(screen.queryByTestId("menu-extra-sheet")).toBeNull());
    });

    it("lists a new extra, last, and counts it, once its sheet saves it", async () => {
        mockCreateExtra.mockResolvedValue(makeExtraGroup({ groupId: 25, name: "Jalapenos", nameAr: null, position: 9, sizes: [] }));
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-addons-add"));
        await screen.findByTestId("menu-extra-form");
        fireEvent.change(screen.getByTestId("menu-extra-name"), { target: { value: "Jalapenos" } });
        for (const size of ["S", "M", "L"]) {
            fireEvent.change(screen.getByTestId(`menu-extra-price-${size}`), { target: { value: "0.3" } });
            fireEvent.change(screen.getByTestId(`menu-extra-keeta-${size}`), { target: { value: "0.35" } });
        }

        fireEvent.click(screen.getByTestId("menu-extra-save"));

        await screen.findByTestId("menu-extra-row-25");
        expect(rowNames("extra")[3]).toContain("Jalapenos");
        expect(textOf("menu-addons-extras")).toBe("Extras (4)");
        await waitFor(() => expect(screen.queryByTestId("menu-extra-sheet")).toBeNull());
        expect(mockFetchExtras).toHaveBeenCalledTimes(1);
    });

    it("shows an edited extra's new prices on its row", async () => {
        mockUpdateExtra.mockResolvedValue({
            ...BACON,
            sizes: [{ extraId: 211, size: "S", price: 0.25, keetaPrice: 0.3, available: true }, BACON.sizes[1], BACON.sizes[2]],
        });
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-extra-open-21"));
        await screen.findByTestId("menu-extra-form");
        fireEvent.change(screen.getByTestId("menu-extra-keeta-S"), { target: { value: "0.3" } });

        fireEvent.click(screen.getByTestId("menu-extra-save"));

        await waitFor(() => expect(textOf("menu-extra-size-21-S")).toBe("S 0.250 · Keeta 0.300"));
        expect(screen.queryByTestId("menu-extra-no-keeta-21-S")).toBeNull();
    });

    it("takes an archived extra off the list and out of the count", async () => {
        mockArchiveExtra.mockResolvedValue({ ...OLIVES, archived: true });
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-extra-open-22"));
        await screen.findByTestId("menu-extra-form");

        fireEvent.click(screen.getByTestId("menu-extra-archive"));
        fireEvent.click(await screen.findByTestId("menu-extra-archive-sheet-confirm"));

        await waitFor(() => expect(screen.queryByTestId("menu-extra-row-22")).toBeNull());
        expect(textOf("menu-addons-extras")).toBe("Extras (2)");
        expect(mockArchiveExtra).toHaveBeenCalledWith(22);
    });

    it("shows an edited drizzle's new Keeta price on its row", async () => {
        mockUpdateTopping.mockResolvedValue({ ...GARLIC, keetaPrice: 0.3 });
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));
        fireEvent.click(screen.getByTestId("menu-drizzle-open-31"));
        await screen.findByTestId("menu-drizzle-form");
        fireEvent.change(screen.getByTestId("menu-drizzle-keeta"), { target: { value: "0.3" } });

        fireEvent.click(screen.getByTestId("menu-drizzle-save"));

        await waitFor(() => expect(textOf("menu-drizzle-price-31")).toBe("0.250 · Keeta 0.300"));
        expect(screen.queryByTestId("menu-drizzle-no-keeta-31")).toBeNull();
        expect(mockUpdateTopping).toHaveBeenCalledTimes(1);
        expect(mockFetchToppings).toHaveBeenCalledTimes(1);
    });

    it("takes an archived drizzle off the list and out of the count", async () => {
        mockArchiveTopping.mockResolvedValue({ ...GARLIC, archived: true });
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-addons-drizzles"));
        fireEvent.click(screen.getByTestId("menu-drizzle-open-31"));
        await screen.findByTestId("menu-drizzle-form");

        fireEvent.click(screen.getByTestId("menu-drizzle-archive"));
        fireEvent.click(await screen.findByTestId("menu-drizzle-archive-sheet-confirm"));

        await waitFor(() => expect(screen.queryByTestId("menu-drizzle-row-31")).toBeNull());
        expect(textOf("menu-addons-drizzles")).toBe("Drizzles (1)");
        expect(mockArchiveTopping).toHaveBeenCalledWith(31);
    });

    it("opens a fresh sheet each time: a cancelled edit leaves nothing behind for the next extra", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-extra-open-21"));
        await screen.findByTestId("menu-extra-form");
        fireEvent.change(screen.getByTestId("menu-extra-name"), { target: { value: "Changed but not saved" } });
        fireEvent.click(screen.getByTestId("menu-extra-cancel"));
        await waitFor(() => expect(screen.queryByTestId("menu-extra-sheet")).toBeNull());

        fireEvent.click(screen.getByTestId("menu-extra-open-21"));

        await screen.findByTestId("menu-extra-form");
        expect(inputOf("menu-extra-name").value).toBe("Bacon");
        expect(mockUpdateExtra).not.toHaveBeenCalled();
    });

    it("opens a sheet that shows the extra's stored photo as an upload", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-extra-open-20"));

        await screen.findByTestId("menu-extra-photo");
        expect(textOf("menu-extra-photo-source")).toBe("Uploaded photo");
        expect(screen.getByTestId("menu-extra-photo-thumb").getAttribute("src")).toBe(OWN_PHOTO);
    });
});
