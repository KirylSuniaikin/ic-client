import React from "react";
import { Typography } from "@mui/material";
import type { StaffDisciplineTO, ViolationTO } from "../types";
import { canDispute, isExplanationWindowOpen, partitionViolations } from "../violations";
import ViolationList from "./ViolationList";
import ExplanationForm from "./ExplanationForm";
import DisputeButton from "./DisputeButton";

export type MyViolationSectionsProps = {
    record: StaffDisciplineTO;
    onChanged: () => void;
    showHistory: boolean;
};

const SectionTitle: React.FC<{ children: string }> = ({ children }) => (
    <Typography sx={{ fontWeight: 700, fontSize: 15, mt: 2, mb: 1 }}>{children}</Typography>
);

/** What the employee may do with one of their violations: explain a pending one, dispute an active one. */
export function renderMyViolationAction(v: ViolationTO, onChanged: () => void): React.ReactNode {
    if (v.status === "PENDING_EXPLANATION") {
        return v.explainedAt === null && isExplanationWindowOpen(v, Date.now())
            ? <ExplanationForm violationId={v.id} onDone={onChanged} />
            : null;
    }
    return canDispute(v) ? <DisputeButton violationId={v.id} onDone={onChanged} /> : null;
}

// Shared by the profile popup and the score details sheet so the dispute/explain rules live once.
const MyViolationSections: React.FC<MyViolationSectionsProps> = ({ record, onChanged, showHistory }) => {
    const { active, pending } = partitionViolations(record.violations);
    return (
        <>
            <SectionTitle>Active violations</SectionTitle>
            <ViolationList
                violations={active}
                emptyText="No active violations"
                testIdPrefix="my-active-violation"
                renderActions={(v) => renderMyViolationAction(v, onChanged)}
            />

            {pending.length > 0 && (
                <>
                    <SectionTitle>Awaiting your explanation</SectionTitle>
                    <ViolationList
                        violations={pending}
                        emptyText=""
                        testIdPrefix="my-pending-violation"
                        renderActions={(v) => renderMyViolationAction(v, onChanged)}
                    />
                </>
            )}

            {showHistory && record.violations.length > 0 && (
                <>
                    <SectionTitle>History</SectionTitle>
                    <ViolationList violations={record.violations} emptyText="" testIdPrefix="my-history-violation" />
                </>
            )}
        </>
    );
};

export default MyViolationSections;
