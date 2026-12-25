import { describe, it, expect } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";
import {
    KITCHEN_APP_ID,
    KITCHEN_APP_NAME,
    KITCHEN_APP_VERSION,
    KITCHEN_HOSTNAME,
} from "./kitchenApp";

// CRA runs jest from the project root.
function readRepoFile(relativePath: string): string {
    return readFileSync(join(process.cwd(), relativePath), "utf8");
}

function stringValue(xml: string, name: string): string | null {
    const match = xml.match(new RegExp(`<string name="${name}">([^<]*)</string>`));
    return match ? match[1] : null;
}

describe("kitchenApp identity is pinned across the non-TS consumers", () => {
    const capacitorConfig = readRepoFile("capacitor.config.ts");
    const gradle = readRepoFile("android/app/build.gradle");
    const strings = readRepoFile("android/app/src/main/res/values/strings.xml");

    it("capacitor.config.ts carries appId, appName and hostname", () => {
        expect(capacitorConfig).toContain(`appId: '${KITCHEN_APP_ID}'`);
        expect(capacitorConfig).toContain(`appName: '${KITCHEN_APP_NAME}'`);
        expect(capacitorConfig).toContain(`hostname: '${KITCHEN_HOSTNAME}'`);
        expect(capacitorConfig).toContain("androidScheme: 'https'");
    });

    it("capacitor.config.ts has no live url, cleartext or errorPath", () => {
        expect(capacitorConfig).not.toContain("cleartext");
        expect(capacitorConfig).not.toContain("errorPath");
        expect(capacitorConfig).not.toMatch(/\burl\s*:/);
    });

    it("build.gradle carries applicationId and versionName", () => {
        expect(gradle).toContain(`applicationId "${KITCHEN_APP_ID}"`);
        expect(gradle).toContain(`versionName "${KITCHEN_APP_VERSION}"`);
    });

    it("strings.xml carries the four values", () => {
        expect(stringValue(strings, "app_name")).toBe(KITCHEN_APP_NAME);
        expect(stringValue(strings, "title_activity_main")).toBe(KITCHEN_APP_NAME);
        expect(stringValue(strings, "package_name")).toBe(KITCHEN_APP_ID);
        expect(stringValue(strings, "custom_url_scheme")).toBe(KITCHEN_APP_ID);
    });

    it("KITCHEN_APP_VERSION is strict major.minor.patch (backend SemVer.parse)", () => {
        expect(KITCHEN_APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    });
});
