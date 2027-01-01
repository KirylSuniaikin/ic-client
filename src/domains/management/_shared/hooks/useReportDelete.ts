import { useState } from "react";
import { logger } from "../../../../shared/utils/logger";
import type { ConfirmDeleteReportSheetProps } from "../components/ConfirmDeleteReportSheet";

export interface ReportDeleteOptions<T> {
    /** How the type reads inside a sentence: "purchase", "inventory", "shift"... */
    reportTypeLabel: string;
    getTitle: (report: T) => string;
    /** True only when the report is known to hold nothing. Left out: nobody knows, so the sheet warns. */
    isEmpty?: (report: T) => boolean;
    /** The server call. */
    deleteReport: (report: T) => Promise<void>;
    /** After the server deleted it: drop the card, or reload the list. */
    onDeleted: (report: T) => void;
    /** After the server refused. */
    onFailed?: (report: T) => void;
    testId?: string;
}

export interface ReportDelete<T> {
    /** Wire a card's bin to this: opens the confirmation for that report. */
    requestDelete: (report: T) => void;
    /** Spread into {@link ConfirmDeleteReportSheet}. */
    sheetProps: ConfirmDeleteReportSheetProps;
}

/**
 * The list-page half of deleting a report: the bin asks first, Delete calls the server, a refusal
 * stays on the sheet and the card stays in the list. Usage:
 *
 *   const reportDelete = useReportDelete({ reportTypeLabel: "purchase", getTitle: r => r.title,
 *                                          deleteReport: r => deleteReport(r.id),
 *                                          onDeleted: r => setReports(prev => prev.filter(x => x.id !== r.id)) });
 *   <PurchaseCard onDelete={() => reportDelete.requestDelete(r)} />
 *   <ConfirmDeleteReportSheet {...reportDelete.sheetProps} />
 */
export function useReportDelete<T>({
    reportTypeLabel,
    getTitle,
    isEmpty,
    deleteReport,
    onDeleted,
    onFailed,
    testId,
}: ReportDeleteOptions<T>): ReportDelete<T> {
    // `report` outlives `open` so the closing sheet keeps its sentence.
    const [state, setState] = useState<{ open: boolean; report: T | null; busy: boolean; error: string | null }>(
        { open: false, report: null, busy: false, error: null });

    const confirm = async (): Promise<void> => {
        const report = state.report;
        if (report === null || state.busy) return;
        setState(prev => ({ ...prev, busy: true, error: null }));
        try {
            await deleteReport(report);
        } catch (err) {
            logger.error(`Failed to delete a ${reportTypeLabel} report:`, err);
            setState(prev => ({ ...prev, busy: false, error: err instanceof Error ? err.message : String(err) }));
            onFailed?.(report);
            return;
        }
        setState(prev => ({ ...prev, open: false, busy: false }));
        onDeleted(report);
    };

    return {
        requestDelete: report => setState({ open: true, report, busy: false, error: null }),
        sheetProps: {
            open: state.open,
            reportTypeLabel,
            reportTitle: state.report === null ? "" : getTitle(state.report),
            empty: state.report !== null && isEmpty?.(state.report) === true,
            busy: state.busy,
            error: state.error,
            onConfirm: () => { void confirm(); },
            onCancel: () => setState(prev => ({ ...prev, open: false })),
            testId,
        },
    };
}
