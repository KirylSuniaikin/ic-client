import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";

import { KeetaCard } from "./KeetaCard";
import type { KeetaSectionKey } from "./KeetaCard";
import { logger } from "../../../../shared/utils/logger";

// The folding card itself is pinned in FoldableCard.test.tsx; this pins the key Keeta remembers its folds under.

const SECTION_KEYS: readonly KeetaSectionKey[] = ["categories", "products", "groups", "sync", "syncHistory"];

function renderCard(sectionKey?: KeetaSectionKey): RenderResult {
    return render(
        <KeetaCard title="Categories" subtitle="Pick one" testId="card" sectionKey={sectionKey}>
            <p data-testid="card-child">Rows</p>
        </KeetaCard>
    );
}

function toggle(): HTMLElement {
    return screen.getByTestId("card-toggle");
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("KeetaCard: the fold it remembers", () => {
    it("stores 'collapsed' under keetaAdmin.section.categories, and opens folded after a remount", () => {
        const view = renderCard("categories");

        fireEvent.click(toggle());

        expect(window.localStorage.getItem("keetaAdmin.section.categories")).toBe("collapsed");
        view.unmount();

        renderCard("categories");

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(screen.getByTestId("card-body").hidden).toBe(true);
    });

    it.each(SECTION_KEYS)("keeps the fold of the %s section under its own keetaAdmin.section key and nowhere else", sectionKey => {
        renderCard(sectionKey);

        fireEvent.click(toggle());

        expect(window.localStorage.getItem(`keetaAdmin.section.${sectionKey}`)).toBe("collapsed");
        expect(window.localStorage).toHaveLength(1);
    });

    it("opens expanded when nothing is stored, because it sets no default of its own", () => {
        renderCard("categories");

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByTestId("card-body").hidden).toBe(false);
    });

    it("reads exactly keetaAdmin.section.categories, once, at mount", () => {
        const read = jest.spyOn(Storage.prototype, "getItem");
        renderCard("categories");

        fireEvent.click(toggle());
        fireEvent.click(toggle());

        expect(read).toHaveBeenCalledTimes(1);
        expect(read).toHaveBeenCalledWith("keetaAdmin.section.categories");
    });

    it("keeps the children mounted while folded, as it always has", () => {
        renderCard("categories");

        fireEvent.click(toggle());

        expect(screen.getByTestId("card-body").hidden).toBe(true);
        expect(screen.getByTestId("card-body").contains(screen.getByTestId("card-child"))).toBe(true);
    });

    it("keeps the children mounted even when it opens folded, because it sets no lazy", () => {
        window.localStorage.setItem("keetaAdmin.section.categories", "collapsed");

        renderCard("categories");

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(screen.getByTestId("card-body").hidden).toBe(true);
        expect(screen.getByTestId("card-body").contains(screen.getByTestId("card-child"))).toBe(true);
    });

    it("opens expanded for a stray stored value, so a stray value never hides a Keeta card", () => {
        window.localStorage.setItem("keetaAdmin.section.categories", "garbage");

        renderCard("categories");

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByTestId("card-body").hidden).toBe(false);
    });

    it("opens expanded, and warns once, when the browser blocks storage, and still folds in memory", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("storage is blocked");
        });
        jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("storage is blocked");
        });

        renderCard("categories");

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(warn).toHaveBeenCalledTimes(1);

        fireEvent.click(toggle());

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(screen.getByTestId("card-body").hidden).toBe(true);
    });
});

describe("KeetaCard: what it hands to the shared card", () => {
    it("passes its title, subtitle, count, actions and children on", () => {
        render(
            <KeetaCard
                title="Categories"
                subtitle="Pick one"
                count={6}
                testId="card"
                sectionKey="categories"
                actions={<button type="button">Add</button>}
            >
                <p>Rows</p>
            </KeetaCard>
        );

        expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Categories (6)");
        expect(screen.getByTestId("card-count").textContent).toBe("(6)");
        expect(screen.getByText("Pick one")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Add" })).toBeTruthy();
        expect(screen.getByText("Rows")).toBeTruthy();
    });
});

describe("KeetaCard: without a section key", () => {
    it("has no toggle and no body wrapper, and never touches storage", () => {
        const read = jest.spyOn(Storage.prototype, "getItem");
        const write = jest.spyOn(Storage.prototype, "setItem");

        renderCard();

        expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Categories");
        expect(screen.queryByTestId("card-toggle")).toBeNull();
        expect(screen.queryByTestId("card-body")).toBeNull();
        expect(screen.queryByRole("button")).toBeNull();
        expect(screen.getByTestId("card-child")).toBeTruthy();
        expect(read).not.toHaveBeenCalled();
        expect(write).not.toHaveBeenCalled();
    });
});
