import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaCategorySheet } from "./KeetaCategorySheet";
import { KeetaApiError } from "../../types";
import type { CategoryRequest, KeetaAvailableTimeTO, KeetaCategoryTO } from "../../types";
import { makeCategory } from "../../keetaCatalogFixtures.testutil";

const WEEKLY: KeetaAvailableTimeTO = { code: 1, values: ["09:00-17:00", "", "", "", "", "", ""] };

interface RenderOptions {
    category?: KeetaCategoryTO | null;
    onSave?: (request: CategoryRequest) => Promise<unknown>;
    open?: boolean;
}

function renderSheet({ category = null, onSave = async () => undefined, open = true }: RenderOptions = {}) {
    const save = jest.fn(onSave);
    const onClose = jest.fn();
    render(<KeetaCategorySheet open={open} category={category} onSave={save} onClose={onClose} />);
    return { save, onClose };
}

function saveButton(): HTMLButtonElement {
    return screen.getByTestId("keeta-category-save") as HTMLButtonElement;
}

function type(testId: string, value: string): void {
    fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

describe("KeetaCategorySheet: a new category", () => {
    it("is titled Add category and starts empty and all day", () => {
        renderSheet();

        expect(screen.getByTestId("keeta-category-sheet").textContent).toContain("Add category");
        expect((screen.getByTestId("keeta-category-name") as HTMLInputElement).value).toBe("");
        expect(screen.getByTestId("keeta-time-window-all").getAttribute("aria-pressed")).toBe("true");
    });

    it("renders nothing while it is closed", () => {
        renderSheet({ open: false });

        expect(screen.queryByTestId("keeta-category-sheet")).toBeNull();
    });

    it("cannot be saved without a name, since a new category has nothing to fall back to", () => {
        renderSheet();

        expect(saveButton().disabled).toBe(true);
        type("keeta-category-name", "   ");
        expect(saveButton().disabled).toBe(true);
        type("keeta-category-name", "Desserts");
        expect(saveButton().disabled).toBe(false);
    });

    it("sends the stripped names and no window, then closes", async () => {
        const { save, onClose } = renderSheet();

        type("keeta-category-name", "  Desserts ");
        type("keeta-category-name-ar", " حلويات ");
        fireEvent.click(saveButton());

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(save).toHaveBeenCalledWith({ name: "Desserts", nameAr: "حلويات", availableTime: null });
    });

    it("sends an empty Arabic name as no Arabic name", async () => {
        const { save } = renderSheet();

        type("keeta-category-name", "Desserts");
        fireEvent.click(saveButton());

        await waitFor(() => expect(save).toHaveBeenCalled());
        expect(save.mock.calls[0][0].nameAr).toBeNull();
    });

    it("takes the Arabic name right to left", () => {
        renderSheet();

        expect(screen.getByTestId("keeta-category-name-ar").getAttribute("dir")).toBe("rtl");
    });

    it("sends a weekly selling window chosen in the hours dialog", async () => {
        const { save, onClose } = renderSheet();
        type("keeta-category-name", "Lunch");

        fireEvent.click(screen.getByTestId("keeta-time-window-weekly"));
        const days = await screen.findAllByRole("switch");
        fireEvent.click(days[1]);
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(screen.queryAllByRole("switch")).toHaveLength(0));
        fireEvent.click(saveButton());

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(save).toHaveBeenCalledWith({
            name: "Lunch",
            nameAr: null,
            availableTime: { code: 1, values: ["12:00-23:59", "", "", "", "", "", ""] },
        });
    });
});

describe("KeetaCategorySheet: an existing category", () => {
    it("is titled Edit category and starts from the stored names and window", () => {
        renderSheet({ category: makeCategory({ id: 4, name: "Lunch", nameAr: "غداء", availableTime: WEEKLY }) });

        expect(screen.getByTestId("keeta-category-sheet").textContent).toContain("Edit category");
        expect((screen.getByTestId("keeta-category-name") as HTMLInputElement).value).toBe("Lunch");
        expect((screen.getByTestId("keeta-category-name-ar") as HTMLInputElement).value).toBe("غداء");
        expect(screen.getByTestId("keeta-time-window-summary").textContent).toContain("09:00-17:00");
    });

    it("keeps the stored window when only the name changes", async () => {
        const { save } = renderSheet({ category: makeCategory({ id: 4, name: "Lunch", nameAr: null, availableTime: WEEKLY }) });

        type("keeta-category-name", "Lunch menu");
        fireEvent.click(saveButton());

        await waitFor(() => expect(save).toHaveBeenCalled());
        expect(save).toHaveBeenCalledWith({ name: "Lunch menu", nameAr: null, availableTime: WEEKLY });
    });

    it("clears the window with All day", async () => {
        const { save } = renderSheet({ category: makeCategory({ id: 4, name: "Lunch", availableTime: WEEKLY }) });

        fireEvent.click(screen.getByTestId("keeta-time-window-all"));
        fireEvent.click(saveButton());

        await waitFor(() => expect(save).toHaveBeenCalled());
        expect(save.mock.calls[0][0].availableTime).toBeNull();
    });

    it("cannot clear the name of a category that was made here, which has no web wording to fall back to", () => {
        renderSheet({ category: makeCategory({ id: 4, name: "Lunch", sourceCategory: null }) });

        type("keeta-category-name", "");

        expect(saveButton().disabled).toBe(true);
    });

    it("can clear the name of a category made from the web menu, and says which wording is then used", async () => {
        const { save } = renderSheet({ category: makeCategory({ id: 4, name: "Pies", sourceCategory: "Pizza", nameAr: null }) });

        expect(screen.getByTestId("keeta-category-sheet").textContent).toContain("Leave empty to use “Pizza” from the web menu.");
        type("keeta-category-name", "");
        expect(saveButton().disabled).toBe(false);
        fireEvent.click(saveButton());

        await waitFor(() => expect(save).toHaveBeenCalledWith({ name: null, nameAr: null, availableTime: null }));
    });
});

describe("KeetaCategorySheet: a refusal", () => {
    it("shows the server's words, stays open and lets the owner save again", async () => {
        const { save, onClose } = renderSheet({
            onSave: async () => {
                throw new KeetaApiError("Selling hours: the periods of Monday overlap", 422);
            },
        });
        type("keeta-category-name", "Lunch");

        fireEvent.click(saveButton());

        expect((await screen.findByTestId("keeta-category-error")).textContent).toContain("Selling hours: the periods of Monday overlap");
        expect(onClose).not.toHaveBeenCalled();
        expect(saveButton().disabled).toBe(false);
        fireEvent.click(saveButton());
        await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    });

    it("words a failure that carries no message as a failed request", async () => {
        renderSheet({
            onSave: async () => {
                throw new Error("");
            },
        });
        type("keeta-category-name", "Lunch");

        fireEvent.click(saveButton());

        expect((await screen.findByTestId("keeta-category-error")).textContent).toBe("Request failed");
    });

    it("sends one request however often Save is pressed while it is running", async () => {
        let finish: () => void = () => undefined;
        const { save, onClose } = renderSheet({
            onSave: () => new Promise<void>(resolve => {
                finish = resolve;
            }),
        });
        type("keeta-category-name", "Lunch");

        fireEvent.click(saveButton());
        await waitFor(() => expect(saveButton().disabled).toBe(true));
        fireEvent.click(saveButton());
        finish();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(save).toHaveBeenCalledTimes(1);
    });
});
