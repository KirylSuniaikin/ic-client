import * as React from "react";
import { Alert, Box, Button, Container, Dialog, Skeleton, Stack, Typography } from "@mui/material";
import DeleteSweepRoundedIcon from "@mui/icons-material/DeleteSweepRounded";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { WriteOffStaffGroupCard } from "./WriteOffStaffGroupCard";
import type { WriteOffMonth } from "../writeOffMonths";
import type { WriteOffStaffGroupTO, WriteOffStaffViewTO, WriteOffTO } from "../types";

type WriteOffMonthPopupProps = {
    month: WriteOffMonth | null;
    onClose: () => void;
    view: WriteOffStaffViewTO | null;
    loading: boolean;
    error: string | null;
    onDismissError: () => void;
    /** The signed-in staff member: their own card leads and opens expanded. */
    currentStaffId: number | null;
    onDeleteClick: (entry: WriteOffTO) => void;
    onAddEntry: () => void;
    canRecord: boolean;
};

function groupKey(group: WriteOffStaffGroupTO): string {
    return group.staffId !== null ? String(group.staffId) : `name-${group.name ?? ""}`;
}

/** The caller's own card first, everyone else in the server's order. */
function ownCardFirst(staff: WriteOffStaffGroupTO[], currentStaffId: number | null): WriteOffStaffGroupTO[] {
    if (currentStaffId === null) return staff;
    const own = staff.filter(group => group.staffId === currentStaffId);
    return [...own, ...staff.filter(group => group.staffId !== currentStaffId)];
}

/** One month's spoilage, one card per staff member (MANAGER and above). */
export function WriteOffMonthPopup({
    month, onClose, view, loading, error, onDismissError, currentStaffId, onDeleteClick, onAddEntry, canRecord,
}: WriteOffMonthPopupProps): React.JSX.Element {
    const groups = view ? ownCardFirst(view.staff, currentStaffId) : [];

    return (
        <Dialog
            fullScreen
            open={month !== null}
            onClose={onClose}
            PaperProps={{ sx: { backgroundColor: "#fbfaf6" } }}
        >
            <ManagementTopBar
                title={month?.title ?? ""}
                onBack={onClose}
                actions={
                    <Button
                        variant="contained"
                        disableElevation
                        onClick={onAddEntry}
                        disabled={!canRecord}
                        sx={{ borderRadius: 4, textTransform: "none", fontWeight: 700, bgcolor: BRAND_RED }}
                    >
                        Add entry
                    </Button>
                }
            />

            <Container maxWidth="sm" sx={{ pt: 2, pb: 4 }}>
                {error && (
                    <Alert severity="error" onClose={onDismissError} sx={{ mb: 2, borderRadius: 3 }}>
                        {error}
                    </Alert>
                )}

                {loading && view === null ? (
                    <Stack gap={1.5} data-testid="write-off-month-skeletons">
                        {[0, 1, 2].map(i => (
                            <Skeleton key={i} variant="rounded" height={56} sx={{ borderRadius: 3 }} />
                        ))}
                    </Stack>
                ) : view !== null && groups.length === 0 ? (
                    <Stack
                        alignItems="center"
                        gap={1}
                        sx={{ mt: 4, p: 4, border: "1px dashed", borderColor: "divider", borderRadius: 4, textAlign: "center" }}
                    >
                        <DeleteSweepRoundedIcon sx={{ fontSize: 40, color: "text.disabled" }} />
                        <Typography color="text.secondary">No spoilage entries in this month</Typography>
                    </Stack>
                ) : (
                    <Box>
                        {groups.map(group => (
                            <WriteOffStaffGroupCard
                                key={groupKey(group)}
                                group={group}
                                onDeleteClick={onDeleteClick}
                                defaultExpanded={group.staffId !== null && group.staffId === currentStaffId}
                            />
                        ))}
                    </Box>
                )}
            </Container>
        </Dialog>
    );
}
