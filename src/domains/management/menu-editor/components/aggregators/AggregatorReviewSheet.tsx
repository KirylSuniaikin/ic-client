import * as React from "react";
import { Alert, Box, Button, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_PILL_BUTTON_SX, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { KeetaFact, KeetaFactGrid } from "../../../keeta/components/KeetaCard";
import { KeetaIssueList } from "../../../keeta/components/KeetaIssueList";
import type { KeetaSyncReportTO } from "../../../keeta/types";
import { SYNC_COUNT_KEYS, menuIssueLines } from "../../utils/aggregators";

interface AggregatorReviewSheetProps {
    open: boolean;
    /** What the owner calls the store, for the title. */
    shopLabel: string;
    /** The DRY_RUN to read; null while there is none. */
    report: KeetaSyncReportTO | null;
    onClose: () => void;
}

/** What Keeta's dry run found in the menu as it is now: the verdict, the counts, the errors and the warnings. It sends nothing. */
export function AggregatorReviewSheet({ open, shopLabel, report, onClose }: AggregatorReviewSheetProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");

    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={t("aggregators.review.title", { shop: shopLabel })}
            maxWidth={560}
            testId="menu-aggregators-review"
        >
            {report !== null && <ReviewBody report={report} onClose={onClose} />}
        </ResponsiveSheet>
    );
}

function ReviewBody({ report, onClose }: { report: KeetaSyncReportTO; onClose: () => void }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    // Keeta's vocabulary (its review wording and counts) lives in the keetaAdmin namespace.
    const { t: tKeeta } = useTranslation("keetaAdmin");
    const { counts } = report;

    return (
        <>
            <Alert severity={report.valid ? "success" : "error"} sx={{ mb: 2 }} data-testid="menu-aggregators-verdict">
                {report.valid ? tKeeta("sync.review.valid") : tKeeta("sync.review.invalid", { total: report.errors.length })}
            </Alert>

            {counts !== null && (
                <Box sx={{ mb: 2 }} data-testid="menu-aggregators-counts">
                    <KeetaFactGrid>
                        {SYNC_COUNT_KEYS.map(key => (
                            <KeetaFact key={key} label={tKeeta(`sync.counts.${key}`)} testId={`menu-aggregators-count-${key}`}>
                                {counts[key]}
                            </KeetaFact>
                        ))}
                    </KeetaFactGrid>
                </Box>
            )}

            {report.errors.length > 0 && (
                <Box sx={{ mb: 1.5 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: "0.9rem" }}>
                        {tKeeta("sync.review.errors", { total: report.errors.length })}
                    </Typography>
                    <KeetaIssueList issues={menuIssueLines(report.errors)} testId="menu-aggregators-errors" />
                </Box>
            )}
            {report.warnings.length > 0 && (
                <Box sx={{ mb: 1.5 }}>
                    <Typography sx={{ fontWeight: 700, fontSize: "0.9rem" }}>
                        {tKeeta("sync.review.warnings", { total: report.warnings.length })}
                    </Typography>
                    <KeetaIssueList issues={menuIssueLines(report.warnings)} testId="menu-aggregators-warnings" />
                </Box>
            )}

            {!report.valid && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, mt: 1 }} data-testid="menu-aggregators-fix">
                    {tKeeta("sync.review.fixErrors")}
                </Typography>
            )}
            <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 2.5 }}>
                <Button onClick={onClose} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-aggregators-review-close">
                    {t("common.close")}
                </Button>
            </Box>
        </>
    );
}
