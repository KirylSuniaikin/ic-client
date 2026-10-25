import * as React from "react";
import { Alert, Box, Button, CircularProgress, MenuItem, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { branchDisplayName } from "../../../../branch/utils/branchDisplayName";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { ROUNDED_FIELD_SX, roundedMenuProps } from "../../../_shared/components/roundedSelect";
import { useKeetaSync } from "../../hooks/useKeetaSync";
import type { KeetaMenuIssueTO, KeetaShopTO, KeetaSyncCountsTO, KeetaSyncReportTO } from "../../types";
import { KeetaCard, KeetaFact, KeetaFactGrid } from "../KeetaCard";
import { KeetaIssueList } from "../KeetaIssueList";
import type { KeetaIssueLine } from "../KeetaIssueList";
import { KeetaOutcomeNotice } from "../KeetaOutcomeNotice";
import { linkedBranchName } from "../../utils/keetaFormat";
import { KEETA_PILL_BUTTON_SX, KEETA_PRIMARY_BUTTON_SX, KEETA_TEXT_MUTED } from "../keetaStyles";
import { KeetaSyncHistory } from "./KeetaSyncHistory";

const COUNT_KEYS: (keyof KeetaSyncCountsTO)[] = [
    "categories",
    "spus",
    "groups",
    "options",
    "specialty",
    "spusSoldOut",
    "optionsSoldOut",
    "excluded",
];

function issueLines(issues: KeetaMenuIssueTO[]): KeetaIssueLine[] {
    return issues.map(issue => ({ code: issue.code, where: issue.openItemCode, message: issue.message }));
}

/** Sync to Keeta: the target, the dry-run review sheet, the live answer and the sync history. */
export function KeetaSyncPanel({ shops }: { shops: KeetaShopTO[] }): React.JSX.Element {
    const { t, i18n } = useTranslation("keetaAdmin");
    const sync = useKeetaSync(shops);
    const working = sync.phase === "checking" || sync.phase === "sending";
    const shopLabel = (shop: KeetaShopTO): string =>
        t("sync.shopOption", {
            name: shop.name ?? t("status.shops.unnamed"),
            id: shop.shopId,
            branch: linkedBranchName(sync.branches, shop.branchId, i18n.language) ?? t("status.shops.notMapped"),
        });
    const hasTarget = sync.shop !== null || sync.branchId !== null;

    return (
        <>
            <KeetaCard title={t("sync.title")} subtitle={t("sync.hint")} testId="keeta-sync-panel" sectionKey="sync">
                {sync.shop === null && (
                    <Alert severity="info" sx={{ mb: 1.5 }} data-testid="keeta-sync-no-shop">
                        {t("sync.noShop")}
                    </Alert>
                )}

                {sync.syncShops.length > 1 && (
                    <TextField
                        select
                        size="small"
                        label={t("sync.shop")}
                        value={sync.shop?.shopId ?? ""}
                        onChange={event => sync.selectShop(Number(event.target.value))}
                        disabled={working}
                        SelectProps={{ MenuProps: roundedMenuProps() }}
                        sx={{ minWidth: 280, mb: 1.5, ...ROUNDED_FIELD_SX }}
                        data-testid="keeta-sync-shop"
                    >
                        {sync.syncShops.map(shop => (
                            <MenuItem key={shop.shopId} value={shop.shopId}>{shopLabel(shop)}</MenuItem>
                        ))}
                    </TextField>
                )}
                {sync.syncShops.length === 1 && sync.shop !== null && (
                    <Typography variant="body2" sx={{ mb: 1.5 }} data-testid="keeta-sync-target">
                        {t("sync.sendingTo", { shop: shopLabel(sync.shop) })}
                    </Typography>
                )}
                {sync.shop === null && sync.branches.length > 0 && (
                    <TextField
                        select
                        size="small"
                        label={t("sync.branch")}
                        value={sync.branchId ?? ""}
                        onChange={event => sync.selectBranch(event.target.value)}
                        disabled={working}
                        SelectProps={{ MenuProps: roundedMenuProps() }}
                        sx={{ minWidth: 280, mb: 1.5, ...ROUNDED_FIELD_SX }}
                        data-testid="keeta-sync-branch"
                    >
                        {sync.branches.map(branch => (
                            <MenuItem key={branch.id} value={String(branch.id)}>
                                {branchDisplayName(branch, i18n.language)}
                            </MenuItem>
                        ))}
                    </TextField>
                )}

                <Box>
                    <Button
                        variant="contained"
                        disableElevation
                        disabled={working || sync.phase === "review" || !hasTarget}
                        onClick={() => void sync.startSync()}
                        startIcon={sync.phase === "checking" ? <CircularProgress size={16} color="inherit" /> : undefined}
                        sx={KEETA_PRIMARY_BUTTON_SX}
                        data-testid="keeta-sync-start"
                    >
                        {sync.canSendLive ? t("sync.start") : t("sync.check")}
                    </Button>
                </Box>

                <Box sx={{ display: "grid", gap: 1, mt: sync.error || sync.refusal || sync.liveResult ? 1.5 : 0 }}>
                    {sync.error && <Alert severity="error" data-testid="keeta-sync-error">{sync.error}</Alert>}
                    {sync.refusal && (
                        <KeetaOutcomeNotice
                            outcome={sync.refusal.outcome}
                            issues={issueLines(sync.refusal.errors)}
                            testId="keeta-sync-refusal"
                        />
                    )}
                    {sync.liveResult && <LiveResult result={sync.liveResult} />}
                </Box>
            </KeetaCard>

            <KeetaSyncHistory
                entries={sync.history}
                loading={sync.historyLoading}
                error={sync.historyError}
                showShop={sync.shop === null}
                onReload={() => void sync.reloadHistory()}
            />

            <ResponsiveSheet
                open={sync.report !== null}
                onClose={sync.cancelReview}
                title={t("sync.review.title")}
                maxWidth={560}
                testId="keeta-sync-review"
            >
                {sync.report && (
                    <ReviewBody
                        report={sync.report}
                        canSendLive={sync.canSendLive}
                        sending={sync.phase === "sending"}
                        onCancel={sync.cancelReview}
                        onSend={() => void sync.confirmSend()}
                    />
                )}
            </ResponsiveSheet>
        </>
    );
}

function LiveResult({ result }: { result: KeetaSyncReportTO }): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return (
        <KeetaOutcomeNotice
            outcome={result.outcome}
            detail={result.outcome === "SUBMITTED" && result.taskId !== null ? t("sync.submittedDetail", { taskId: result.taskId }) : undefined}
            issues={issueLines(result.errors)}
            testId="keeta-sync-live-result"
        />
    );
}

interface ReviewBodyProps {
    report: KeetaSyncReportTO;
    canSendLive: boolean;
    sending: boolean;
    onCancel: () => void;
    onSend: () => void;
}

function ReviewBody({ report, canSendLive, sending, onCancel, onSend }: ReviewBodyProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { counts } = report;
    const sendBlockedReason = !report.valid
        ? t("sync.review.fixErrors")
        : !canSendLive ? t("sync.review.needsShop") : null;

    return (
        <>
            <Alert severity={report.valid ? "success" : "error"} sx={{ mb: 2 }} data-testid="keeta-sync-verdict">
                {report.valid ? t("sync.review.valid") : t("sync.review.invalid", { total: report.errors.length })}
            </Alert>

            {counts && (
                <Box sx={{ mb: 2 }} data-testid="keeta-sync-counts">
                    <KeetaFactGrid>
                        {COUNT_KEYS.map(key => (
                            <KeetaFact key={key} label={t(`sync.counts.${key}`)} testId={`keeta-sync-count-${key}`}>
                                {counts[key]}
                            </KeetaFact>
                        ))}
                    </KeetaFactGrid>
                </Box>
            )}

            {report.errors.length > 0 && (
                <Box sx={{ mb: 1.5 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: "0.9rem" }}>
                        {t("sync.review.errors", { total: report.errors.length })}
                    </Typography>
                    <KeetaIssueList issues={issueLines(report.errors)} testId="keeta-sync-errors" />
                </Box>
            )}
            {report.warnings.length > 0 && (
                <Box sx={{ mb: 1.5 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: "0.9rem" }}>
                        {t("sync.review.warnings", { total: report.warnings.length })}
                    </Typography>
                    <KeetaIssueList issues={issueLines(report.warnings)} testId="keeta-sync-warnings" />
                </Box>
            )}

            {sendBlockedReason && (
                <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED, mt: 1 }} data-testid="keeta-sync-blocked">
                    {sendBlockedReason}
                </Typography>
            )}
            <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 2.5 }}>
                <Button onClick={onCancel} disabled={sending} sx={KEETA_PILL_BUTTON_SX} data-testid="keeta-sync-cancel">
                    {t("common.cancel")}
                </Button>
                <Button
                    variant="contained"
                    disableElevation
                    disabled={!report.valid || !canSendLive || sending}
                    onClick={onSend}
                    startIcon={sending ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={KEETA_PRIMARY_BUTTON_SX}
                    data-testid="keeta-sync-send"
                >
                    {t("sync.review.send")}
                </Button>
            </Box>
        </>
    );
}
