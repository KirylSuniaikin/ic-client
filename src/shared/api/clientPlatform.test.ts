import { describe, it, expect } from "@jest/globals";
import {
    applyClientPlatform,
    CLIENT_PLATFORM_HEADER,
    CLIENT_PLATFORM_KITCHEN_VERSION_GATE,
    CLIENT_PLATFORM_WEB,
} from "./clientPlatform";

describe("clientPlatform", () => {
    it("defaults to web, unchanged", () => {
        const headers = new Headers();
        applyClientPlatform(headers);
        expect(headers.get(CLIENT_PLATFORM_HEADER)).toBe("web");
        expect(CLIENT_PLATFORM_WEB).toBe("web");
    });

    it("applies an explicit value", () => {
        const headers = new Headers();
        applyClientPlatform(headers, CLIENT_PLATFORM_KITCHEN_VERSION_GATE);
        expect(headers.get(CLIENT_PLATFORM_HEADER)).toBe("kitchen");
    });

    it("exports the kitchen version-gate constant", () => {
        expect(CLIENT_PLATFORM_KITCHEN_VERSION_GATE).toBe("kitchen");
    });
});
