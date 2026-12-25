import { useEffect, useState } from "react";
import { fetchModifierGroupsFeature } from "../../../../shared/api/staffModifiers";
import { logger } from "../../../../shared/utils/logger";

export interface ModifierGroupsFeature {
    /** True while the answer is awaited; `enabled` is false then. */
    loading: boolean;
    enabled: boolean;
}

// One answer per page load: the backend switches the flag only by restarting, and a reload picks that up.
// A failure is never stored, so the next screen that needs the flag asks again.
let known: boolean | null = null;
let pending: Promise<boolean> | null = null;

function readFeature(): Promise<boolean> {
    pending ??= fetchModifierGroupsFeature()
        .then(response => {
            known = response.enabled === true;
            return known;
        })
        .finally(() => {
            pending = null;
        });
    return pending;
}

/** For tests only: forgets the stored answer. */
export function resetModifierGroupsFeature(): void {
    known = null;
    pending = null;
}

/**
 * Whether modifier groups are switched on. A failed or missing endpoint counts as off.
 * With `active` false nothing is requested.
 */
export function useModifierGroupsFeature(active: boolean = true): ModifierGroupsFeature {
    const [answer, setAnswer] = useState<boolean | null>(known);

    useEffect(() => {
        if (!active) return;
        if (known !== null) {
            setAnswer(known);
            return;
        }
        let cancelled = false;
        readFeature().then(
            enabled => {
                if (!cancelled) setAnswer(enabled);
            },
            (error: unknown) => {
                logger.warn("Could not read the modifier groups flag, treating it as off:", error);
                if (!cancelled) setAnswer(false);
            }
        );
        return () => {
            cancelled = true;
            // A failed answer must not outlive this use: the next one starts as loading and asks again.
            // A stored one stays, so a closing drawer keeps its rows.
            setAnswer(known);
        };
    }, [active]);

    // Only this reader's own answer: another reader's later success must not swap the panels of a mounted screen.
    return { loading: active && answer === null, enabled: answer === true };
}
