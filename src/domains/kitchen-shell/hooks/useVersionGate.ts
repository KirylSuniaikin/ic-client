import { useCallback, useEffect, useRef, useState } from "react";
import { fetchAppVersionStatus, VersionStatus } from "../../../shared/api/appVersion";
import { logger } from "../../../shared/utils/logger";
import { pickStoreUrl } from "../storeLink";

export const VERSION_CHECK_THROTTLE_MS: number = 60_000;

export interface UseVersionGateResult {
    status: VersionStatus | null;
    latestVersion: string | null;
    minSupportedVersion: string | null;
    whatsNew: string[];
    /** The store page for this device (Google Play on Android, the App Store on iPhone), or null. */
    storeUrl: string | null;
}

const EMPTY: UseVersionGateResult = {
    status: null,
    latestVersion: null,
    minSupportedVersion: null,
    whatsNew: [],
    storeUrl: null,
};

export function useVersionGate(enabled: boolean): UseVersionGateResult {
    const [result, setResult] = useState<UseVersionGateResult>(EMPTY);
    const lastCheckRef = useRef<number | null>(null);

    const check = useCallback(async (signal: AbortSignal): Promise<void> => {
        const now = Date.now();
        if (lastCheckRef.current !== null && now - lastCheckRef.current < VERSION_CHECK_THROTTLE_MS) {
            return;
        }
        lastCheckRef.current = now;
        try {
            const response = await fetchAppVersionStatus(signal);
            if (signal.aborted) return;
            setResult({
                status: response.status,
                latestVersion: response.latestVersion,
                minSupportedVersion: response.minSupportedVersion,
                whatsNew: response.whatsNew,
                storeUrl: pickStoreUrl(response),
            });
        } catch (error) {
            if (signal.aborted) {
                // Aborted by cleanup, not a failed check: let the next run check immediately.
                lastCheckRef.current = null;
                return;
            }
            // Fail open: a dead network must never lock a kitchen tablet out. Keep the previous status.
            logger.warn("App version check failed, not blocking:", error);
        }
    }, []);

    useEffect(() => {
        if (!enabled) return undefined;
        const controller = new AbortController();
        void check(controller.signal);
        const onVisibility = (): void => {
            if (document.visibilityState === "visible") {
                void check(controller.signal);
            }
        };
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
            document.removeEventListener("visibilitychange", onVisibility);
            controller.abort();
        };
    }, [enabled, check]);

    return result;
}
