import {describe, expect, it} from "@jest/globals";
import {visibleOrderNotes} from "./orderNotes";

describe("visibleOrderNotes", () => {
    it.each([
        "Need cutlery",
        "Need cutlery; Please contact me when the item is out of stock",
        "Need cutlery; Please cancel the order if the item is out of stock",
        "Please check the number of cutlery selected by the customer.",
        "Need cutlery; Please check the number of cutlery selected by the customer.",
        "Please check the number of cutlery selected by the customer.; Please cancel the order if the item is out of stock",
        "  need cutlery ;  ",
    ])("hides Keeta's automatic note %p", notes => {
        expect(visibleOrderNotes(notes)).toBe("");
    });

    it("keeps what the customer wrote and drops the automatic parts", () => {
        expect(visibleOrderNotes("Please check the number of cutlery selected by the customer.; No onions please"))
            .toBe("No onions please");
        expect(visibleOrderNotes("Need cutlery; Ring the bell; Extra napkins")).toBe("Ring the bell; Extra napkins");
    });

    it("leaves ordinary notes untouched", () => {
        expect(visibleOrderNotes("Extra spicy")).toBe("Extra spicy");
        expect(visibleOrderNotes("I need cutlery for 5 people")).toBe("I need cutlery for 5 people");
    });

    it("handles empty notes", () => {
        expect(visibleOrderNotes("")).toBe("");
        expect(visibleOrderNotes(null)).toBe("");
        expect(visibleOrderNotes(undefined)).toBe("");
    });
});
