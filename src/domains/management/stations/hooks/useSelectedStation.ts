import { useCallback, useState } from "react";
import type { StationKey } from "../types";

export const STATION_STORAGE_KEY = "kitchenStation";
export const STATION_KEYS: readonly StationKey[] = ["DOUGH", "MAKELINE", "PACKING", "HANDOFF"];
const DEFAULT_STATION: StationKey = "DOUGH";

function isStationKey(value: string | null): value is StationKey {
    return value !== null && STATION_KEYS.some(k => k === value);
}

function readStored(): StationKey {
    try {
        const stored = localStorage.getItem(STATION_STORAGE_KEY);
        return isStationKey(stored) ? stored : DEFAULT_STATION;
    } catch {
        // Storage can be unavailable (private mode); the default is a safe station to land on.
        return DEFAULT_STATION;
    }
}

export type UseSelectedStationResult = readonly [StationKey, (next: StationKey) => void];

/** The station this tablet shows, remembered across reloads. */
export function useSelectedStation(): UseSelectedStationResult {
    const [station, setStation] = useState<StationKey>(readStored);

    const select = useCallback((next: StationKey): void => {
        setStation(next);
        try {
            localStorage.setItem(STATION_STORAGE_KEY, next);
        } catch {
            // Not persisted; the choice still holds for this session.
        }
    }, []);

    return [station, select] as const;
}
