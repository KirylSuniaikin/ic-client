import { describe, it, expect } from "@jest/globals";
import { moveItem, moveItemTo, orderByIds, sameIds } from "./listOrder";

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

describe("moveItemTo", () => {
    it("moves an item down several places, the rows it passes shifting up", () => {
        expect(moveItemTo([1, 2, 3, 4], 0, 2)).toEqual([2, 3, 1, 4]);
    });

    it("moves an item up several places, the rows it passes shifting down", () => {
        expect(moveItemTo([1, 2, 3, 4], 3, 1)).toEqual([1, 4, 2, 3]);
    });

    it("moves an item to the first and to the last place", () => {
        expect(moveItemTo([1, 2, 3, 4], 3, 0)).toEqual([4, 1, 2, 3]);
        expect(moveItemTo([1, 2, 3, 4], 0, 3)).toEqual([2, 3, 4, 1]);
    });

    it("gives an equal copy when the item stays where it is", () => {
        const original = [1, 2, 3];

        const moved = moveItemTo(original, 1, 1);

        expect(moved).toEqual([1, 2, 3]);
        expect(moved).not.toBe(original);
    });

    it("gives an unchanged copy when either index is out of range", () => {
        expect(moveItemTo([1, 2, 3], -1, 1)).toEqual([1, 2, 3]);
        expect(moveItemTo([1, 2, 3], 3, 1)).toEqual([1, 2, 3]);
        expect(moveItemTo([1, 2, 3], 1, -1)).toEqual([1, 2, 3]);
        expect(moveItemTo([1, 2, 3], 1, 3)).toEqual([1, 2, 3]);
        expect(moveItemTo([], 0, 0)).toEqual([]);
    });

    it("gives an unchanged copy for an index that is not a whole number", () => {
        expect(moveItemTo([1, 2, 3], NaN, 1)).toEqual([1, 2, 3]);
        expect(moveItemTo([1, 2, 3], 0, 1.5)).toEqual([1, 2, 3]);
    });

    it("never changes the list it was given", () => {
        const original = [1, 2, 3, 4];

        moveItemTo(original, 0, 2);

        expect(original).toEqual([1, 2, 3, 4]);
    });

    it("agrees with moveItem for a move of one place", () => {
        const items = [1, 2, 3, 4];

        for (let index = 0; index < items.length; index += 1) {
            expect(moveItemTo(items, index, index - 1)).toEqual(moveItem(items, index, -1));
            expect(moveItemTo(items, index, index + 1)).toEqual(moveItem(items, index, 1));
        }
    });
});

describe("orderByIds", () => {
    const items = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const getId = (item: { id: number }): number => item.id;

    it("puts the items in the order of the ids", () => {
        expect(orderByIds(items, [3, 1, 2], getId)).toEqual([{ id: 3 }, { id: 1 }, { id: 2 }]);
    });

    it("hands back the very items it was given, not copies", () => {
        const ordered = orderByIds(items, [2, 3, 1], getId);

        expect(ordered?.[0]).toBe(items[1]);
        expect(ordered?.[2]).toBe(items[0]);
    });

    it("is null when an id is missing", () => {
        expect(orderByIds(items, [1, 2], getId)).toBeNull();
    });

    it("is null when there is an extra id", () => {
        expect(orderByIds(items, [1, 2, 3, 4], getId)).toBeNull();
    });

    it("is null when the same number of ids names an item that is not there", () => {
        expect(orderByIds(items, [1, 2, 9], getId)).toBeNull();
    });

    it("is null when an id appears twice", () => {
        expect(orderByIds(items, [1, 1, 2], getId)).toBeNull();
    });

    it("orders an empty list by no ids", () => {
        expect(orderByIds([], [], getId)).toEqual([]);
    });

    it("never changes the list or the ids it was given", () => {
        const ids = [3, 2, 1];

        orderByIds(items, ids, getId);

        expect(items.map(getId)).toEqual([1, 2, 3]);
        expect(ids).toEqual([3, 2, 1]);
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
