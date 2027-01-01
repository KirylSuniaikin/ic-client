import * as React from "react";
import { ConfirmSheet } from "./ConfirmSheet";

export interface ConfirmDeleteReportSheetProps {
    open: boolean;
    /** How the report type reads inside a sentence: "purchase", "inventory", "shift"... */
    reportTypeLabel: string;
    /** Title of the report about to be deleted. */
    reportTitle: string;
    /** True only when the report is known to hold nothing; otherwise the sheet says its contents go too. */
    empty: boolean;
    busy: boolean;
    /** The server's refusal, kept on the sheet. */
    error: string | null;
    onConfirm: () => void;
    onCancel: () => void;
    testId?: string;
}

/**
 * Asks before a report is deleted for good. Bottom sheet on a phone, dialog on a PC
 * (ConfirmSheet → ResponsiveSheet). Usually driven by {@link useReportDelete}.
 */
export function ConfirmDeleteReportSheet({
    open,
    reportTypeLabel,
    reportTitle,
    empty,
    busy,
    error,
    onConfirm,
    onCancel,
    testId = "confirm-delete-report",
}: ConfirmDeleteReportSheetProps): React.JSX.Element {
    return (
        <ConfirmSheet
            open={open}
            title={`Delete this ${reportTypeLabel} report?`}
            message={empty
                ? `${reportTitle} is empty and will be deleted for good.`
                : `${reportTitle} and everything in it will be deleted for good.`}
            confirmLabel="Delete"
            cancelLabel="Cancel"
            busy={busy}
            error={error}
            onConfirm={onConfirm}
            onCancel={onCancel}
            testId={testId}
        />
    );
}
