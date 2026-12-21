import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "../../../../../shared/i18n";

import { CategorySheet } from "./CategorySheet";
import { useMenuCategories } from "../../hooks/useMenuCategories";
import { createMenuCategory, renameMenuCategory } from "../../../../../shared/api/menuAdmin";
import type { CategoryTO } from "../../types";
import { makeCategory } from "../../menuEditorFixtures.testutil";

jest.mock("../../../../../shared/api/menuAdmin");

const mockCreate = jest.mocked(createMenuCategory);
const mockRename = jest.mocked(renameMenuCategory);

function Harness({ category, onClose }: { category: CategoryTO | null; onClose: () => void }): React.JSX.Element {
    const categories = useMenuCategories();
    return <CategorySheet open category={category} categories={categories} onClose={onClose} />;
}

function renderSheet(category: CategoryTO | null = null) {
    const onClose = jest.fn<void, []>();
    render(<Harness category={category} onClose={onClose} />);
    return { onClose };
}

function field(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

describe("CategorySheet: add mode", () => {
    it("starts empty, as one size, with removal off", () => {
        renderSheet();

        expect(textOf("menu-category-sheet")).toContain("Add category");
        expect(field("menu-category-name").value).toBe("");
        expect(field("menu-category-name-ar").getAttribute("dir")).toBe("rtl");
        expect(screen.getByTestId("menu-category-sizes-ONE").getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByTestId("menu-category-sizes-SML").getAttribute("aria-pressed")).toBe("false");
        expect(field("menu-category-removable").checked).toBe(false);
        expect(textOf("menu-category-save")).toBe("Create");
        expect(screen.queryByTestId("menu-category-delete")).toBeNull();
        expect(screen.queryByTestId("menu-category-fixed")).toBeNull();
    });

    it("labels the sizes One size and S, M, L", () => {
        renderSheet();

        expect(textOf("menu-category-sizes-ONE")).toBe("One size");
        expect(textOf("menu-category-sizes-SML")).toBe("S, M, L");
    });

    it("switches the sizes from one size to S, M, L through aria-pressed", () => {
        renderSheet();

        fireEvent.click(screen.getByTestId("menu-category-sizes-SML"));

        expect(screen.getByTestId("menu-category-sizes-SML").getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByTestId("menu-category-sizes-ONE").getAttribute("aria-pressed")).toBe("false");
    });

    it("turns removal on when the removable row's label text is clicked", () => {
        renderSheet();

        fireEvent.click(screen.getByText("Customers may remove ingredients"));

        expect(field("menu-category-removable").checked).toBe(true);
    });

    it("keeps the sizes chosen when the chosen button is clicked again", () => {
        renderSheet();
        fireEvent.click(screen.getByTestId("menu-category-sizes-SML"));

        fireEvent.click(screen.getByTestId("menu-category-sizes-SML"));

        expect(screen.getByTestId("menu-category-sizes-SML").getAttribute("aria-pressed")).toBe("true");
    });

    it("waits for the first Create before saying the name is required, and sends nothing", () => {
        renderSheet();

        expect(screen.queryByText("Required.")).toBeNull();
        fireEvent.click(screen.getByTestId("menu-category-save"));

        expect(screen.getByText("Required.")).toBeTruthy();
        expect(mockCreate).not.toHaveBeenCalled();
    });

    it("says at once that a name is too long", () => {
        renderSheet();

        fireEvent.change(field("menu-category-name"), { target: { value: "a".repeat(256) } });
        fireEvent.change(field("menu-category-name-ar"), { target: { value: "ل".repeat(256) } });

        expect(screen.getAllByText("Use at most 255 characters.")).toHaveLength(2);
    });
});

describe("CategorySheet: rename mode", () => {
    it("has no sizes toggle and no removal switch, only the fixed rules as text", () => {
        renderSheet(makeCategory({ sizes: "ONE", removableShown: false }));

        expect(textOf("menu-category-sheet")).toContain("Edit category");
        expect(screen.queryByTestId("menu-category-sizes")).toBeNull();
        expect(screen.queryByTestId("menu-category-sizes-ONE")).toBeNull();
        expect(screen.queryByTestId("menu-category-removable")).toBeNull();
        expect(textOf("menu-category-fixed")).toBe("Sizes: One sizeNo ingredient removal");
        expect(textOf("menu-category-save")).toBe("Save");
        expect(screen.getByTestId("menu-category-delete")).toBeTruthy();
    });

    it("prefills an empty Arabic name when the category has none", () => {
        renderSheet(makeCategory({ nameAr: null }));

        expect(field("menu-category-name-ar").value).toBe("");
    });
});

describe("CategorySheet: closing", () => {
    // The drizzle sheet's behaviour: unsaved changes are dropped without a prompt.
    it("closes at once from Cancel, even with changes, and sends nothing", () => {
        const { onClose } = renderSheet(makeCategory());
        fireEvent.change(field("menu-category-name"), { target: { value: "Rolls" } });

        fireEvent.click(screen.getByTestId("menu-category-cancel"));

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockRename).not.toHaveBeenCalled();
    });

    it("closes at once from Escape, even with changes, and sends nothing", () => {
        const { onClose } = renderSheet();
        fireEvent.change(field("menu-category-name"), { target: { value: "Desserts" } });

        fireEvent.keyDown(screen.getByTestId("menu-category-sheet"), { key: "Escape" });

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockCreate).not.toHaveBeenCalled();
    });
});
