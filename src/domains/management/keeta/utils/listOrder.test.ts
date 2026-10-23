import { describe, it, expect } from "@jest/globals";
import { moveItem, sameIds } from "./listOrder";

describe("moveItem", () => {
    it("swaps an item with the one after it when moved down", () => {
        expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    });

    it("swaps an item with the one before it when moved up", () => {
        expect(moveItem([1, 2, 3], 2, -1)).toEqual([1, 3, 2]);
    });

    it("leaves the list as it is when the first item is moved up", () => {
        expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    });

    it("leaves the list as it is when the last item is moved down", () => {
        expect(moveItem([1, 2, 3], 2, 1)).toEqual([1, 2, 3]);
    });

    it("never changes the list it was given", () => {
        const original = [1, 2, 3];

        moveItem(original, 0, 1);

        expect(original).toEqual([1, 2, 3]);
    });
});

describe("sameIds", () => {
    it("is true for the same ids in the same order", () => {
        expect(sameIds([1, 2], [1, 2])).toBe(true);
    });

    it("is false for the same ids in another order", () => {
        expect(sameIds([1, 2], [2, 1])).toBe(false);
    });

    it("is false for lists of different length", () => {
        expect(sameIds([1], [1, 2])).toBe(false);
    });
});
