import { useSyncExternalStore } from "react";

// A module store, not a context: the intake panel and the notices column are siblings whose only shared
// provider is the order feed, and a new provider would mean editing AdminHomePage.
let intakeBottomPx = 0;
const listeners = new Set<() => void>();

/** Records where the new-order panel ends (its bounding rect's bottom), or 0 when it is not showing. */
export function publishIntakeBottom(px: number): void {
    if (px === intakeBottomPx) return;
    intakeBottomPx = px;
    listeners.forEach(listener => listener());
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function getSnapshot(): number {
    return intakeBottomPx;
}

/** The bottom edge of the new-order panel in px; 0 when no panel is showing. */
export function useIntakeBottom(): number {
    return useSyncExternalStore(subscribe, getSnapshot);
}
