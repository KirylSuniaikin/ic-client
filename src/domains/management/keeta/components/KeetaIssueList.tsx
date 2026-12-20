import * as React from "react";
import { Box } from "@mui/material";

export interface KeetaIssueLine {
    code: string;
    /** What the finding is about (an item code, a day); omitted when it is about the whole thing. */
    where?: string | null;
    message: string;
}

/** Findings from the server, verbatim: the code in bold, then where, then the message. */
export function KeetaIssueList({ issues, testId }: { issues: KeetaIssueLine[]; testId?: string }): React.JSX.Element | null {
    if (issues.length === 0) return null;
    return (
        <Box component="ul" data-testid={testId} sx={{ m: 0, mt: 0.5, pl: 2.5, fontSize: "0.85rem" }}>
            {issues.map((issue, index) => (
                <li key={`${issue.code}-${issue.where ?? ""}-${index}`}>
                    <strong>{issue.code}</strong>
                    {issue.where ? ` · ${issue.where}` : ""}
                    {` — ${issue.message}`}
                </li>
            ))}
        </Box>
    );
}
