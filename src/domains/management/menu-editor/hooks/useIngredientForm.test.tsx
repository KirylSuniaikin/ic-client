import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import "../../../../shared/i18n";

import { useIngredientForm } from "./useIngredientForm";
import { IngredientStoreProvider } from "../context/IngredientStoreContext";
import { MenuNoticeContext } from "../context/MenuNoticeContext";
import type { MenuNotice } from "../context/MenuNoticeContext";
import { createIngredient, deleteIngredient, updateIngredient } from "../../../../shared/api/menuAdmin";
import { MenuAdminApiError } from "../types";
import type { IngredientRequest, IngredientTO } from "../types";
import { makeIngredient } from "../menuEditorFixtures.testutil";

jest.mock("../../../../shared/api/menuAdmin");

const mockCreate = jest.mocked(createIngredient);
const mockUpdate = jest.mocked(updateIngredient);
const mockDelete = jest.mocked(deleteIngredient);

type FormOptions = Parameters<typeof useIngredientForm>[0];

const STORED = makeIngredient({
    id: 7,
    name: "Mozzarella",
    unit: "GRAMS",
    label: "Mozzarella cheese",
    labelAr: "جبنة موزاريلا",
    defaultDeletable: true,
    defaultShowToCustomer: true,
    productId: 70,
    manualCost: 4.2,
});

// The notices the form raises are collected here instead of shown.
const notify = jest.fn<void, [MenuNotice]>();

function wrapper({ children }: { children: ReactNode }): React.JSX.Element {
    return (
        <MenuNoticeContext.Provider value={notify}>
            <IngredientStoreProvider>{children}</IngredientStoreProvider>
        </MenuNoticeContext.Provider>
    );
}

function renderForm(overrides: Partial<FormOptions> = {}) {
    const onDone = jest.fn<void, []>();
    const onSaved = jest.fn<void, [IngredientTO]>();
    const options: FormOptions = { ingredient: null, onSaved, onDone, ...overrides };
    const view = renderHook(() => useIngredientForm(options), { wrapper });
    return { ...view, onDone, onSaved };
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

beforeEach(() => {
    mockCreate.mockImplementation(async (request: IngredientRequest) => makeIngredient({ id: 20, ...request, productName: null }));
    mockUpdate.mockImplementation(async (id: number, request: IngredientRequest) => makeIngredient({ id, ...request }));
    mockDelete.mockResolvedValue(undefined);
});

describe("useIngredientForm: the draft", () => {
    it("starts a new ingredient from the empty draft, with the name it was prefilled with", () => {
        const { result } = renderForm({ prefillName: "Truffle oil" });

        expect(result.current.draft).toEqual({
            name: "Truffle oil",
            unit: "GRAMS",
            label: "",
            labelAr: "",
            defaultDeletable: false,
            defaultShowToCustomer: true,
            productId: null,
            manualCost: "",
        });
        expect(result.current.renamed).toBe(false);
    });

    it("starts an ingredient being edited from its stored values", () => {
        const { result } = renderForm({ ingredient: STORED });

        expect(result.current.draft).toEqual({
            name: "Mozzarella",
            unit: "GRAMS",
            label: "Mozzarella cheese",
            labelAr: "جبنة موزاريلا",
            defaultDeletable: true,
            defaultShowToCustomer: true,
            productId: 70,
            manualCost: "4.2",
        });
    });

    it("changes one field at a time", () => {
        const { result } = renderForm({ ingredient: STORED });

        act(() => result.current.setField("label", "Shredded mozzarella"));
        act(() => result.current.setField("unit", "PIECES"));

        expect(result.current.draft).toMatchObject({ name: "Mozzarella", label: "Shredded mozzarella", unit: "PIECES", productId: 70 });
    });

    it("turns Customer may remove off with Shown", () => {
        const { result } = renderForm({ ingredient: STORED });

        act(() => result.current.setDefaultShown(false));

        expect(result.current.draft).toMatchObject({ defaultShowToCustomer: false, defaultDeletable: false });
    });

    it("judges the draft as it changes, but counts as attempted only after a Save", () => {
        const { result } = renderForm();

        expect(result.current.errors).toEqual({ name: "required", manualCost: null });
        expect(result.current.attempted).toBe(false);

        act(() => result.current.setField("manualCost", "-1"));
        expect(result.current.errors.manualCost).toBe("negative");
        expect(result.current.attempted).toBe(false);
    });

    it("reports a rename once the cleaned name differs from the stored one", () => {
        const { result } = renderForm({ ingredient: STORED });

        act(() => result.current.setField("name", "  Mozzarella  "));
        expect(result.current.renamed).toBe(false);
        act(() => result.current.setField("name", "Mozzarella cheese"));
        expect(result.current.renamed).toBe(true);
        act(() => result.current.setField("name", "Mozzarella"));
        expect(result.current.renamed).toBe(false);
    });

    it("never reports a rename for an ingredient that is not stored yet", () => {
        const { result } = renderForm();

        act(() => result.current.setField("name", "Anything"));

        expect(result.current.renamed).toBe(false);
    });
});

describe("useIngredientForm: saving", () => {
    it("sends nothing and counts as attempted when Save is pressed with errors", async () => {
        const { result, onDone, onSaved } = renderForm();

        await act(async () => result.current.submit());

        expect(result.current.attempted).toBe(true);
        expect(mockCreate).not.toHaveBeenCalled();
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(onSaved).not.toHaveBeenCalled();
        expect(onDone).not.toHaveBeenCalled();
        expect(result.current.submitting).toBe(false);
    });

    it("creates through the store with the cleaned request, then reports the stored ingredient, then closes", async () => {
        const order: string[] = [];
        const { result, onDone, onSaved } = renderForm();
        onSaved.mockImplementation(() => {
            order.push("saved");
        });
        onDone.mockImplementation(() => {
            order.push("done");
        });
        act(() => result.current.setField("name", "  Truffle   oil "));
        act(() => result.current.setField("manualCost", "4,5"));

        await act(async () => result.current.submit());

        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(mockCreate).toHaveBeenCalledWith({
            name: "Truffle oil",
            unit: "GRAMS",
            label: null,
            labelAr: null,
            defaultDeletable: false,
            defaultShowToCustomer: true,
            productId: null,
            manualCost: 4.5,
        });
        expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 20, name: "Truffle oil" }));
        expect(order).toEqual(["saved", "done"]);
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(notify).toHaveBeenCalledWith({ kind: "created", name: "Truffle oil", warnings: [] });
    });

    it("notifies a save with the ingredient's warnings", async () => {
        mockUpdate.mockResolvedValue(makeIngredient({ id: 7, name: "Mozzarella", warnings: [{ code: "RENAMED", message: "Renamed in 3 recipes." }] }));
        const { result } = renderForm({ ingredient: STORED });
        act(() => result.current.setField("label", "Shredded"));

        await act(async () => result.current.submit());

        expect(notify).toHaveBeenCalledWith({ kind: "saved", name: "Mozzarella", warnings: ["Renamed in 3 recipes."] });
    });

    it("updates the stored ingredient by its id", async () => {
        const { result, onDone, onSaved } = renderForm({ ingredient: STORED });
        act(() => result.current.setField("label", "Shredded mozzarella"));

        await act(async () => result.current.submit());

        expect(mockUpdate).toHaveBeenCalledWith(7, expect.objectContaining({ name: "Mozzarella", label: "Shredded mozzarella", productId: 70, manualCost: 4.2 }));
        expect(mockCreate).not.toHaveBeenCalled();
        expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 7, label: "Shredded mozzarella" }));
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("stays submitting once saved, because the sheet is closing and a second Save would repeat the write", async () => {
        const { result } = renderForm({ prefillName: "Basil" });

        await act(async () => result.current.submit());

        expect(result.current.submitting).toBe(true);
    });

    it("sends one write for two Saves while the first is in flight", async () => {
        const write = deferred<IngredientTO>();
        mockCreate.mockReturnValue(write.promise);
        const { result, onDone } = renderForm({ prefillName: "Basil" });

        act(() => {
            void result.current.submit();
        });
        expect(result.current.submitting).toBe(true);
        act(() => {
            void result.current.submit();
        });
        await act(async () => write.resolve(makeIngredient({ id: 20, name: "Basil" })));

        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(onDone).toHaveBeenCalledTimes(1);
    });
});

describe("useIngredientForm: a refused save", () => {
    it("puts a taken name on the name field alone, and stops submitting", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "An ingredient named Basil already exists"));
        const { result, onDone, onSaved } = renderForm({ prefillName: "Basil" });

        await act(async () => result.current.submit());

        expect(result.current.nameServerError).toBe("An ingredient named Basil already exists");
        expect(result.current.error).toBeNull();
        expect(result.current.submitting).toBe(false);
        expect(onSaved).not.toHaveBeenCalled();
        expect(onDone).not.toHaveBeenCalled();
    });

    it("clears the taken-name message as soon as the name is edited", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "An ingredient named Basil already exists"));
        const { result } = renderForm({ prefillName: "Basil" });
        await act(async () => result.current.submit());

        act(() => result.current.setField("name", "Basil leaves"));

        expect(result.current.nameServerError).toBeNull();
    });

    it("keeps any other refusal, with the server's words, apart from the name field", async () => {
        mockUpdate.mockRejectedValue(new MenuAdminApiError(409, "IN_USE", "Mozzarella is used by 4 recipe lines, so its unit cannot change"));
        const { result, onDone } = renderForm({ ingredient: STORED });
        act(() => result.current.setField("unit", "PIECES"));

        await act(async () => result.current.submit());

        expect(result.current.error).toBe("Mozzarella is used by 4 recipe lines, so its unit cannot change");
        expect(result.current.nameServerError).toBeNull();
        expect(result.current.draft.unit).toBe("PIECES");
        expect(result.current.submitting).toBe(false);
        expect(onDone).not.toHaveBeenCalled();
    });

    it("words a failure that carries no message with the shared fallback", async () => {
        mockCreate.mockRejectedValue(new Error(""));
        const { result } = renderForm({ prefillName: "Basil" });

        await act(async () => result.current.submit());

        expect(result.current.error).toBe("Request failed");
    });

    it("forgets the earlier refusal when the next attempt starts", async () => {
        mockCreate.mockRejectedValueOnce(new MenuAdminApiError(422, "INVALID", "Try again later"));
        const { result, onDone } = renderForm({ prefillName: "Basil" });
        await act(async () => result.current.submit());
        expect(result.current.error).toBe("Try again later");

        await act(async () => result.current.submit());

        expect(result.current.error).toBeNull();
        expect(mockCreate).toHaveBeenCalledTimes(2);
        expect(onDone).toHaveBeenCalledTimes(1);
    });
});

describe("useIngredientForm: deleting", () => {
    it("only asks first: nothing is removed until the owner confirms", () => {
        const { result } = renderForm({ ingredient: STORED });

        act(() => result.current.askDelete());

        expect(result.current.confirmingDelete).toBe(true);
        expect(mockDelete).not.toHaveBeenCalled();
    });

    it("removes the ingredient through the store and closes on confirm", async () => {
        const { result, onDone, onSaved } = renderForm({ ingredient: STORED });
        act(() => result.current.askDelete());

        await act(async () => result.current.confirmDelete());

        expect(mockDelete).toHaveBeenCalledWith(7);
        expect(onDone).toHaveBeenCalledTimes(1);
        expect(onSaved).not.toHaveBeenCalled();
        expect(notify).toHaveBeenCalledWith({ kind: "deleted", name: "Mozzarella", warnings: [] });
    });

    it("keeps a refusal on the confirm, stays open and lets the owner try again", async () => {
        mockDelete.mockRejectedValueOnce(new MenuAdminApiError(409, "IN_USE", "Mozzarella is used by 4 recipe lines"));
        const { result, onDone } = renderForm({ ingredient: STORED });
        act(() => result.current.askDelete());

        await act(async () => result.current.confirmDelete());

        expect(result.current.deleteError).toBe("Mozzarella is used by 4 recipe lines");
        expect(result.current.confirmingDelete).toBe(true);
        expect(result.current.submitting).toBe(false);
        expect(result.current.error).toBeNull();
        expect(onDone).not.toHaveBeenCalled();
        await act(async () => result.current.confirmDelete());
        expect(result.current.deleteError).toBeNull();
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("drops the confirm and the refusal on cancel", async () => {
        mockDelete.mockRejectedValueOnce(new MenuAdminApiError(409, "IN_USE", "Mozzarella is used by 4 recipe lines"));
        const { result } = renderForm({ ingredient: STORED });
        act(() => result.current.askDelete());
        await act(async () => result.current.confirmDelete());

        act(() => result.current.cancelDelete());

        expect(result.current.confirmingDelete).toBe(false);
        expect(result.current.deleteError).toBeNull();
    });

    it("has nothing to delete for an ingredient that is not stored yet", async () => {
        const { result, onDone } = renderForm({ prefillName: "Basil" });

        await act(async () => result.current.confirmDelete());

        expect(mockDelete).not.toHaveBeenCalled();
        expect(onDone).not.toHaveBeenCalled();
    });
});
