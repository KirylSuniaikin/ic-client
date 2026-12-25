import * as React from "react";
import { ConfirmSheet } from "./ConfirmSheet";

export interface ConfirmNewReportSheetProps {
    open: boolean;
    /** How the report type reads inside a sentence: "purchase", "inventory", "shift"... */
    reportTypeLabel: string;
    /** The month the existing report belongs to, e.g. "December 2026". */
    monthLabel: string;
    /** Title of the report that already exists for that month. */
    existingTitle: string;
    onConfirm: () => void;
    onCancel: () => void;
    testId?: string;
}

/**
 * Asks before a second report of a type is started for a month that already has one. Bottom sheet on
 * a phone, dialog on a PC (ConfirmSheet → ResponsiveSheet). Usually driven by {@link useNewReportGuard}.
 */
export function ConfirmNewReportSheet({
    open,
    reportTypeLabel,
    monthLabel,
    existingTitle,
    onConfirm,
    onCancel,
    testId = "confirm-new-report",
}: ConfirmNewReportSheetProps): React.JSX.Element {
    const article = /^[aeiou]/i.test(reportTypeLabel) ? "an" : "a";
    return (
        <ConfirmSheet
            open={open}
            title="Create another report?"
            message={`There is already ${article} ${reportTypeLabel} report for ${monthLabel}: ${existingTitle}. Create a new one anyway?`}
            confirmLabel="Create new report"
            cancelLabel="Cancel"
            busy={false}
            error={null}
            onConfirm={onConfirm}
            onCancel={onCancel}
            testId={testId}
        />
    );
}
