import { jest, describe, it, expect } from "@jest/globals";
import { createElement } from "react";
import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import "../../../../shared/i18n";

import { useCategoryForm } from "./useCategoryForm";
import { MenuNoticeContext } from "../context/MenuNoticeContext";
import type { MenuNotice } from "../context/MenuNoticeContext";
import { MenuAdminApiError } from "../types";
import type { CategoryCreateRequest, CategoryRenameRequest, CategoryTO } from "../types";
import { makeCategory } from "../menuEditorFixtures.testutil";

const WRAPS = makeCategory({ itemCount: 2 });
const IN_USE = "'Wraps' still has 2 item(s). Archive them before deleting the category.";

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

function renderForm(category: CategoryTO | null) {
    const notify = jest.fn<void, [MenuNotice]>();
    const onDone = jest.fn<void, []>();
    const create = jest.fn<Promise<CategoryTO>, [CategoryCreateRequest]>();
    const rename = jest.fn<Promise<CategoryTO>, [number, CategoryRenameRequest]>();
    const remove = jest.fn<Promise<void>, [number]>();
    const wrapper = ({ children }: { children: ReactNode }) => createElement(MenuNoticeContext.Provider, { value: notify }, children);
    const view = renderHook(() => useCategoryForm({ category, categories: { create, rename, remove }, onDone }), { wrapper });
    return { ...view, notify, onDone, create, rename, remove };
}

describe("useCategoryForm: create", () => {
    it("sends nothing while the draft has errors, and shows them only from the first Save", async () => {
        const { result, create, onDone } = renderForm(null);
        expect(result.current.attempted).toBe(false);
        expect(result.current.errors.name).toBe("required");

        await act(async () => result.current.submit());

        expect(result.current.attempted).toBe(true);
        expect(create).not.toHaveBeenCalled();
        expect(onDone).not.toHaveBeenCalled();
    });

    it("creates from the draft, notifies with the answer's name, then closes", async () => {
        const { result, create, notify, onDone } = renderForm(null);
        create.mockResolvedValue(makeCategory({ id: 10, category: "Desserts" }));
        act(() => {
            result.current.setField("name", " Desserts ");
            result.current.setField("sizes", "SML");
            result.current.setField("removableShown", true);
        });

        await act(async () => result.current.submit());

        expect(create).toHaveBeenCalledWith({ name: "Desserts", nameAr: null, sizes: "SML", removableShown: true });
        expect(notify).toHaveBeenCalledWith({ kind: "created", name: "Desserts", warnings: [] });
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("sends one request however often Save is pressed while it is out", async () => {
        const { result, create } = renderForm(null);
        const held = deferred<CategoryTO>();
        create.mockReturnValue(held.promise);
        act(() => result.current.setField("name", "Desserts"));

        await act(async () => {
            void result.current.submit();
        });
        await act(async () => {
            void result.current.submit();
        });
        await act(async () => held.resolve(makeCategory({ id: 10, category: "Desserts" })));

        expect(create).toHaveBeenCalledTimes(1);
    });

    it("puts a taken name under the name field, and clears it once the name changes", async () => {
        const { result, create, onDone } = renderForm(null);
        create.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "Another category is already called 'Wraps'"));
        act(() => result.current.setField("name", "Wraps"));

        await act(async () => result.current.submit());

        expect(result.current.nameServerError).toBe("Another category is already called 'Wraps'");
        expect(result.current.submitError).toBeNull();
        expect(result.current.submitting).toBe(false);
        expect(onDone).not.toHaveBeenCalled();

        act(() => result.current.setField("name", "Rolls"));
        expect(result.current.nameServerError).toBeNull();
    });

    it("shows any other refusal as the form's error", async () => {
        const { result, create } = renderForm(null);
        create.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "'Best Sellers' is reserved for the website's best-seller section"));
        act(() => result.current.setField("name", "Best Sellers"));

        await act(async () => result.current.submit());

        expect(result.current.submitError).toBe("'Best Sellers' is reserved for the website's best-seller section");
        expect(result.current.nameServerError).toBeNull();
    });
});

describe("useCategoryForm: rename", () => {
    it("starts from the stored names and is clean until one changes", () => {
        const { result } = renderForm(WRAPS);

        expect(result.current.draft).toEqual({ name: "Wraps", nameAr: "لفائف", sizes: "SML", removableShown: true });
        expect(result.current.dirty).toBe(false);

        act(() => result.current.setField("name", "Rolls"));
        expect(result.current.dirty).toBe(true);
    });

    it("renames with both names, notifies with the answer's name, then closes", async () => {
        const { result, rename, notify, onDone } = renderForm(WRAPS);
        rename.mockResolvedValue({ ...WRAPS, category: "Rolls" });
        act(() => result.current.setField("name", "Rolls"));

        await act(async () => result.current.submit());

        expect(rename).toHaveBeenCalledWith(9, { name: "Rolls", nameAr: "لفائف" });
        expect(notify).toHaveBeenCalledWith({ kind: "saved", name: "Rolls", warnings: [] });
        expect(onDone).toHaveBeenCalledTimes(1);
    });
});

describe("useCategoryForm: delete", () => {
    it("asks before deleting, and deletes nothing until confirmed", () => {
        const { result, remove } = renderForm(WRAPS);

        act(() => result.current.askDelete());

        expect(result.current.confirmingDelete).toBe(true);
        expect(remove).not.toHaveBeenCalled();
    });

    it("keeps the confirm open with the server's words, verbatim, when the delete is refused", async () => {
        const { result, remove, notify, onDone } = renderForm(WRAPS);
        remove.mockRejectedValue(new MenuAdminApiError(409, "IN_USE", IN_USE));
        act(() => result.current.askDelete());

        await act(async () => result.current.confirmDelete());

        expect(remove).toHaveBeenCalledWith(9);
        expect(result.current.confirmingDelete).toBe(true);
        expect(result.current.deleteError).toBe(IN_USE);
        expect(result.current.submitting).toBe(false);
        expect(notify).not.toHaveBeenCalled();
        expect(onDone).not.toHaveBeenCalled();
    });

    it("clears the refusal when the confirm is cancelled", async () => {
        const { result, remove } = renderForm(WRAPS);
        remove.mockRejectedValue(new MenuAdminApiError(409, "IN_USE", IN_USE));
        act(() => result.current.askDelete());
        await act(async () => result.current.confirmDelete());

        act(() => result.current.cancelDelete());

        expect(result.current.confirmingDelete).toBe(false);
        expect(result.current.deleteError).toBeNull();
    });

    it("notifies the deletion and closes once the server has taken it", async () => {
        const { result, remove, notify, onDone } = renderForm(WRAPS);
        remove.mockResolvedValue(undefined);
        act(() => result.current.askDelete());

        await act(async () => result.current.confirmDelete());

        expect(notify).toHaveBeenCalledWith({ kind: "deleted", name: "Wraps", warnings: [] });
        expect(result.current.confirmingDelete).toBe(false);
        expect(onDone).toHaveBeenCalledTimes(1);
    });
});
