import { describe, it, expect } from "@jest/globals";
import { MEASURE_UNITS } from "../../../../shared/utils/unitFormat";
import {
    COST_SOURCES,
    COST_WARNING_CODES,
    costBasisKey,
    costSourceLabelKey,
    costWarningLabelKey,
    linksToIngredient,
    sizeLabelKey,
    unitLabelKey,
    unitNameKey,
} from "./menuLabels";
import type { CostSource } from "../types";

// A Record, not an array: adding a member to the CostSource union fails `tsc` here until it is listed, and the
// test below then insists COST_SOURCES lists it too.
const EVERY_COST_SOURCE: Record<CostSource, true> = { BATCH: true, PRODUCT: true, MANUAL: true, MISSING: true };

describe("menuLabels: the enum lists", () => {
    it("lists every cost source the statistics know, and nothing else", () => {
        expect([...COST_SOURCES].sort()).toEqual(Object.keys(EVERY_COST_SOURCE).sort());
    });

    it("lists the six warning codes UnitCostResolver raises", () => {
        expect([...COST_WARNING_CODES].sort()).toEqual(
            [
                "BATCH_YIELD_MISSING",
                "COMPONENT_COST_MISSING",
                "COST_CYCLE",
                "PRODUCT_LINKED_WITHOUT_PRICE",
                "SUSPICIOUS_UNIT_COST",
                "UNIT_MISMATCH",
            ]
        );
    });
});

describe("menuLabels: label keys", () => {
    it("names the keys of the sizes, the null size included", () => {
        expect(sizeLabelKey("S")).toBe("sizes.S");
        expect(sizeLabelKey("M")).toBe("sizes.M");
        expect(sizeLabelKey("L")).toBe("sizes.L");
        expect(sizeLabelKey(null)).toBe("sizes.single");
    });

    it.each(MEASURE_UNITS)("names the keys of the unit %s", unit => {
        expect(unitLabelKey(unit)).toBe(`units.${unit}`);
        expect(unitNameKey(unit)).toBe(`unitNames.${unit}`);
        expect(costBasisKey(unit)).toBe(`costBasis.${unit}`);
    });

    it.each([null, "KG", "", "grams"])("has no short label for the unit %j", unit => {
        expect(unitLabelKey(unit)).toBeNull();
    });

    it.each(COST_SOURCES)("labels the cost source %s", source => {
        expect(costSourceLabelKey(source)).toBe(`costSources.${source}`);
    });

    it("has no label for a cost source it does not know, so the raw value shows", () => {
        expect(costSourceLabelKey("SPREADSHEET")).toBeNull();
        expect(costSourceLabelKey("")).toBeNull();
    });

    it.each(COST_WARNING_CODES)("labels the warning code %s", code => {
        expect(costWarningLabelKey(code)).toBe(`costWarnings.${code}`);
    });

    it("has no label for a warning code it does not know, so the backend's message shows", () => {
        expect(costWarningLabelKey("SOMETHING_NEW")).toBeNull();
    });
});

describe("menuLabels: linksToIngredient", () => {
    it.each(["COMPONENT_COST_MISSING", "PRODUCT_LINKED_WITHOUT_PRICE", "UNIT_MISMATCH"])(
        "offers the ingredient's sheet for %s",
        code => {
            expect(linksToIngredient(code)).toBe(true);
        }
    );

    it.each(["BATCH_YIELD_MISSING", "COST_CYCLE", "SUSPICIOUS_UNIT_COST", "SOMETHING_NEW"])(
        "offers no link for %s",
        code => {
            expect(linksToIngredient(code)).toBe(false);
        }
    );
});
