import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { act, renderHook } from "@testing-library/react";
import "../../../../shared/i18n";

import { useKeetaOptionForm } from "./useKeetaOptionForm";
import { MenuNoticeContext } from "../../menu-editor/context/MenuNoticeContext";
import type { MenuNotice } from "../../menu-editor/context/MenuNoticeContext";
import { KeetaApiError } from "../types";
import type { KeetaGroupSummaryTO, KeetaOptionTO, OptionCreateRequest, OptionUpdateRequest, RelatedProductRequest } from "../types";
import { makeGroup } from "../keetaCatalogFixtures.testutil";
import { makeOption } from "../keetaGroupFixtures.testutil";

const CUSTOM = makeGroup({ id: 41, role: "CUSTOM", displayName: "Sauce choice" });
const EXTRAS = makeGroup({ id: 3, role: "EXTRAS_M", displayName: "Extras" });
const FREE = makeOption({ id: 501, groupId: 41, sourceKind: null, sourceId: null, name: "Garlic mayo", displayName: "Garlic mayo", keetaPrice: 0.2 });
const MUSHROOM = makeOption({ id: 90, groupId: 3, sourceKind: "EXTRA", name: null, displayName: "Mushrooms", keetaPrice: 0.5 });

function setup(group: KeetaGroupSummaryTO, option: KeetaOptionTO | null) {
    const actions = {
        createOption: jest.fn<Promise<KeetaOptionTO>, [number, OptionCreateRequest]>(),
        updateOption: jest.fn<Promise<KeetaOptionTO>, [number, OptionUpdateRequest]>(),
        deleteOption: jest.fn<Promise<void>, [number]>(),
        setRelatedProduct: jest.fn<Promise<KeetaOptionTO>, [number, RelatedProductRequest]>(),
        replaceNestedGroups: jest.fn<Promise<KeetaOptionTO>, [number, number[]]>(),
    };
    const onChanged = jest.fn<void, []>();
    const onDone = jest.fn<void, []>();
    const notify = jest.fn<void, [MenuNotice]>();
    // A .ts file, so no JSX: the hook's notices go to this jest.fn.
    const wrapper = ({ children }: { children: React.ReactNode }): React.JSX.Element =>
        React.createElement(MenuNoticeContext.Provider, { value: notify }, children);
    const hook = renderHook(
        () => useKeetaOptionForm({ group, option, actions, onChanged, onDone }),
        { wrapper }
    );
    return { ...hook, actions, onChanged, onDone, notify };
}

describe("useKeetaOptionForm: a new option", () => {
    it("sends nothing while the name is blank, and shows Required from the first Save", async () => {
        const { result, actions } = setup(CUSTOM, null);

        expect(result.current.nameRequired).toBe(true);
        await act(async () => result.current.submit());

        expect(result.current.attempted).toBe(true);
        expect(result.current.errors.name).toBe("required");
        expect(actions.createOption).not.toHaveBeenCalled();
    });

    it("creates a free option, re-reads the group, notifies and closes", async () => {
        const { result, actions, onChanged, onDone, notify } = setup(CUSTOM, null);
        actions.createOption.mockResolvedValue(FREE);

        act(() => {
            result.current.setField("name", "Garlic mayo");
            result.current.setField("price", "0.20");
        });
        await act(async () => result.current.submit());

        expect(actions.createOption).toHaveBeenCalledWith(41, { name: "Garlic mayo", nameAr: null, keetaPrice: 0.2, source: null });
        expect(onChanged).toHaveBeenCalledTimes(1);
        expect(notify).toHaveBeenCalledWith({ kind: "created", name: "Garlic mayo", warnings: [] });
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("shows the server's refusal word for word and stays open", async () => {
        const { result, actions, onDone } = setup(CUSTOM, null);
        actions.createOption.mockRejectedValue(new KeetaApiError("Choice group 41 not found", 404));

        act(() => result.current.setField("name", "Dip"));
        await act(async () => result.current.submit());

        expect(result.current.error).toBe("Choice group 41 not found");
        expect(result.current.submitting).toBe(false);
        expect(onDone).not.toHaveBeenCalled();
    });
});

describe("useKeetaOptionForm: an existing option", () => {
    it("closes without a write when nothing changed", async () => {
        const { result, actions, onDone } = setup(CUSTOM, FREE);

        await act(async () => result.current.submit());

        expect(actions.updateOption).not.toHaveBeenCalled();
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("sends the stored price back for a price the follower owns (K5)", async () => {
        const { result, actions } = setup(EXTRAS, MUSHROOM);
        actions.updateOption.mockResolvedValue({ ...MUSHROOM, name: "Mushroom" });

        expect(result.current.priceLocked).toBe(true);
        expect(result.current.nameRequired).toBe(false);
        act(() => result.current.setField("name", "Mushroom"));
        await act(async () => result.current.submit());

        expect(actions.updateOption).toHaveBeenCalledWith(90, { name: "Mushroom", nameAr: null, keetaPrice: 0.5 });
    });

    it("deletes through the confirm, re-reads the group and closes", async () => {
        const { result, actions, onChanged, onDone, notify } = setup(CUSTOM, FREE);
        actions.deleteOption.mockResolvedValue(undefined);

        act(() => result.current.askDelete());
        expect(result.current.confirmingDelete).toBe(true);
        await act(async () => result.current.confirmDelete());

        expect(actions.deleteOption).toHaveBeenCalledWith(501);
        expect(result.current.confirmingDelete).toBe(false);
        expect(onChanged).toHaveBeenCalledTimes(1);
        expect(notify).toHaveBeenCalledWith({ kind: "deleted", name: "Garlic mayo", warnings: [] });
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("keeps the confirm open with the refusal when the group would fall below its minimum", async () => {
        const message = "The group needs at least 1 option, so its last option cannot be deleted";
        const { result, actions, onDone } = setup(CUSTOM, FREE);
        actions.deleteOption.mockRejectedValue(new KeetaApiError(message, 409));

        act(() => result.current.askDelete());
        await act(async () => result.current.confirmDelete());

        expect(result.current.confirmingDelete).toBe(true);
        expect(result.current.deleteError).toBe(message);
        expect(onDone).not.toHaveBeenCalled();
    });
});

const BOUND = { ...FREE, relatedProductId: 12, relatedKind: "SKU" as const, relatedProductName: "Margherita M" };
const OPENING = { ...FREE, nestedGroups: [{ groupId: 3, code: "grp-3", displayName: "Extras", sequence: 1 }] };

describe("useKeetaOptionForm: the related product and the nested groups", () => {
    it("blocks the one while the other is chosen", () => {
        const { result } = setup(CUSTOM, FREE);
        expect(result.current.relatedBlocked).toBe(false);
        expect(result.current.nestedBlocked).toBe(false);

        act(() => result.current.setField("relatedProductId", 12));
        expect(result.current.nestedBlocked).toBe(true);

        act(() => {
            result.current.setField("relatedProductId", null);
            result.current.setField("nestedGroupIds", [3]);
        });
        expect(result.current.nestedBlocked).toBe(false);
        expect(result.current.relatedBlocked).toBe(true);
    });

    it("writes only the relation when only the relation changed", async () => {
        const { result, actions, onChanged, onDone, notify } = setup(CUSTOM, FREE);
        actions.setRelatedProduct.mockResolvedValue(BOUND);

        act(() => result.current.setField("relatedProductId", 12));
        await act(async () => result.current.submit());

        expect(actions.updateOption).not.toHaveBeenCalled();
        expect(actions.setRelatedProduct).toHaveBeenCalledWith(501, { productId: 12, kind: "SKU" });
        expect(actions.replaceNestedGroups).not.toHaveBeenCalled();
        expect(onChanged).toHaveBeenCalledTimes(1);
        expect(notify).toHaveBeenCalledWith({ kind: "saved", name: "Garlic mayo", warnings: [] });
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("creates the option, then attaches its nested groups to the new id", async () => {
        const created = { ...FREE, id: 503 };
        const { result, actions } = setup(CUSTOM, null);
        actions.createOption.mockResolvedValue(created);
        actions.replaceNestedGroups.mockResolvedValue({ ...created, nestedGroups: OPENING.nestedGroups });

        act(() => {
            result.current.setField("name", "Garlic mayo");
            result.current.setField("nestedGroupIds", [3]);
        });
        await act(async () => result.current.submit());

        expect(actions.createOption).toHaveBeenCalledWith(41, { name: "Garlic mayo", nameAr: null, keetaPrice: null, source: null });
        expect(actions.replaceNestedGroups).toHaveBeenCalledWith(503, [3]);
        expect(actions.setRelatedProduct).not.toHaveBeenCalled();
    });

    it("clears the nested groups before it binds a product", async () => {
        const calls: string[] = [];
        const { result, actions } = setup(CUSTOM, OPENING);
        actions.replaceNestedGroups.mockImplementation(async () => {
            calls.push("groups");
            return FREE;
        });
        actions.setRelatedProduct.mockImplementation(async () => {
            calls.push("relation");
            return BOUND;
        });

        act(() => {
            result.current.setField("nestedGroupIds", []);
            result.current.setField("relatedProductId", 12);
        });
        await act(async () => result.current.submit());

        expect(calls).toEqual(["groups", "relation"]);
        expect(actions.replaceNestedGroups).toHaveBeenCalledWith(501, []);
    });

    it("clears the product before it attaches nested groups", async () => {
        const calls: string[] = [];
        const { result, actions } = setup(CUSTOM, BOUND);
        actions.setRelatedProduct.mockImplementation(async () => {
            calls.push("relation");
            return FREE;
        });
        actions.replaceNestedGroups.mockImplementation(async () => {
            calls.push("groups");
            return OPENING;
        });

        act(() => {
            result.current.setField("relatedProductId", null);
            result.current.setField("nestedGroupIds", [3]);
        });
        await act(async () => result.current.submit());

        expect(calls).toEqual(["relation", "groups"]);
        expect(actions.setRelatedProduct).toHaveBeenCalledWith(501, { productId: null, kind: null });
    });

    it("says the option was saved when a later step is refused, re-reads the group and stays open", async () => {
        const message = "That would make more than two layers of groups, and Keeta allows two";
        const { result, actions, onChanged, onDone, notify } = setup(CUSTOM, FREE);
        actions.updateOption.mockResolvedValue({ ...FREE, name: "Aioli", displayName: "Aioli" });
        actions.replaceNestedGroups.mockRejectedValue(new KeetaApiError(message, 422));

        act(() => {
            result.current.setField("name", "Aioli");
            result.current.setField("nestedGroupIds", [3]);
        });
        await act(async () => result.current.submit());

        expect(result.current.error).toBe(`The option was saved, but its related product or nested groups were not: ${message}`);
        expect(result.current.submitting).toBe(false);
        expect(onChanged).toHaveBeenCalledTimes(1);
        expect(notify).not.toHaveBeenCalled();
        expect(onDone).not.toHaveBeenCalled();
    });

    it("shows the bare refusal when nothing was written yet, and reports no change", async () => {
        const message = "The option opens nested groups, and Keeta allows either nested groups or a related product, not both; remove the nested groups first";
        const { result, actions, onChanged, onDone } = setup(CUSTOM, FREE);
        actions.setRelatedProduct.mockRejectedValue(new KeetaApiError(message, 409));

        act(() => result.current.setField("relatedProductId", 12));
        await act(async () => result.current.submit());

        expect(result.current.error).toBe(message);
        expect(onChanged).not.toHaveBeenCalled();
        expect(onDone).not.toHaveBeenCalled();
    });

    it("does not create the option twice when a save is retried after a refused step", async () => {
        const created = { ...FREE, id: 503, keetaPrice: null };
        const { result, actions, onDone } = setup(CUSTOM, null);
        actions.createOption.mockResolvedValue(created);
        actions.setRelatedProduct.mockRejectedValueOnce(new KeetaApiError("Keeta product 12 not found", 404));

        act(() => {
            result.current.setField("name", "Garlic mayo");
            result.current.setField("relatedProductId", 12);
        });
        await act(async () => result.current.submit());
        expect(result.current.error).toBe("The option was saved, but its related product or nested groups were not: Keeta product 12 not found");

        actions.setRelatedProduct.mockResolvedValue({ ...created, relatedProductId: 12, relatedKind: "SKU" });
        await act(async () => result.current.submit());

        expect(actions.createOption).toHaveBeenCalledTimes(1);
        expect(actions.updateOption).not.toHaveBeenCalled();
        expect(actions.setRelatedProduct).toHaveBeenCalledTimes(2);
        expect(actions.setRelatedProduct).toHaveBeenLastCalledWith(503, { productId: 12, kind: "SKU" });
        expect(onDone).toHaveBeenCalledTimes(1);
    });
});
