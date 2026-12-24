import { isCrewShell } from "./crewShell";

declare global {
    interface Window {
        /** Called by MainActivity in android-crew when the phone's Back button is pressed. */
        icCrewBack?: () => boolean;
    }
}

const BACK_ARROW: string = 'button[aria-label="back"]';
// MUI marks closed-but-mounted popups, and everything under the top one, as aria-hidden.
const OPEN_POPUP: string = '.MuiModal-root:not([aria-hidden="true"])';

function lastMatch(root: ParentNode, selector: string): HTMLElement | undefined {
    return Array.from(root.querySelectorAll<HTMLElement>(selector)).pop();
}

/**
 * Management pages open inside one route, so browser history cannot take the user back. This does
 * what the on-screen controls would, keeping each page's own unsaved-changes checks.
 * Returns false when there is nothing to go back from, and the app may close.
 */
export function handleCrewBack(): boolean {
    const popup = lastMatch(document, OPEN_POPUP);
    const arrow = lastMatch(popup ?? document, BACK_ARROW);
    if (arrow) {
        arrow.click();
        return true;
    }
    if (popup) {
        popup.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        return true;
    }
    return false;
}

export function installCrewBackButton(): void {
    if (isCrewShell()) {
        window.icCrewBack = handleCrewBack;
    }
}
