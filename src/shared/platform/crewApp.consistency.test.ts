import { describe, it, expect } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";
import { CREW_APP_ID, CREW_APP_NAME, CREW_APP_VERSION, CREW_HOSTNAME } from "./crewApp";
import { CREW_NOTIFICATION_CHANNEL_ID } from "./crewPush";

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

    it("can show notifications on the channel the backend sends to", () => {
        expect(manifest).toContain("android.permission.POST_NOTIFICATIONS");
        expect(manifest).toContain(`android:value="${CREW_NOTIFICATION_CHANNEL_ID}"`);
    });

    it("ships the push plugin to Crew only, and keeps the iPhone project apart from Kitchen", () => {
        const [kitchenConfig, crewConfig] = capacitorConfig.split("const crew: CapacitorConfig");
        expect(crewConfig).toContain("'@capacitor/push-notifications'");
        expect(crewConfig).toContain("path: 'ios-crew'");
        // Without it the top bar is drawn under the iPhone status bar.
        expect(crewConfig).toContain("contentInset: 'always'");
        expect(kitchenConfig).toContain("includePlugins:");
        expect(kitchenConfig).not.toContain("push-notifications");
    });

    describe("the iPhone project", () => {
        const pbxproj = readRepoFile("ios-crew/App/App.xcodeproj/project.pbxproj");
        const infoPlist = readRepoFile("ios-crew/App/App/Info.plist");
        const entitlements = readRepoFile("ios-crew/App/App/App.entitlements");

        it("carries the bundle id and version in both build configurations", () => {
            expect(pbxproj.match(new RegExp(`PRODUCT_BUNDLE_IDENTIFIER = ${CREW_APP_ID};`, "g"))).toHaveLength(2);
            expect(pbxproj.match(new RegExp(`MARKETING_VERSION = ${CREW_APP_VERSION};`, "g"))).toHaveLength(2);
            expect(pbxproj).not.toMatch(/kitchen/i);
        });

        it("is named IC Crew", () => {
            expect(infoPlist).toMatch(new RegExp(`<key>CFBundleDisplayName</key>\\s*<string>${CREW_APP_NAME}</string>`));
        });

        it("can receive push notifications, also in the background", () => {
            expect(entitlements).toContain("<key>aps-environment</key>");
            expect(pbxproj.match(/CODE_SIGN_ENTITLEMENTS = App\/App.entitlements;/g)).toHaveLength(2);
            expect(infoPlist).toMatch(/<key>UIBackgroundModes<\/key>\s*<array>\s*<string>remote-notification<\/string>/);
        });
    });
});
