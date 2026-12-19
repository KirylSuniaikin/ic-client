// Healthy cadence is a local radio-state probe, so it costs nothing.
export const MONITOR_HEALTHY_INTERVAL_MS: number = 60_000;
// The last value repeats. Capped at 5 min so a tablet whose printer is held for a whole shift
// makes ~12 attempts an hour, while an order arriving still connects on demand.
export const RECONNECT_BACKOFF_MS: readonly number[] = [15_000, 30_000, 60_000, 120_000, 300_000];
// Jitter keeps two waiting tablets from retrying in lockstep.
export const BACKOFF_JITTER_RATIO: number = 0.1;
// Android RFCOMM connects to an absent/busy device usually fail in ~10-12 s; this still bounds a stuck bridge call.
export const CONNECT_TIMEOUT_MS: number = 20_000;

export function nextMonitorDelayMs(
    consecutiveFailures: number,
    healthyMs: number = MONITOR_HEALTHY_INTERVAL_MS,
    random: () => number = Math.random,
): number {
    if (consecutiveFailures <= 0) return healthyMs;
    const index = Math.min(consecutiveFailures, RECONNECT_BACKOFF_MS.length) - 1;
    return RECONNECT_BACKOFF_MS[index] * (1 + (random() * 2 - 1) * BACKOFF_JITTER_RATIO);
}
