import { logger } from "../../../../shared/utils/logger";
import React, {useCallback, useEffect, useMemo, useState} from "react";
import {BasePurchaseResponse, PrefilledPurchase} from "../types";
import {deleteReport, getReports, getUser} from "../../../../shared/api/management";
import {IBranch, IUser} from "../../inventory/types";
import {
    Alert,
    Box,
    Button,
    Container,
    Dialog,
    Paper,
    Skeleton,
    Stack,
    Typography,
} from "@mui/material";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import {PurchaseCard} from "./PurchaseCard";
import {StaffRoles} from "../../../auth/types";
import {ManagementTopBar} from "../../_shared/components/ManagementTopBar";
import {PurchaseTablePopup} from "./PurchaseTablePopup";
import {UnpaidInvoicesDrawer} from "./UnpaidInvoicesDrawer";
import {useIncrementalList} from "../../../../shared/hooks/useIncrementalList";
import {InfiniteScrollSentinel} from "../../../../shared/components/InfiniteScrollSentinel";
import {AddButton, AddFab, ADD_FAB_CLEARANCE} from "../../_shared/components/AddFab";
import {ConfirmNewReportSheet} from "../../_shared/components/ConfirmNewReportSheet";
import {ConfirmDeleteReportSheet} from "../../_shared/components/ConfirmDeleteReportSheet";
import {useNewReportGuard} from "../../_shared/hooks/useNewReportGuard";
import {useReportDelete} from "../../_shared/hooks/useReportDelete";
import {currentReportMonth, isReportOfMonth} from "../../_shared/utils/reportMonth";

const BRAND = "#E44B4C";
// MUI's warning.main (#ed6c02) at low alpha — the banner has to read as a warning without
// shouting as loudly as a filled orange block would on every visit.
const WARN_TINT = "rgba(237, 108, 2, 0.08)";
const WARN_BORDER = "rgba(237, 108, 2, 0.35)";

type Props = {
    open: boolean;
    onClose: () => void;
    adminId: number;
    branch: IBranch;
    role?: StaffRoles | null;
};

function plural(n: number, word: string): string {
    return `${n} ${word}${n === 1 ? "" : "s"}`;
}

export function PurchasePopup({open, onClose, adminId, branch, role}: Props) {
    const [purchaseReports, setPurchaseReports] = useState<BasePurchaseResponse[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [admin, setAdmin] = useState<IUser>();
    const [unpaidDrawerOpen, setUnpaidDrawerOpen] = useState(false);
    const [purchasePopup, setPurchasePopup] = useState<{
        open: boolean;
        mode: "new" | "edit";
        purchaseId?: number;
        prefill?: PrefilledPurchase;
    }>({open: false, mode: "new"});

    // Windows the loaded list; the outstanding banner and the report count below still read the
    // FULL list, which is exactly why this pages the view and not the request.
    const {visible: visibleReports, hasMore, sentinelRef} = useIncrementalList(purchaseReports, {
        resetKey: branch.id.toString(),
    });

    function upsertReport(list: BasePurchaseResponse[], next: BasePurchaseResponse): BasePurchaseResponse[] {
        const idx = list.findIndex(r => r.id === next.id);
        if (idx === -1) return [next, ...list];
        const copy = list.slice();
        copy[idx] = next;
        return copy;
    }

    const loadReports = useCallback(async (): Promise<void> => {
        const reports = await getReports({ branchId: branch.id.toString(), reportType: 'PURCHASE' });
        setPurchaseReports(reports);
    }, [branch.id]);

    useEffect(() => {
        let alive = true;
        (async () => {
            setLoading(true);
            setError(null);
            try {
                const [baseManagementResponse, userResponse] = await Promise.all([
                    getReports({ branchId: branch.id.toString(), reportType: 'PURCHASE' }),
                    getUser(adminId),
                ]);
                if (alive) {
                    setPurchaseReports(baseManagementResponse);
                    setAdmin(userResponse);
                }
            } catch (e: unknown) {
                const msg = e instanceof Error ? e.message : "Failed to load";
                if (alive) setError(msg);
                logger.error(msg);
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => {
            alive = false;
        };
    }, [adminId]);

    // Derived from the already-loaded list — the per-report unpaid totals ride along on
    // BasePurchaseResponse, so the badge and the filter cost no extra request.
    const unpaidSummary = useMemo(() => {
        return purchaseReports.reduce(
            (acc, r) => {
                const count = r.unpaidCount ?? 0;
                return {
                    count: acc.count + count,
                    amount: acc.amount + Number(r.unpaidAmount ?? 0),
                    reports: acc.reports + (count > 0 ? 1 : 0),
                };
            },
            { count: 0, amount: 0, reports: 0 },
        );
    }, [purchaseReports]);

    // "Add" opens a new, empty report; invoices (by photo or by hand) are added inside it.
    function handleCreatePurchaseClick() {
        setPurchasePopup({open: true, mode: "new"});
    }

    const reportMonth = currentReportMonth();
    const newReportGuard = useNewReportGuard({
        reports: purchaseReports,
        loading,
        isCurrentMonth: r => isReportOfMonth(r.title, reportMonth),
        monthLabel: reportMonth.label,
        getTitle: r => r.title,
        reportTypeLabel: "purchase",
        onCreate: handleCreatePurchaseClick,
    });

    // OWNER only, like DELETE /api/reports/{id} behind it.
    const canDelete = role === StaffRoles.OWNER;
    const reportDelete = useReportDelete<BasePurchaseResponse>({
        reportTypeLabel: "purchase",
        getTitle: r => r.title,
        deleteReport: r => deleteReport(r.id),
        onDeleted: r => setPurchaseReports(prev => prev.filter(x => x.id !== r.id)),
        testId: "delete-purchase-report",
    });

    function handleEditClick(purchaseId: number) {
        setPurchasePopup({open: true, mode: "edit", purchaseId});
    }

    function handleCloseClick() {
        setPurchasePopup({open: false, mode: "new"});
    }

    return (
        <>
            <Dialog
                fullScreen
                open={open}
                onClose={onClose}
                PaperProps={{
                    sx: {
                        backgroundColor: "#fbfaf6",
                    }
                }}>
                <ManagementTopBar
                    title="Purchase"
                    onBack={onClose}
                    actions={<AddButton ariaLabel="Add report" testId="add-purchase" onClick={newReportGuard.requestCreate} />}
                />

                <Container
                    maxWidth="sm"
                    sx={{
                        pt: 2,
                        pb: ADD_FAB_CLEARANCE,
                    }}
                >
                    {error && (
                        <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2, borderRadius: 3 }}>
                            {error}
                        </Alert>
                    )}

                    {/* What the whole invoice level exists to answer — "what do we still owe" — gets
                        the top of the screen and a real number, not a chip competing with Add
                        for space in the toolbar. Nothing is rendered at zero. */}
                    {unpaidSummary.count > 0 && (
                        <Paper
                            variant="outlined"
                            data-testid="unpaid-summary"
                            sx={{
                                p: 2,
                                mb: 2,
                                borderRadius: 4,
                                bgcolor: WARN_TINT,
                                borderColor: WARN_BORDER,
                            }}
                        >
                            <Stack direction="row" alignItems="center" gap={1.5}>
                                <ErrorOutlineRoundedIcon sx={{ color: "warning.main" }} />

                                <Box sx={{ minWidth: 0, flex: 1 }}>
                                    <Typography
                                        variant="caption"
                                        sx={{
                                            display: "block",
                                            fontWeight: 700,
                                            letterSpacing: 0.6,
                                            textTransform: "uppercase",
                                            color: "text.secondary",
                                        }}
                                    >
                                        Outstanding
                                    </Typography>
                                    <Typography
                                        data-testid="unpaid-summary-amount"
                                        sx={{ fontWeight: 800, fontSize: 22, lineHeight: 1.25, color: "warning.dark" }}
                                    >
                                        {unpaidSummary.amount.toFixed(3)} BHD
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary">
                                        {plural(unpaidSummary.count, "invoice")}
                                        {" in "}
                                        {plural(unpaidSummary.reports, "report")}
                                    </Typography>
                                </Box>

                                <Button
                                    variant="outlined"
                                    color="warning"
                                    data-testid="unpaid-summary-review"
                                    onClick={() => setUnpaidDrawerOpen(true)}
                                    sx={{ borderRadius: 4, textTransform: "none", fontWeight: 700, whiteSpace: "nowrap" }}
                                >
                                    Review
                                </Button>
                            </Stack>
                        </Paper>
                    )}

                    {!loading && purchaseReports.length > 0 && (
                        <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 1.5 }}>
                            {plural(purchaseReports.length, "report")}
                        </Typography>
                    )}

                    {loading ? (
                        // Skeletons in place of the list, rather than swapping the whole screen for a
                        // spinner: the top bar stays put, so opening Purchase doesn't flash.
                        <Stack gap={1.5} data-testid="report-skeletons">
                            {[0, 1, 2].map((i) => (
                                <Skeleton key={i} variant="rounded" height={84} sx={{ borderRadius: 4 }} />
                            ))}
                        </Stack>
                    ) : purchaseReports.length === 0 ? (
                        <Stack
                            alignItems="center"
                            gap={1}
                            sx={{
                                mt: 4,
                                p: 4,
                                border: "1px dashed",
                                borderColor: "divider",
                                borderRadius: 4,
                                textAlign: "center",
                            }}
                        >
                            <ReceiptLongRoundedIcon sx={{ fontSize: 40, color: "text.disabled" }} />
                            <Typography color="text.secondary">No purchase reports yet</Typography>
                            <Button
                                onClick={handleCreatePurchaseClick}
                                sx={{ textTransform: "none", fontWeight: 700, color: BRAND }}
                            >
                                Create the first one
                            </Button>
                        </Stack>
                    ) : (
                        <>
                            <Stack gap={1.5}>
                                {visibleReports.map((r) => (
                                    <PurchaseCard
                                        key={r.id}
                                        report={r}
                                        branchId={branch.id.toString()}
                                        role={role}
                                        onEditClick={() => handleEditClick(r.id)}
                                        onDelete={canDelete ? () => reportDelete.requestDelete(r) : undefined}
                                    />
                                ))}
                            </Stack>
                            {hasMore && <InfiniteScrollSentinel sentinelRef={sentinelRef} testId="purchase-scroll-sentinel" />}
                        </>
                    )}
                </Container>
                <AddFab ariaLabel="Add report" testId="add-purchase" onClick={newReportGuard.requestCreate} />
            </Dialog>

            <ConfirmNewReportSheet {...newReportGuard.sheetProps} />
            <ConfirmDeleteReportSheet {...reportDelete.sheetProps} />

            <UnpaidInvoicesDrawer
                open={unpaidDrawerOpen}
                branchId={branch.id.toString()}
                onClose={() => setUnpaidDrawerOpen(false)}
                onPaid={() => {
                    // Settling an invoice changes the per-report badges, which live on the report
                    // list rather than in the drawer's own response.
                    loadReports().catch((e: unknown) => {
                        const msg = e instanceof Error ? e.message : "Failed to refresh reports";
                        setError(msg);
                        logger.error(msg);
                    });
                }}
            />

            {purchasePopup.open && (
                <PurchaseTablePopup
                    key={`${purchasePopup.mode}-${purchasePopup.purchaseId ?? "new"}`}
                    open={purchasePopup.open}
                    mode={purchasePopup.mode}
                    purchaseId={purchasePopup?.purchaseId}
                    prefill={purchasePopup.prefill}
                    onOpenExisting={(reportId) => handleEditClick(reportId)}
                    userId={admin ? admin.id : adminId}
                    branch={branch}
                    onClose={handleCloseClick}
                    onSaved={(report) => {
                        setPurchaseReports(prev => upsertReport(prev, report));
                    }}
                />
            )}
        </>
    );
}
