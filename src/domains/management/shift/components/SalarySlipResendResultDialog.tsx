import React from "react";
import {Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItem, ListItemText} from "@mui/material";
import type {SalarySlipResendResult, SalarySlipResendStatus} from "../../../../shared/api/management";

type Props = {
    // null = closed. One entry for a single resend, one per employee for a batch.
    results: SalarySlipResendResult[] | null;
    onClose: () => void;
};

const STATUS_LABEL: Record<SalarySlipResendStatus, string> = {
    SENT: "Sent",
    FAILED: "Failed",
    NOT_LINKED: "Telegram not connected",
    SKIPPED: "Skipped",
};

// What Telegram answered for a manual salary-slip resend: a headline verdict, then every
// employee that did not go through (successes are only counted, so a 40-person batch stays short).
export default function SalarySlipResendResultDialog({results, onClose}: Props): React.JSX.Element {
    const list = results ?? [];
    const sent = list.filter((r) => r.status === "SENT").length;
    const problems = list.filter((r) => r.status !== "SENT");
    const single = list.length === 1;

    const severity = list.length === 0 ? "info" : problems.length === 0 ? "success" : sent === 0 ? "error" : "warning";
    const headline = single
        ? (problems.length === 0 ? `Salary slip sent to ${list[0].employeeName}` : `${list[0].employeeName}: ${STATUS_LABEL[list[0].status]}`)
        : list.length === 0
            ? "No employees to send to"
            : `${sent} of ${list.length} salary slips sent`;

    return (
        <Dialog open={results !== null} onClose={onClose} fullWidth maxWidth="xs" data-testid="salary-slip-resend-result">
            <DialogTitle>Telegram delivery</DialogTitle>
            <DialogContent>
                <Alert severity={severity} sx={{mb: problems.length ? 1 : 0}}>{headline}</Alert>
                {problems.length > 0 && (
                    <List dense>
                        {problems.map((r) => (
                            <ListItem key={r.staffId} disableGutters>
                                <ListItemText
                                    primary={`${r.employeeName} — ${STATUS_LABEL[r.status]}`}
                                    secondary={r.message}
                                />
                            </ListItem>
                        ))}
                    </List>
                )}
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} autoFocus>OK</Button>
            </DialogActions>
        </Dialog>
    );
}
