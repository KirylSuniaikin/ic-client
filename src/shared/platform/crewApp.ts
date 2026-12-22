/**
 * Single source of truth for the IC Crew app's identity (staff phones, personal accounts). The
 * native project cannot import this, so these files carry copies pinned by crewApp.consistency.test.ts:
 *  - capacitor.config.ts                               crew config
 *  - android-crew/app/build.gradle                     applicationId, versionName
 *  - android-crew/app/src/main/res/values/strings.xml  names and ids
 *  - ios-crew/App/App.xcodeproj/project.pbxproj        bundle id, MARKETING_VERSION
 *  - ios-crew/App/App/Info.plist                       display name
 */
export const CREW_APP_ID: string = "com.ic.crew";
export const CREW_APP_NAME: string = "IC Crew";
/** Capacitor WebView hostname => origin https://crew.ic-pizza.com (allowed by the backend's CORS). */
export const CREW_HOSTNAME: string = "crew.ic-pizza.com";
/** Must equal android versionName and iOS MARKETING_VERSION. Strict major.minor.patch (backend SemVer.parse). */
export const CREW_APP_VERSION: string = "1.1.0";
export const CREW_START_PATH: string = "/admin";
