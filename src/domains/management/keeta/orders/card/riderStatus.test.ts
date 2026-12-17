import { describe, it, expect } from "@jest/globals";
import { riderChipFor } from "./riderStatus";

describe("riderChipFor", () => {
    describe("the statuses worth a chip", () => {
        it.each([
            [20, "Rider assigned", "neutral"],
            [25, "Rider arrived", "neutral"],
            [30, "Rider collected", "neutral"],
            [50, "Delivered", "success"],
            [99, "Delivery cancelled", "danger"],
        ] as const)("words status %i as %s, in a %s tone", (status, label, tone) => {
            expect(riderChipFor(status, null)).toEqual({ label, tone });
        });
    });

    describe("the statuses that say nothing yet", () => {
        it.each([null, 0, 10, 35, 100])("gives no chip for status %s", status => {
            expect(riderChipFor(status, "Ali")).toBeNull();
        });
    });

    describe("the rider's name", () => {
        it("follows the label after a dot", () => {
            expect(riderChipFor(20, "Ali")?.label).toBe("Rider assigned · Ali");
        });

        it("is trimmed", () => {
            expect(riderChipFor(30, "  Ali Hassan ")?.label).toBe("Rider collected · Ali Hassan");
        });

        it.each([[null], [""], ["   "]])("is left out when it is %j", name => {
            expect(riderChipFor(25, name)?.label).toBe("Rider arrived");
        });

        it("keeps the tone of the status", () => {
            expect(riderChipFor(99, "Ali")).toEqual({ label: "Delivery cancelled · Ali", tone: "danger" });
        });
    });
});
