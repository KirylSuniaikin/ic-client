import { useSyncExternalStore } from "react";
import {
    getThisTabletPrints,
    setThisTabletPrints,
    subscribeThisTabletPrints,
} from "../../../../services/printing/thisTabletPrints";

export function useThisTabletPrints(): readonly [boolean, (enabled: boolean) => void] {
    const enabled = useSyncExternalStore(subscribeThisTabletPrints, getThisTabletPrints);
    return [enabled, setThisTabletPrints] as const;
}
