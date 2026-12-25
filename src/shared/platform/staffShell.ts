import { CREW_APP_VERSION } from "./crewApp";
import { isCrewShell } from "./crewShell";
import { KITCHEN_APP_VERSION } from "./kitchenApp";
import { isKitchenShell } from "./kitchenShell";

export type StaffShell = "kitchen" | "crew";

/** Which bundled staff app this is; null on the website and in the legacy live-URL APK. */
export function getStaffShell(): StaffShell | null {
    if (isKitchenShell()) return "kitchen";
    if (isCrewShell()) return "crew";
    return null;
}

export const STAFF_SHELL_VERSION: Record<StaffShell, string> = {
    kitchen: KITCHEN_APP_VERSION,
    crew: CREW_APP_VERSION,
};
