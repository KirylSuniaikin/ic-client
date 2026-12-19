import { describe, it, expect } from "@jest/globals";
import i18n from "../../../../shared/i18n";
import { makeProductStatus, makeShopPush, makeStatusChange } from "../keetaCatalogFixtures.testutil";
import { describeStatusChange } from "./keetaStatusText";
import type { StatusTranslate } from "./keetaStatusText";
import type { KeetaStatusChangeTO } from "../types";

const t: StatusTranslate = (key, values) => i18n.t(key, { ns: "keetaAdmin", lng: "en", ...values });

function words(change: KeetaStatusChangeTO): { text: string; severity: string } | null {
    return describeStatusChange(change, t);
}

describe("describeStatusChange", () => {
    it("words PUSHED off as Sold out on Keeta, a success", () => {
        expect(words(makeStatusChange({ outcome: "PUSHED", enabled: false }))).toEqual({ text: "Sold out on Keeta", severity: "success" });
    });

    it("words PUSHED on as On sale on Keeta, a success", () => {
        const change = makeStatusChange({ enabled: true, product: makeProductStatus({ enabled: true }) });

        expect(words(change)).toEqual({ text: "On sale on Keeta", severity: "success" });
    });

    it("words PUSHED on for an item unavailable at a branch as staying sold out, naming the branches", () => {
        const product = makeProductStatus({
            keetaStatus: "SOLD_OUT",
            soldOutReason: "NOT_AVAILABLE_AT_BRANCH",
            unavailableAt: [{ branchId: "branch-b", branchName: "Seef" }, { branchId: "branch-c", branchName: null }],
        });

        expect(words(makeStatusChange({ enabled: true, product }))).toEqual({
            text: "Saved. It stays sold out on Keeta because it is not available at Seef, branch-c.",
            severity: "warning",
        });
    });

    it("words PUSHED on for a product with an empty required group as staying sold out", () => {
        const product = makeProductStatus({ keetaStatus: "SOLD_OUT", soldOutReason: "REQUIRED_GROUP" });

        expect(words(makeStatusChange({ enabled: true, product }))).toEqual({
            text: "Saved. It stays sold out on Keeta because a required choice group has nothing on sale.",
            severity: "warning",
        });
    });

    it("words a required-group effect as the last option on sale, naming the products", () => {
        const requiredGroup = {
            groupId: 41,
            groupCode: "grp-41",
            groupName: "Sauce",
            products: [{ id: 12, code: "spu-12", displayName: "Margherita" }, { id: 31, code: "spu-31", displayName: null }],
        };

        expect(words(makeStatusChange({ requiredGroup }))?.text).toBe(
            "This is the last option on sale in a required group, so these products go sold out on Keeta: Margherita, spu-31."
        );
    });

    it("words PARTIAL as the pushed sentence plus each failed shop and why", () => {
        const change = makeStatusChange({
            outcome: "PARTIAL",
            shops: [
                makeShopPush({ shopId: 7, shopName: "Seef shop", outcome: "PUSHED" }),
                makeShopPush({ shopId: 8, shopName: "Riffa shop", outcome: "REFUSED", keetaMessage: "Under review" }),
                makeShopPush({ shopId: 9, shopName: "Muharraq shop", outcome: "UNREACHABLE" }),
                makeShopPush({ shopId: 10, shopName: "Isa Town shop", outcome: "BUSY" }),
                makeShopPush({ shopId: 11, shopName: "Saar shop", outcome: "NOT_CONNECTED" }),
                makeShopPush({ shopId: 12, shopName: "Skipped shop", outcome: "SKIPPED" }),
            ],
        });

        expect(words(change)).toEqual({
            text:
                "Sold out on Keeta Not changed on Riffa shop: Keeta refused it: Under review. " +
                "Not changed on Muharraq shop: Keeta could not be reached. " +
                "Not changed on Isa Town shop: another menu update was running. " +
                "Not changed on Saar shop: Keeta is not connected.",
            severity: "warning",
        });
    });

    it("names a shop without a name by its id", () => {
        const change = makeStatusChange({
            outcome: "PARTIAL",
            shops: [makeShopPush({ shopId: 9, shopName: null, outcome: "REFUSED", keetaMessage: null })],
        });

        expect(words(change)?.text).toBe("Sold out on Keeta Not changed on shop 9: Keeta refused it.");
    });

    it("words SAVED_NOT_PUSHED as reaching Keeta at the next Send, a warning", () => {
        expect(words(makeStatusChange({ outcome: "SAVED_NOT_PUSHED", shops: [] }))).toEqual({
            text: "Saved. It reaches Keeta at the next Send to Keeta.",
            severity: "warning",
        });
    });

    it("words BUSY and NOT_CONNECTED as errors", () => {
        expect(words(makeStatusChange({ outcome: "BUSY" }))).toEqual({
            text: "Keeta is busy with another menu update, so nothing was changed. Try again in a minute.",
            severity: "error",
        });
        expect(words(makeStatusChange({ outcome: "NOT_CONNECTED" }))).toEqual({
            text: "Keeta is not connected, so nothing was changed. Reconnect it under Channels → Keeta → Technical.",
            severity: "error",
        });
    });

    it("quotes Keeta's message for a refused FAILED and words an unreachable one", () => {
        const refused = makeStatusChange({
            outcome: "FAILED",
            shops: [makeShopPush({ outcome: "REFUSED", keetaMessage: "Status cannot be changed during review" })],
        });
        const bare = makeStatusChange({ outcome: "FAILED", shops: [makeShopPush({ outcome: "REFUSED", keetaMessage: null })] });
        const unreachable = makeStatusChange({ outcome: "FAILED", shops: [makeShopPush({ outcome: "UNREACHABLE" })] });
        const none = makeStatusChange({ outcome: "FAILED", shops: [] });

        expect(words(refused)).toEqual({
            text: "Keeta refused the change, so nothing was changed: Status cannot be changed during review",
            severity: "error",
        });
        expect(words(bare)?.text).toBe("Keeta refused the change, so nothing was changed.");
        expect(words(unreachable)?.text).toBe("Keeta could not be reached, so nothing was changed. Try again.");
        expect(words(none)?.text).toBe("Keeta could not be reached, so nothing was changed. Try again.");
    });

    it("returns null for an outcome the web does not know", () => {
        // The wire can carry a value the union does not list yet; assign() sets it without a cast.
        const unknown: KeetaStatusChangeTO = Object.assign(makeStatusChange(), { outcome: "SOMETHING_NEW" });

        expect(words(unknown)).toBeNull();
    });

    it("never shows an outcome code in any sentence", () => {
        const outcomes = ["PUSHED", "PARTIAL", "SAVED_NOT_PUSHED", "BUSY", "NOT_CONNECTED", "FAILED"] as const;
        const shops = ["REFUSED", "UNREACHABLE", "BUSY", "NOT_CONNECTED"] as const;

        for (const outcome of outcomes) {
            for (const shop of shops) {
                const text = words(makeStatusChange({ outcome, shops: [makeShopPush({ outcome: shop })] }))?.text ?? "";
                expect(text).not.toMatch(/[A-Z]{2,}_[A-Z_]+|\b(PUSHED|PARTIAL|REFUSED|UNREACHABLE)\b/);
            }
        }
    });
});
