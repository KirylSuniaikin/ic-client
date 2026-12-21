import React from "react";
import {StaffRoles, isManagerRole} from "../../../auth/types";
import {downloadReportExport} from "../../../../shared/api/management";
import {titleToYearMonth} from "../../statistics/reportExport";
import type {ReportExportType} from "../../statistics/types";
import CardDownloadButton from "./CardDownloadButton";

type Props = {
    /** The report's own title; its "nov-26" prefix names the month to export. */
    title: string;
    /** ONE branch id: the export endpoint takes a single branch. */
    branchId: string | null;
    type: ReportExportType;
    role?: StaffRoles | null;
};

/**
 * Per-report download icon for a report card. Renders nothing when the title carries no month,
 * the branch is ambiguous or the role is below MANAGER: exporting the wrong month or branch is
 * worse than offering no button.
 */
export default function ReportCardDownload({title, branchId, type, role = null}: Props): React.JSX.Element | null {
    const month = titleToYearMonth(title);
    if (!month || !branchId || !isManagerRole(role ?? null)) return null;
    return (
        <CardDownloadButton
            cardName={title}
            onDownload={() => downloadReportExport(branchId, month, [type])}
        />
    );
}
