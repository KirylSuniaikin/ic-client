import { useEffect, useState } from "react";
import type { ConfirmNewReportSheetProps } from "../components/ConfirmNewReportSheet";

export interface NewReportGuardOptions<T> {
    /** The reports the list page already holds (the full list, not the rendered window). */
    reports: readonly T[];
    /** True while `reports` is being fetched: an Add pressed meanwhile waits for the list, then creates or asks. */
    loading: boolean;
    /** Whether a report belongs to the month a new one would be filed under (see utils/reportMonth). */
    isCurrentMonth: (report: T) => boolean;
    /** That month for people, e.g. "December 2026". */
    monthLabel: string;
    getTitle: (report: T) => string;
    /** How the type reads inside a sentence: "purchase", "inventory", "shift"... */
    reportTypeLabel: string;
    /** The page's own create path (opens the new-report editor). */
    onCreate: () => void;
    testId?: string;
}

export interface NewReportGuard {
    /** Wire the list page's Add to this: creates straight away, or asks first when this month already has a report. */
    requestCreate: () => void;
    /** Spread into {@link ConfirmNewReportSheet}. */
    sheetProps: ConfirmNewReportSheetProps;
}

/**
 * The list-page half of "Add creates a new report": when the branch already has a report of this
 * type for the current month, Add asks before starting another. Usage:
 *
 *   const guard = useNewReportGuard({ reports, loading, isCurrentMonth: r => isReportOfMonth(r.title, month),
 *                                     monthLabel: month.label, getTitle: r => r.title,
 *                                     reportTypeLabel: "purchase", onCreate: openNewReport });
 *   <AddButton onClick={guard.requestCreate} /> <AddFab onClick={guard.requestCreate} />
 *   <ConfirmNewReportSheet {...guard.sheetProps} />
 */
export function useNewReportGuard<T>({
    reports,
    loading,
    isCurrentMonth,
    monthLabel,
    getTitle,
    reportTypeLabel,
    onCreate,
    testId,
}: NewReportGuardOptions<T>): NewReportGuard {
    // The title outlives `open` so the sheet's closing animation does not show an emptied sentence.
    const [ask, setAsk] = useState<{ open: boolean; existingTitle: string }>({ open: false, existingTitle: "" });
    const [waiting, setWaiting] = useState(false);

    function requestCreate(): void {
        if (loading) {
            setWaiting(true);
            return;
        }
        const existing = reports.find(isCurrentMonth);
        if (existing === undefined) {
            onCreate();
            return;
        }
        setAsk({ open: true, existingTitle: getTitle(existing) });
    }

    // Deliberately keyed on the wait and the load only: the callbacks are new on every render.
    useEffect(() => {
        if (!waiting || loading) return;
        setWaiting(false);
        requestCreate();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [waiting, loading]);

    return {
        requestCreate,
        sheetProps: {
            open: ask.open,
            reportTypeLabel,
            monthLabel,
            existingTitle: ask.existingTitle,
            onConfirm: () => {
                setAsk(prev => ({ ...prev, open: false }));
                onCreate();
            },
            onCancel: () => setAsk(prev => ({ ...prev, open: false })),
            testId,
        },
    };
}
