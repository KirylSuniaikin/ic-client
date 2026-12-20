import { describe, it, expect } from "@jest/globals";
import { CHANNEL_CHIP_COLORS, keetaSyncState } from "./channels";
import { makeAggregatorShop, makeAggregators } from "../menuEditorFixtures.testutil";

describe("keetaSyncState", () => {
    it("is loading until the stores are read, and an error when the read failed", () => {
        expect(keetaSyncState(null, "idle")).toBe("loading");
        expect(keetaSyncState(null, "loading")).toBe("loading");
        expect(keetaSyncState(null, "error")).toBe("error");
    });

    it("keeps the stores read before when a refresh fails", () => {
        expect(keetaSyncState(makeAggregators(), "error")).toBe("upToDate");
    });

    it("is off when Keeta is switched off, whatever the stores say", () => {
        expect(keetaSyncState(makeAggregators({ keetaEnabled: false, shops: [makeAggregatorShop({ upToDate: false })] }), "ready")).toBe("off");
    });

    it("says no store is linked when there is none", () => {
        expect(keetaSyncState(makeAggregators({ shops: [] }), "ready")).toBe("noStore");
    });

    it("has changes to send when any store has", () => {
        const shops = [makeAggregatorShop({ upToDate: true }), makeAggregatorShop({ shopId: 202, upToDate: false })];
        expect(keetaSyncState(makeAggregators({ shops }), "ready")).toBe("changes");
    });

    it("counts a store never synced as not sent yet", () => {
        const shops = [makeAggregatorShop({ upToDate: true }), makeAggregatorShop({ shopId: 202, lastSync: null, upToDate: null })];
        expect(keetaSyncState(makeAggregators({ shops }), "ready")).toBe("neverSynced");
    });

    it("is up to date only when every store says so", () => {
        expect(keetaSyncState(makeAggregators({ shops: [makeAggregatorShop(), makeAggregatorShop({ shopId: 202 })] }), "ready")).toBe("upToDate");
    });

    it("is not known when a synced store cannot be judged", () => {
        expect(keetaSyncState(makeAggregators({ shops: [makeAggregatorShop({ upToDate: null })] }), "ready")).toBe("unknown");
    });

    it("colours the states that need the owner's attention as warnings and the good one as success", () => {
        expect(CHANNEL_CHIP_COLORS.upToDate).toBe("success");
        expect(CHANNEL_CHIP_COLORS.changes).toBe("warning");
        expect(CHANNEL_CHIP_COLORS.neverSynced).toBe("warning");
        expect(CHANNEL_CHIP_COLORS.error).toBe("error");
    });
});
