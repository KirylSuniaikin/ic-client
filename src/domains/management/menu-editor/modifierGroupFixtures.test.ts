import { describe, it, expect } from "@jest/globals";
import {
    CONVERTED_GROUPS,
    makeDryRun,
    makeItemsUnorderableWarning,
    makeModifierGroup,
    onePrice,
    perSizePrices,
} from "./modifierGroupFixtures.testutil";
import { makeStaffOptionGroups, makeStaffOptionResult } from "../config/modifierAvailabilityFixtures.testutil";

describe("modifier group fixtures", () => {
    it("lists the five converted groups with priorities 10 to 50", () => {
        expect(CONVERTED_GROUPS.map((g) => g.priority)).toEqual([10, 20, 30, 40, 50]);
        expect(CONVERTED_GROUPS.map((g) => g.name)).toEqual(["Dough", "Garlic crust", "Extras", "Drizzles", "Remove ingredients"]);
    });

    it.each([
        { name: "Dough", locked: { options: true, rule: true, pricing: true, archive: true } },
        { name: "Garlic crust", locked: { options: true, rule: true, pricing: true, archive: true } },
        { name: "Extras", locked: { options: false, rule: false, pricing: true, archive: true } },
        { name: "Drizzles", locked: { options: false, rule: false, pricing: true, archive: true } },
        { name: "Remove ingredients", locked: { options: true, rule: false, pricing: true, archive: true } },
    ])("pins the lock flags of $name to the contract's Locks table", ({ name, locked }) => {
        const group = CONVERTED_GROUPS.find((g) => g.name === name);

        expect(group?.locked).toEqual(locked);
    });

    it("marks the system, legacy and remove groups the way the contract does", () => {
        const [dough, garlic, extras, drizzles, remove] = CONVERTED_GROUPS;

        expect([dough.kind, dough.systemKey]).toEqual(["SYSTEM", "DOUGH"]);
        expect([garlic.kind, garlic.systemKey]).toEqual(["SYSTEM", "GARLIC_CRUST"]);
        expect([extras.legacy, drizzles.legacy]).toEqual(["EXTRAS", "DRIZZLES"]);
        expect(remove.kind).toBe("REMOVE");
    });

    it("gives a manager CHOICE group the unlocked flags except pricing", () => {
        expect(makeModifierGroup().locked).toEqual({ options: false, rule: false, pricing: true, archive: false });
    });

    it("builds the unorderable warning sentence from the contract", () => {
        expect(makeItemsUnorderableWarning(["A", "B"]).message).toBe("These items can no longer be ordered: A, B");
        expect(makeDryRun([makeItemsUnorderableWarning(["A"])]).warnings).toHaveLength(1);
        expect(makeDryRun().warnings).toEqual([]);
    });

    it("builds one-price and per-size price lists", () => {
        expect(onePrice(1.5)).toHaveLength(1);
        expect(onePrice(1.5)[0].size).toBeNull();
        expect(perSizePrices({ S: 1, M: 2, L: 3 }).map((p) => p.size)).toEqual(["S", "M", "L"]);
    });

    it("builds staff option fixtures with an empty requiredGroups preview shape", () => {
        expect(makeStaffOptionGroups().length).toBeGreaterThan(0);
        expect(makeStaffOptionResult().groups).toBeDefined();
    });
});
