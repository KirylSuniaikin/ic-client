import * as React from "react";
import { Alert, Box, Button, Chip, CircularProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { useKeetaHours } from "../../hooks/useKeetaHours";
import type { KeetaHoursIssueTO, KeetaHoursResultTO, KeetaStoreStateTO, KeetaStoreStatusTO, KeetaWeekHours } from "../../types";
import { WEEK_DAYS, formatPeriods, formatStamp } from "../../utils/keetaFormat";
import { KeetaCard, KeetaFact, KeetaFactGrid } from "../KeetaCard";
import { KeetaIssueList } from "../KeetaIssueList";
import type { KeetaIssueLine } from "../KeetaIssueList";
import { KeetaOutcomeNotice } from "../KeetaOutcomeNotice";
import { KEETA_HAIRLINE, KEETA_PILL_BUTTON_SX, KEETA_PRIMARY_BUTTON_SX, KEETA_TEXT, KEETA_TEXT_MUTED } from "../keetaStyles";

interface KeetaHoursCardProps {
    store: KeetaStoreStatusTO;
    /** Called after Keeta accepted a pushed week, so the status (and this card's summary) reloads. */
    onPushed: () => void;
}

function issueLines(issues: KeetaHoursIssueTO[] | undefined): KeetaIssueLine[] {
    return (issues ?? []).map(issue => ({ code: issue.code, where: issue.day, message: issue.message }));
}

/** The one-line answer to "can customers order from this shop right now?". */
function storeHeadlineKey(state: KeetaStoreStateTO): string {
    if (state.keetaOpen === null) return "status.store.headline.unknown";
    if (state.pausedByUs) return "status.store.headline.pausedByUs";
    if (state.platformOverride) return "status.store.headline.platformOverride";
    return state.keetaOpen ? "status.store.headline.open" : "status.store.headline.closed";
}

export function KeetaHoursCard({ store, onPushed }: KeetaHoursCardProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { state, hours } = store;
    const none = t("common.none");
    const keeta = useKeetaHours(state.shopId, onPushed);
    const busy = keeta.working !== null;

    return (
        <KeetaCard
            title={t("status.store.title", { name: state.shopName ?? t("status.shops.shopId", { id: state.shopId }) })}
            testId={`keeta-store-${state.shopId}`}
            actions={
                <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                    <Button
                        variant="outlined"
                        size="small"
                        disabled={busy}
                        onClick={() => void keeta.compare()}
                        startIcon={keeta.working === "compare" ? <CircularProgress size={14} /> : undefined}
                        sx={KEETA_PILL_BUTTON_SX}
                        data-testid={`keeta-hours-compare-${state.shopId}`}
                    >
                        {t("status.hours.compare")}
                    </Button>
                    <Button
                        variant="contained"
                        disableElevation
                        size="small"
                        disabled={busy}
                        onClick={() => void keeta.startPush()}
                        startIcon={keeta.working === "preview" ? <CircularProgress size={14} color="inherit" /> : undefined}
                        sx={KEETA_PRIMARY_BUTTON_SX}
                        data-testid={`keeta-hours-push-${state.shopId}`}
                    >
                        {t("status.hours.push")}
                    </Button>
                </Box>
            }
        >
            <Typography sx={{ fontWeight: 700, color: KEETA_TEXT, mb: 1 }} data-testid={`keeta-store-headline-${state.shopId}`}>
                {t(storeHeadlineKey(state))}
            </Typography>
            <KeetaFactGrid>
                <KeetaFact label={t("status.store.pausedByUs")}>
                    {state.pausedByUs
                        ? t("status.store.pausedBy", { who: state.pausedBy ?? none, at: formatStamp(state.pausedAt) ?? none })
                        : t("common.no")}
                </KeetaFact>
                <KeetaFact label={t("status.store.platformOverrideLabel")}>
                    {state.platformOverride ? t("common.yes") : t("common.no")}
                </KeetaFact>
                <KeetaFact label={t("status.store.keetaStatus")}>
                    {state.keetaStatus === null ? none : t(`status.keetaStatuses.${state.keetaStatus}`, { defaultValue: String(state.keetaStatus) })}
                </KeetaFact>
                <KeetaFact label={t("status.store.delivery")}>
                    {state.deliveryRestStatus === null ? none : t(`status.restStatuses.${state.deliveryRestStatus}`, { defaultValue: String(state.deliveryRestStatus) })}
                </KeetaFact>
                <KeetaFact label={t("status.store.pickup")}>
                    {state.pickupRestStatus === null ? none : t(`status.restStatuses.${state.pickupRestStatus}`, { defaultValue: String(state.pickupRestStatus) })}
                </KeetaFact>
                <KeetaFact label={t("status.store.learned")}>
                    {state.keetaStateSource ? t(`status.stateSources.${state.keetaStateSource}`) : none}
                    {state.keetaStateAt ? ` · ${formatStamp(state.keetaStateAt)}` : ""}
                </KeetaFact>
            </KeetaFactGrid>

            <Typography sx={{ fontWeight: 700, color: KEETA_TEXT, mt: 2, mb: 1 }}>{t("status.hours.title")}</Typography>
            <KeetaFactGrid>
                <KeetaFact label={t("status.hours.comparison")} testId={`keeta-hours-summary-${state.shopId}`}>
                    {hours === null || hours.matches === null
                        ? t("status.hours.notCompared")
                        : hours.matches ? t("status.hours.matchesShort") : t("status.hours.differsShort")}
                </KeetaFact>
                <KeetaFact label={t("status.hours.keetaHoursAt")}>{formatStamp(hours?.keetaHoursAt) ?? none}</KeetaFact>
                <KeetaFact label={t("status.hours.checkedAt")}>{formatStamp(hours?.checkedAt) ?? none}</KeetaFact>
                <KeetaFact label={t("status.hours.lastPushAt")}>{formatStamp(hours?.lastPushAt) ?? none}</KeetaFact>
            </KeetaFactGrid>

            <Box sx={{ display: "grid", gap: 1, mt: 1.5 }}>
                {keeta.error && (
                    <Alert severity="error" data-testid={`keeta-hours-error-${state.shopId}`}>{keeta.error}</Alert>
                )}
                {keeta.comparison && <ComparisonResult result={keeta.comparison} shopId={state.shopId} />}
                {keeta.pushResult && <PushResult result={keeta.pushResult} shopId={state.shopId} />}
            </Box>

            <ResponsiveSheet
                open={keeta.preview !== null}
                onClose={keeta.cancelPush}
                title={t("status.hours.previewTitle")}
                subtitle={state.shopName ?? undefined}
                maxWidth={520}
                testId={`keeta-hours-preview-${state.shopId}`}
            >
                {keeta.preview && (
                    <>
                        <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED, mb: 1.5 }}>
                            {t("status.hours.previewHint")}
                        </Typography>
                        <WeekTable ours={keeta.preview.payload} />
                        <KeetaIssueList issues={issueLines(keeta.preview.warnings)} testId="keeta-hours-preview-warnings" />
                        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 2.5 }}>
                            <Button onClick={keeta.cancelPush} disabled={keeta.working === "push"} sx={KEETA_PILL_BUTTON_SX}>
                                {t("common.cancel")}
                            </Button>
                            <Button
                                variant="contained"
                                disableElevation
                                disabled={keeta.working === "push"}
                                onClick={() => void keeta.confirmPush()}
                                startIcon={keeta.working === "push" ? <CircularProgress size={14} color="inherit" /> : undefined}
                                sx={KEETA_PRIMARY_BUTTON_SX}
                                data-testid={`keeta-hours-confirm-${state.shopId}`}
                            >
                                {t("status.hours.confirmPush")}
                            </Button>
                        </Box>
                    </>
                )}
            </ResponsiveSheet>
        </KeetaCard>
    );
}

function ComparisonResult({ result, shopId }: { result: KeetaHoursResultTO; shopId: number }): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");

    if (result.outcome !== "COMPARED") {
        return (
            <KeetaOutcomeNotice
                outcome={result.outcome}
                keetaCode={result.keetaCode}
                keetaMessage={result.keetaMessage}
                issues={issueLines(result.errors)}
                testId={`keeta-hours-comparison-${shopId}`}
            />
        );
    }

    if (result.matches === undefined || result.matches === null) {
        return (
            <Alert severity="warning" data-testid={`keeta-hours-comparison-${shopId}`}>
                {t("status.hours.unusable")}
                <KeetaIssueList issues={issueLines(result.errors)} />
            </Alert>
        );
    }

    return (
        <Box data-testid={`keeta-hours-comparison-${shopId}`} sx={{ display: "grid", gap: 1 }}>
            <Alert severity={result.matches ? "success" : "warning"}>
                {result.matches ? t("status.hours.matches") : t("status.hours.differs")}
            </Alert>
            {!result.matches && (
                <WeekTable ours={result.payload} keeta={result.keetaHours} differing={result.differingDays ?? []} />
            )}
            <KeetaIssueList issues={issueLines(result.warnings)} />
        </Box>
    );
}

function PushResult({ result, shopId }: { result: KeetaHoursResultTO; shopId: number }): React.JSX.Element {
    return (
        <KeetaOutcomeNotice
            outcome={result.outcome}
            keetaCode={result.keetaCode}
            keetaMessage={result.keetaMessage}
            issues={[...issueLines(result.errors), ...issueLines(result.warnings)]}
            testId={`keeta-hours-push-result-${shopId}`}
        />
    );
}

interface WeekTableProps {
    ours?: KeetaWeekHours;
    /** When given, a Keeta column is shown and the `differing` days are marked. */
    keeta?: KeetaWeekHours;
    differing?: string[];
}

function WeekTable({ ours, keeta, differing = [] }: WeekTableProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const periodsText = (week: KeetaWeekHours | undefined, day: string): string => {
        // A day Keeta did not send is unknown, which is not the same as closed.
        if (week === undefined || week[day] === undefined) return t("common.none");
        return formatPeriods(week[day]) ?? t("status.hours.closed");
    };

    return (
        <Box
            component="table"
            data-testid="keeta-week-table"
            sx={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}
        >
            <thead>
                <tr>
                    <Box component="th" sx={{ textAlign: "left", py: 0.5, color: KEETA_TEXT_MUTED, fontWeight: 600 }}>
                        {t("status.hours.day")}
                    </Box>
                    <Box component="th" sx={{ textAlign: "left", py: 0.5, color: KEETA_TEXT_MUTED, fontWeight: 600 }}>
                        {t("status.hours.ours")}
                    </Box>
                    {keeta && (
                        <Box component="th" sx={{ textAlign: "left", py: 0.5, color: KEETA_TEXT_MUTED, fontWeight: 600 }}>
                            {t("status.hours.keeta")}
                        </Box>
                    )}
                </tr>
            </thead>
            <tbody>
                {WEEK_DAYS.map(day => {
                    const differs = differing.includes(day);
                    return (
                        <Box
                            component="tr"
                            key={day}
                            data-testid={`keeta-week-row-${day}`}
                            data-differs={differs ? "true" : "false"}
                            sx={{ borderTop: `1px solid ${KEETA_HAIRLINE}`, bgcolor: differs ? "#fff4e5" : "transparent" }}
                        >
                            <Box component="td" sx={{ py: 0.75, pr: 1, fontWeight: 600, color: KEETA_TEXT }}>
                                {t(`days.${day}`)}
                                {differs && <Chip size="small" color="warning" label={t("status.hours.differsChip")} sx={{ ml: 1 }} />}
                            </Box>
                            <Box component="td" sx={{ py: 0.75, pr: 1 }}>{periodsText(ours, day)}</Box>
                            {keeta && <Box component="td" sx={{ py: 0.75 }}>{periodsText(keeta, day)}</Box>}
                        </Box>
                    );
                })}
            </tbody>
        </Box>
    );
}
