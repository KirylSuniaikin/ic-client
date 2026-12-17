import { describe, it, expect } from "@jest/globals";
import {
    categoryErrors,
    draftFromCategory,
    emptyCategoryDraft,
    hasCategoryErrors,
    isCategoryDirty,
    toCreateRequest,
    toRenameRequest,
} from "./categoryDraft";
import type { CategoryDraft } from "./categoryDraft";
import { makeCategory } from "../menuEditorFixtures.testutil";

function draft(overrides: Partial<CategoryDraft> = {}): CategoryDraft {
    return { ...emptyCategoryDraft(), name: "Wraps", ...overrides };
}

describe("categoryDraft: starting points", () => {
    it("starts a new category empty, as one size, with no ingredient removal", () => {
        expect(emptyCategoryDraft()).toEqual({ name: "", nameAr: "", sizes: "ONE", removableShown: false });
    });

    it("starts a rename from the stored names and rules", () => {
        expect(draftFromCategory(makeCategory())).toEqual({ name: "Wraps", nameAr: "لفائف", sizes: "SML", removableShown: true });
    });

    it("reads a missing Arabic name as an empty field", () => {
        expect(draftFromCategory(makeCategory({ nameAr: null })).nameAr).toBe("");
    });
});

describe("categoryDraft: errors", () => {
    it("requires a name, and blank space is no name", () => {
        expect(categoryErrors(draft({ name: "" })).name).toBe("required");
        expect(categoryErrors(draft({ name: "   " })).name).toBe("required");
    });

    it("takes a name of 255 characters after cleaning and refuses 256", () => {
        expect(categoryErrors(draft({ name: `  ${"a".repeat(255)}  ` })).name).toBeNull();
        expect(categoryErrors(draft({ name: "a".repeat(256) })).name).toBe("tooLong");
    });

    it("leaves the Arabic name optional", () => {
        expect(categoryErrors(draft({ nameAr: "" }))).toEqual({ name: null, nameAr: null });
    });

    it("refuses an Arabic name longer than 255 characters after cleaning", () => {
        expect(categoryErrors(draft({ nameAr: ` ${"ل".repeat(255)} ` })).nameAr).toBeNull();
        expect(categoryErrors(draft({ nameAr: "ل".repeat(256) })).nameAr).toBe("tooLong");
    });

    it("says whether anything blocks the save", () => {
        expect(hasCategoryErrors(categoryErrors(draft()))).toBe(false);
        expect(hasCategoryErrors(categoryErrors(draft({ name: "" })))).toBe(true);
        expect(hasCategoryErrors(categoryErrors(draft({ nameAr: "ل".repeat(256) })))).toBe(true);
    });
});

describe("categoryDraft: requests", () => {
    it("creates with cleaned names and the chosen rules", () => {
        expect(toCreateRequest(draft({ name: "  Hot   Wraps ", nameAr: " لفائف  حارة ", sizes: "SML", removableShown: true }))).toEqual({
            name: "Hot Wraps",
            nameAr: "لفائف حارة",
            sizes: "SML",
            removableShown: true,
        });
    });

    it("sends a blank Arabic name as null", () => {
        expect(toCreateRequest(draft({ nameAr: "   " })).nameAr).toBeNull();
        expect(toRenameRequest(draft({ nameAr: "" })).nameAr).toBeNull();
    });

    it("renames with the two cleaned names only", () => {
        expect(toRenameRequest(draft({ name: " Rolls ", nameAr: "لفائف", sizes: "SML", removableShown: true }))).toEqual({
            name: "Rolls",
            nameAr: "لفائف",
        });
    });
});

describe("categoryDraft: dirty tracking", () => {
    const baseline = draftFromCategory(makeCategory());

    it("is clean while the draft is what the sheet opened with", () => {
        expect(isCategoryDirty({ ...baseline }, baseline)).toBe(false);
    });

    it.each([
        { field: "name", change: { name: "Rolls" } },
        { field: "nameAr", change: { nameAr: "" } },
        { field: "sizes", change: { sizes: "ONE" as const } },
        { field: "removableShown", change: { removableShown: false } },
    ])("is dirty once $field changes", ({ change }) => {
        expect(isCategoryDirty({ ...baseline, ...change }, baseline)).toBe(true);
    });
});
