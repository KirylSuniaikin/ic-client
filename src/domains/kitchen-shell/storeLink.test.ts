import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { getStoreKind, isHttpsUrl, pickStoreUrl } from "./storeLink";

let mockPlatform = "android";
jest.mock("@capacitor/core", () => ({
    Capacitor: { getPlatform: () => mockPlatform },
}));

const both = { storeUrl: "https://play.google.com/x", iosStoreUrl: "https://apps.apple.com/app/id1" };

beforeEach(() => {
    mockPlatform = "android";
});

describe("pickStoreUrl", () => {
    it("uses Google Play on Android", () => {
        expect(getStoreKind()).toBe("google-play");
        expect(pickStoreUrl(both)).toBe("https://play.google.com/x");
    });

    it("uses the App Store on iPhone", () => {
        mockPlatform = "ios";
        expect(getStoreKind()).toBe("app-store");
        expect(pickStoreUrl(both)).toBe("https://apps.apple.com/app/id1");
    });

    it("never sends an iPhone to Google Play when the App Store link is missing", () => {
        mockPlatform = "ios";
        expect(pickStoreUrl({ storeUrl: "https://play.google.com/x", iosStoreUrl: null })).toBeNull();
    });

    it.each(["", "http://apps.apple.com/app/id1", "not a url"])("treats an iPhone link of %p as no link", (iosStoreUrl) => {
        mockPlatform = "ios";
        expect(pickStoreUrl({ storeUrl: "https://play.google.com/x", iosStoreUrl })).toBeNull();
    });

    it("treats a blank Play link as no link on Android", () => {
        expect(pickStoreUrl({ storeUrl: "", iosStoreUrl: "https://apps.apple.com/app/id1" })).toBeNull();
    });

    it("never sends Android to the App Store when the Play link is missing", () => {
        expect(pickStoreUrl({ storeUrl: null, iosStoreUrl: "https://apps.apple.com/app/id1" })).toBeNull();
    });
});

describe("isHttpsUrl", () => {
    it.each([null, "", "not a url", "http://play.google.com/x", "javascript:alert(1)"])("rejects %p", (value) => {
        expect(isHttpsUrl(value)).toBe(false);
    });

    it("accepts an https url", () => {
        expect(isHttpsUrl("https://apps.apple.com/app/id1")).toBe(true);
    });
});
