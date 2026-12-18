import { describe, it, expect } from "@jest/globals";
import { newFirst } from "./newFirst";

type Row = { name: string; is_new?: boolean | null };

describe("newFirst", () => {
    it("should move NEW rows to the front and keep catalog order inside each group", () => {
        const rows: Row[] = [
            { name: "Mushroom" },
            { name: "Crispy Crust", is_new: true },
            { name: "Olives", is_new: false },
            { name: "Jalapeno", is_new: true },
            { name: "Corn", is_new: null },
        ];

        expect(newFirst(rows).map(r => r.name)).toEqual(["Crispy Crust", "Jalapeno", "Mushroom", "Olives", "Corn"]);
    });

    it("should return the same order when nothing is NEW", () => {
        const rows: Row[] = [{ name: "A" }, { name: "B" }];

        expect(newFirst(rows).map(r => r.name)).toEqual(["A", "B"]);
    });

    it("should not mutate its input", () => {
        const rows: Row[] = [{ name: "A" }, { name: "B", is_new: true }];

        newFirst(rows);

        expect(rows.map(r => r.name)).toEqual(["A", "B"]);
    });
});
