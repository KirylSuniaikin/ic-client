import { Capacitor } from "@capacitor/core";
import { CREW_HOSTNAME } from "./crewApp";

/** true ONLY inside the bundled IC Crew app. Same rules as isKitchenShell: evaluated on every call. */
export function isCrewShell(): boolean {
    if (typeof window === "undefined") {
        return false;
    }
    return Capacitor.isNativePlatform() && window.location.hostname === CREW_HOSTNAME;
}
