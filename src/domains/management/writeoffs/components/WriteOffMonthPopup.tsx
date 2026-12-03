import * as React from "react";
import { Alert, Box, Button, Container, Dialog, Skeleton, Stack } from "@mui/material";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { WriteOffReportGroupCard } from "./WriteOffReportGroupCard";
import type { WriteOffMonth } from "../writeOffMonths";
import type { WriteOffMonthReportTO, WriteOffReportGroupTO, WriteOffTO } from "../types";

type WriteOffMonthPopupProps = {
    month: WriteOffMonth | null;
    onClose: () => void;
    report: WriteOffMonthReportTO | null;
    loading: boolean;
    error: string | null;
    onDismissError: () => void;
    /** Only the current month takes new entries and only once the item list is there. */
    canAddEntry: boolean;
    onAddEntry: () => void;
    onDeleteClick: (entry: WriteOffTO) => void;
};

function groupKey(group: WriteOffReportGroupTO): string {
    return group.staffId !== null ? String(group.staffId) : `name-${group.name ?? ""}`;
}

/**
 * One month's spoilage report: Me (open), Shop spoilage, then — MANAGER and above, as the server
 * decides by filling `others` — one card per other staff member. Full-screen with a centred
 * container, so on a PC the tables get room and on a phone they scroll inside their own box.
 */
export function WriteOffMonthPopup({
    month, onClose, report, loading, error, onDismissError, canAddEntry, onAddEntry, onDeleteClick,
}: WriteOffMonthPopupProps): React.JSX.Element {
    return (
        <Dialog
            fullScreen
            open={month !== null}
            onClose={onClose}
            PaperProps={{ sx: { backgroundColor: "#fbfaf6" } }}
        >
            <ManagementTopBar title={month?.title ?? ""} onBack={onClose} />

            <Container maxWidth="md" sx={{ pt: 2, pb: 4 }}>
                {error && (
                    <Alert severity="error" onClose={onDismissError} sx={{ mb: 2, borderRadius: 3 }}>
                        {error}
                    </Alert>
                )}

                {canAddEntry && (
                    <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 2 }}>
                        <Button
                            variant="contained"
                            disableElevation
                            onClick={onAddEntry}
                            sx={{ borderRadius: 4, textTransform: "none", fontWeight: 700, bgcolor: BRAND_RED }}
                        >
                            Add entry
                        </Button>
                    </Box>
                )}

                {report === null ? (
                    loading && (
                        <Stack gap={1.5} data-testid="write-off-month-skeletons">
                            {[0, 1].map(i => (
                                <Skeleton key={i} variant="rounded" height={56} sx={{ borderRadius: 3 }} />
                            ))}
                        </Stack>
                    )
                ) : (
                    <Box>
                        <WriteOffReportGroupCard
                            name="Me"
                            group={report.me}
                            testId="write-off-card-me"
                            defaultExpanded
                            onDeleteClick={onDeleteClick}
                        />
                        <WriteOffReportGroupCard
                            name="Shop spoilage"
                            group={report.shop}
                            testId="write-off-card-shop"
                            showWho
                            onDeleteClick={onDeleteClick}
                        />
                        {report.others.map(group => (
                            <WriteOffReportGroupCard
                                key={groupKey(group)}
                                name={group.name ?? "Unknown"}
                                group={group}
                                testId={`write-off-card-staff-${groupKey(group)}`}
                                onDeleteClick={onDeleteClick}
                            />
                        ))}
                    </Box>
                )}
            </Container>
        </Dialog>
    );
}
