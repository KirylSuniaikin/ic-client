import {useCallback, useEffect, useState} from "react";
import {fetchDashboardStats, fetchDeliveryAvailabilityStats} from "../../../../shared/api/management";
import {logger} from "../../../../shared/utils/logger";
import type {DashboardQuery, DashboardResponse, DeliveryAvailabilityStats} from "../types";

/**
 * The delivery-availability readings behind the "No courier %" figures. Each is null when its call
 * failed, so the figure renders as an em dash instead of a zero.
 */
export type DashboardAvailability = {
    current: DeliveryAvailabilityStats | null;
    previous: DeliveryAvailabilityStats | null;
    /** Keyed by branch id; only fetched when two or more branches are selected. */
    byBranch: Record<string, DeliveryAvailabilityStats | null>;
};

export type UseDashboard = {
    data: DashboardResponse | null;
    availability: DashboardAvailability;
    loading: boolean;
    /** The dashboard call failed: the tab has nothing to show. */
    error: string | null;
    /** One or more availability calls failed: only the no-courier figures are missing. */
    availabilityError: string | null;
    reload: () => void;
};

const EMPTY_AVAILABILITY: DashboardAvailability = {current: null, previous: null, byBranch: {}};

function messageOf(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}

function settledValue<T>(result: PromiseSettledResult<T> | undefined): T | null {
    return result?.status === "fulfilled" ? result.value : null;
}

/**
 * Loads the Performance dashboard: the dashboard itself plus delivery availability for the period,
 * the compare period and — when there is a branch table to fill — each branch on its own.
 *
 * Refetches whenever the branches or any of the four dates change, and on `reload()`. A response
 * that lands after its inputs have changed is dropped, so a slow answer for last week can never
 * overwrite the one for this week.
 *
 * @param query the APPLIED dates, not the picker's live range: the picker moves on every click
 *        while the data reloads on Refresh, the same rule the rest of the Statistics screen follows.
 * @param enabled false for roles that cannot open the Performance tab; nothing is fetched.
 */
export function useDashboard(branchIds: string[], query: DashboardQuery, enabled: boolean): UseDashboard {
    const [data, setData] = useState<DashboardResponse | null>(null);
    const [availability, setAvailability] = useState<DashboardAvailability>(EMPTY_AVAILABILITY);
    const [loading, setLoading] = useState<boolean>(enabled);
    const [error, setError] = useState<string | null>(null);
    const [availabilityError, setAvailabilityError] = useState<string | null>(null);
    const [reloadToken, setReloadToken] = useState<number>(0);

    // Keyed on strings, never on the array or the query object, so a re-render with equal inputs
    // does not refetch.
    const joinedBranchIds = branchIds.join(",");
    const {startDate, finishDate, compareStartDate, compareFinishDate} = query;

    useEffect(() => {
        if (!enabled) {
            setLoading(false);
            return;
        }

        let stale = false;
        setLoading(true);
        setError(null);
        setAvailabilityError(null);

        const ids = joinedBranchIds === "" ? [] : joinedBranchIds.split(",");
        const perBranchIds = ids.length >= 2 ? ids : [];

        const load = async (): Promise<void> => {
            // Settled, not Promise.all: the dashboard and the availability figures are independent,
            // and one failing must never hide the other.
            const [[dashboardResult], availabilityStats] = await Promise.all([
                Promise.allSettled([
                    fetchDashboardStats({startDate, finishDate, compareStartDate, compareFinishDate}, joinedBranchIds),
                ]),
                Promise.allSettled([
                    fetchDeliveryAvailabilityStats(startDate, finishDate, joinedBranchIds),
                    fetchDeliveryAvailabilityStats(compareStartDate, compareFinishDate, joinedBranchIds),
                    ...perBranchIds.map(id => fetchDeliveryAvailabilityStats(startDate, finishDate, id)),
                ]),
            ]);
            if (stale) return;

            if (dashboardResult.status === "fulfilled") {
                setData(dashboardResult.value);
            } else {
                logger.error("Failed to load the performance dashboard:", dashboardResult.reason);
                setData(null);
                setError(messageOf(dashboardResult.reason));
            }

            const byBranch: Record<string, DeliveryAvailabilityStats | null> = {};
            perBranchIds.forEach((id, index) => {
                byBranch[id] = settledValue(availabilityStats[2 + index]);
            });
            setAvailability({
                current: settledValue(availabilityStats[0]),
                previous: settledValue(availabilityStats[1]),
                byBranch,
            });

            const failures = availabilityStats.filter(
                (result): result is PromiseRejectedResult => result.status === "rejected");
            if (failures.length > 0) {
                failures.forEach(failure => logger.error("Failed to load delivery availability:", failure.reason));
                setAvailabilityError(messageOf(failures[0].reason));
            }

            setLoading(false);
        };

        void load();

        return () => {
            stale = true;
        };
    }, [enabled, joinedBranchIds, startDate, finishDate, compareStartDate, compareFinishDate, reloadToken]);

    const reload = useCallback((): void => setReloadToken(token => token + 1), []);

    return {data, availability, loading, error, availabilityError, reload};
}
