import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { GroupSheet } from "./GroupSheet";
import { useKeetaGroupList, useKeetaGroups } from "../../hooks/useKeetaGroups";
import { useKeetaProductList } from "../../hooks/useKeetaProductList";
import { MenuNoticeContext } from "../../../menu-editor/context/MenuNoticeContext";
import type { MenuNotice } from "../../../menu-editor/context/MenuNoticeContext";
import {
    createKeetaGroup,
    fetchKeetaCategories,
    fetchKeetaGroup,
    fetchKeetaGroupUsage,
    fetchKeetaGroups,
    fetchKeetaProducts,
    replaceKeetaGroupProducts,
    updateKeetaGroup,
} from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaGroupSummaryTO } from "../../types";
import { makeGroup, makeKeetaCategory, makeProductSummary } from "../../keetaCatalogFixtures.testutil";
import { makeGroupDetail, makeUsage } from "../../keetaGroupFixtures.testutil";
import { hintTextOf } from "../../../menu-editor/components/menuHint.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockGroups = jest.mocked(fetchKeetaGroups);
const mockGroup = jest.mocked(fetchKeetaGroup);
const mockCreateGroup = jest.mocked(createKeetaGroup);
const mockUpdateGroup = jest.mocked(updateKeetaGroup);
const mockUsage = jest.mocked(fetchKeetaGroupUsage);
const mockProducts = jest.mocked(fetchKeetaProducts);
const mockCategories = jest.mocked(fetchKeetaCategories);
const mockReplaceProducts = jest.mocked(replaceKeetaGroupProducts);

const notify = jest.fn<void, [MenuNotice]>();

const SAUCE = makeGroup({ id: 41, code: "grp-41", role: "CUSTOM", name: "Sauce choice", displayName: "Sauce choice", optionCount: 0 });
const SAUCE_DETAIL = makeGroupDetail({ group: SAUCE, options: [] });

const PIZZA = makeKeetaCategory({ id: 1, displayName: "Pizza" });
const PEPPERONI = makeProductSummary({ id: 11, code: "spu-11", categoryId: 1, displayName: "Pepperoni Medium" });
const MARGHERITA = makeProductSummary({ id: 12, code: "spu-12", categoryId: 1, displayName: "Margherita Medium" });
const GARLIC_BREAD = makeProductSummary({ id: 30, code: "spu-30", categoryId: 1, displayName: "Garlic Bread" });

const USAGE = makeUsage({
    groupId: 41,
    products: [
        { id: 11, code: "spu-11", displayName: "Pepperoni Medium" },
        { id: 12, code: "spu-12", displayName: "Margherita Medium" },
    ],
    options: [],
});

function Harness({ group, onClose }: { group: KeetaGroupSummaryTO | null; onClose: () => void }): React.JSX.Element {
    const list = useKeetaGroupList();
    const actions = useKeetaGroups(list.reload);
    const products = useKeetaProductList();
    return (
        <MenuNoticeContext.Provider value={notify}>
            <GroupSheet open group={group} groups={list} products={products} actions={actions} onClose={onClose} />
        </MenuNoticeContext.Provider>
    );
}

async function openExisting(): Promise<{ onClose: ReturnType<typeof jest.fn<void, []>> }> {
    const onClose = jest.fn<void, []>();
    render(<Harness group={SAUCE} onClose={onClose} />);
    await screen.findByTestId("keeta-group-products-picker");
    return { onClose };
}

function removeChip(id: number): void {
    fireEvent.click(screen.getByTestId(`keeta-group-products-remove-${id}`));
}

function addProduct(name: string): void {
    fireEvent.mouseDown(screen.getByTestId("keeta-group-products-picker"));
    fireEvent.click(within(screen.getByRole("listbox")).getByText(name));
}

beforeEach(() => {
    mockGroups.mockResolvedValue([SAUCE]);
    mockGroup.mockResolvedValue(SAUCE_DETAIL);
    mockUsage.mockResolvedValue(USAGE);
    mockProducts.mockResolvedValue([PEPPERONI, MARGHERITA, GARLIC_BREAD]);
    mockCategories.mockResolvedValue([PIZZA]);
    mockUpdateGroup.mockResolvedValue(SAUCE_DETAIL);
});

describe("GroupSheet: the products that offer the group", () => {
    it("asks to save a new group before choosing its products", async () => {
        render(<Harness group={null} onClose={jest.fn<void, []>()} />);

        await screen.findByTestId("keeta-group-products-save-first");
        expect(await hintTextOf("keeta-group-products-save-first")).toBe(
            "Save the group first, then choose its products."
        );
        expect(screen.queryByTestId("keeta-group-products")).toBeNull();
        expect(mockUsage).not.toHaveBeenCalled();
    });

    it("reads the products once a new group is created, and shows the section empty", async () => {
        mockCreateGroup.mockResolvedValue(SAUCE_DETAIL);
        mockUsage.mockResolvedValue(makeUsage({ groupId: 41, products: [], options: [] }));
        render(<Harness group={null} onClose={jest.fn<void, []>()} />);
        fireEvent.change(await screen.findByTestId("keeta-group-name"), { target: { value: "Sauce choice" } });

        fireEvent.click(screen.getByTestId("keeta-group-save"));

        expect(await screen.findByTestId("keeta-group-products-empty")).toBeTruthy();
        expect(mockUsage).toHaveBeenCalledWith(41);
        expect(screen.queryByTestId("keeta-group-products-save-first")).toBeNull();
    });

    it("shows the products that offer an existing group", async () => {
        await openExisting();

        expect(mockUsage).toHaveBeenCalledWith(41);
        expect(screen.getByTestId("keeta-group-products-chip-11").textContent).toContain("Pepperoni Medium");
        expect(screen.getByTestId("keeta-group-products-chip-12").textContent).toContain("Margherita Medium");
        expect(screen.queryByTestId("keeta-group-products-save-first")).toBeNull();
    });

    it("saves the group alone when its products did not change", async () => {
        const { onClose } = await openExisting();
        // Reordering the same set is no change.
        removeChip(11);
        addProduct("Pepperoni Medium");

        fireEvent.click(screen.getByTestId("keeta-group-save"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdateGroup).toHaveBeenCalledTimes(1);
        expect(mockReplaceProducts).not.toHaveBeenCalled();
    });

    it("saves the group, then every link in one call, and closes", async () => {
        const order: string[] = [];
        mockUpdateGroup.mockImplementation(async () => {
            order.push("group");
            return SAUCE_DETAIL;
        });
        mockReplaceProducts.mockImplementation(async (_id, productIds) => {
            order.push("links");
            return makeUsage({ groupId: 41, products: productIds.map(id => ({ id, code: `spu-${id}`, displayName: null })), options: [] });
        });
        const { onClose } = await openExisting();
        removeChip(11);
        addProduct("Garlic Bread");

        fireEvent.click(screen.getByTestId("keeta-group-save"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(order).toEqual(["group", "links"]);
        expect(mockReplaceProducts).toHaveBeenCalledTimes(1);
        expect(mockReplaceProducts).toHaveBeenCalledWith(41, [12, 30]);
        expect(notify).toHaveBeenCalledWith({ kind: "saved", name: "Sauce choice", warnings: [] });
    });

    it("keeps the sheet open with the server's message when the links are refused", async () => {
        const message = "Product 12 is unknown";
        mockReplaceProducts.mockRejectedValue(new KeetaApiError(message, 422));
        const { onClose } = await openExisting();
        removeChip(11);

        fireEvent.click(screen.getByTestId("keeta-group-save"));

        expect((await screen.findByTestId("keeta-group-error")).textContent).toBe(
            `The group's details are saved, but its products are not: ${message}`
        );
        expect(onClose).not.toHaveBeenCalled();
        expect(notify).not.toHaveBeenCalled();
        const save = screen.getByTestId("keeta-group-save");
        expect(save instanceof HTMLButtonElement && save.disabled).toBe(false);
        // The draft survives, so Save can retry it.
        expect(screen.queryByTestId("keeta-group-products-chip-11")).toBeNull();
    });

    it("saves the group again and retries the links when Save is pressed after a refusal", async () => {
        mockReplaceProducts
            .mockRejectedValueOnce(new KeetaApiError("Product 12 is unknown", 422))
            .mockResolvedValueOnce(makeUsage({ groupId: 41, products: [{ id: 12, code: "spu-12", displayName: null }], options: [] }));
        const { onClose } = await openExisting();
        removeChip(11);
        fireEvent.click(screen.getByTestId("keeta-group-save"));
        await screen.findByTestId("keeta-group-error");

        fireEvent.click(screen.getByTestId("keeta-group-save"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdateGroup).toHaveBeenCalledTimes(2);
        expect(mockReplaceProducts).toHaveBeenCalledTimes(2);
        expect(mockReplaceProducts).toHaveBeenLastCalledWith(41, [12]);
    });

    it("saves the group's details when its products could not be read", async () => {
        mockUsage.mockRejectedValue(new KeetaApiError("Access Denied", 403));
        const onClose = jest.fn<void, []>();
        render(<Harness group={SAUCE} onClose={onClose} />);
        expect((await screen.findByTestId("keeta-group-products-usage-error")).textContent).toContain(
            "Could not load the products that offer this group: Access Denied"
        );

        fireEvent.click(screen.getByTestId("keeta-group-save"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdateGroup).toHaveBeenCalledTimes(1);
        expect(mockReplaceProducts).not.toHaveBeenCalled();
    });
});
