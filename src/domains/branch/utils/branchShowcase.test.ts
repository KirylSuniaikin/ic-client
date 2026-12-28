import { describe, it, expect } from "@jest/globals";
import { BRANCH_SHOWCASE, getBranchShowcase } from "./branchShowcase";
import type { ShowcaseText } from "./branchShowcase";

const CDN = "https://media.test/ic-pizza/branches/1";

function isFilled(text: ShowcaseText): boolean {
    return text.en.trim().length > 0 && text.ar.trim().length > 0;
}

describe("getBranchShowcase", () => {
    it("returns null for a branch with no photos and no note", () => {
        expect(getBranchShowcase({ branchNo: -1, photos: [] }, "en")).toBeNull();
    });

    it("returns null for a branch object that carries no photos field at all", () => {
        expect(getBranchShowcase({ branchNo: -1 }, "en")).toBeNull();
    });

    it("shows the photos the backend sent, in the order it sent them", () => {
        const showcase = getBranchShowcase(
            { branchNo: -1, photos: [`${CDN}/01-storefront.webp`, `${CDN}/02-oven.webp`] },
            "en",
        );

        expect(showcase).toEqual({
            photos: [
                { src: `${CDN}/01-storefront.webp`, alt: null },
                { src: `${CDN}/02-oven.webp`, alt: null },
            ],
            findUs: null,
        });
    });

    it("drops a blank photo address", () => {
        const showcase = getBranchShowcase({ branchNo: -1, photos: ["", `${CDN}/02-oven.webp`, "  "] }, "en");

        expect(showcase?.photos).toEqual([{ src: `${CDN}/02-oven.webp`, alt: null }]);
    });

    it("returns null when every photo address is blank", () => {
        expect(getBranchShowcase({ branchNo: -1, photos: [""] }, "en")).toBeNull();
    });
});

// Passes trivially while the config is empty; it is here for the owner's future edits, so a
// missing translation fails the suite instead of shipping a broken card.
describe("BRANCH_SHOWCASE config", () => {
    it("fills in both English and Arabic for every how-to-find-us note", () => {
        for (const entry of Object.values(BRANCH_SHOWCASE)) {
            expect(isFilled(entry.findUs)).toBe(true);
        }
    });
});
