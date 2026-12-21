import { describe, it, expect } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";
import { CREW_APP_ID, CREW_APP_NAME, CREW_APP_VERSION, CREW_HOSTNAME } from "./crewApp";

function readRepoFile(relativePath: string): string {
    return readFileSync(join(process.cwd(), relativePath), "utf8");
}

describe("crewApp identity is pinned across the non-TS consumers", () => {
    const capacitorConfig = readRepoFile("capacitor.config.ts");
    const gradle = readRepoFile("android-crew/app/build.gradle");
    const strings = readRepoFile("android-crew/app/src/main/res/values/strings.xml");
    const manifest = readRepoFile("android-crew/app/src/main/AndroidManifest.xml");

    it("capacitor.config.ts carries appId, appName, hostname and project path", () => {
        expect(capacitorConfig).toContain(`appId: '${CREW_APP_ID}'`);
        expect(capacitorConfig).toContain(`appName: '${CREW_APP_NAME}'`);
        expect(capacitorConfig).toContain(`hostname: '${CREW_HOSTNAME}'`);
        expect(capacitorConfig).toContain("path: 'android-crew'");
    });

    it("build.gradle carries applicationId and versionName", () => {
        expect(gradle).toContain(`applicationId "${CREW_APP_ID}"`);
        expect(gradle).toContain(`versionName "${CREW_APP_VERSION}"`);
    });

    it("strings.xml names the app and nothing of Kitchen is left", () => {
        expect(strings).toContain(`<string name="app_name">${CREW_APP_NAME}</string>`);
        expect(strings).toContain(`<string name="package_name">${CREW_APP_ID}</string>`);
        expect(strings + gradle).not.toMatch(/kitchen/i);
    });

    it("asks for no Bluetooth or location permission", () => {
        expect(manifest).not.toMatch(/BLUETOOTH|LOCATION/);
    });
});
