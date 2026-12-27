import * as React from "react";
import { Alert, Box, Button, Chip, CircularProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_HAIRLINE, ADMIN_PILL_BUTTON_SX, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { KeetaFact, KeetaFactGrid } from "../../../keeta/components/KeetaCard";
import { KeetaOutcomeNotice } from "../../../keeta/components/KeetaOutcomeNotice";
import { formatStamp } from "../../../keeta/utils/keetaFormat";
import type { KeetaLiveMenuCountsTO, KeetaLiveMenuDiffTO, KeetaLiveMenuTO } from "../../types";
import { MenuHint } from "../MenuHint";
import { liveMenuIsSame, liveProductsByCategory, menuIssueLines } from "../../utils/aggregators";

interface KeetaLiveMenuSheetProps {
    open: boolean;
    /** What the owner calls the store, for the title. */
    shopLabel: string;
    report: KeetaLiveMenuTO | null;
    loading: boolean;
    error: string | null;
    onRetry: () => void;
    onClose: () => void;
}

const COUNT_KEYS: readonly (keyof KeetaLiveMenuCountsTO)[] = [
    "keetaCategories",
    "keetaProducts",
    "keetaProductsSoldOut",
    "ourCategories",
    "ourProducts",
    "ourProductsSoldOut",
];

/** What is live on Keeta for one store, and how it differs from the menu our next send would put there. It sends nothing. */
export function KeetaLiveMenuSheet({
    open,
    shopLabel,
    report,
    loading,
    error,
    onRetry,
    onClose,
}: KeetaLiveMenuSheetProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");

    return (
        <ResponsiveSheet open={open} onClose={onClose} title={t("aggregators.live.title", { shop: shopLabel })} maxWidth={720} testId="menu-live">
            {loading && <CircularProgress size={22} data-testid="menu-live-loading" />}
            {!loading && error !== null && (
                <Alert
                    severity="error"
                    data-testid="menu-live-error"
                    action={
                        <Button color="inherit" size="small" onClick={onRetry} data-testid="menu-live-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("aggregators.live.loadFailed", { error })}
                </Alert>
            )}
            {!loading && report !== null && <LiveBody report={report} />}
            <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 2.5 }}>
                <Button onClick={onClose} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-live-close">
                    {t("common.close")}
                </Button>
            </Box>
        </ResponsiveSheet>
    );
}

function LiveBody({ report }: { report: KeetaLiveMenuTO }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    // Keeta's vocabulary (its outcome wording) lives in the keetaAdmin namespace.
    const { counts, diff } = report;

    if (report.outcome !== "FETCHED" || counts === null || diff === null) {
        return <KeetaOutcomeNotice outcome={report.outcome} issues={menuIssueLines(report.errors)} testId="menu-live-refusal" />;
    }

    return (
        <>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 1.5 }}>
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-live-fetched-at">
                    {t("aggregators.live.fetchedAt", { at: formatStamp(report.fetchedAt) ?? t("common.none") })}
                </Typography>
                <MenuHint text={t("aggregators.live.followNote")} label={t("aggregators.live.liveMenu")} testId="menu-live-follow-hint" />
            </Box>
            <Box sx={{ mb: 2 }} data-testid="menu-live-counts">
                <KeetaFactGrid>
                    {COUNT_KEYS.map(key => (
                        <KeetaFact key={key} label={t(`aggregators.live.counts.${key}`)} testId={`menu-live-count-${key}`}>
                            {counts[key]}
                        </KeetaFact>
                    ))}
                </KeetaFactGrid>
            </Box>
            {liveMenuIsSame(diff) ? (
                <Alert severity="success" sx={{ mb: 2 }} data-testid="menu-live-same">
                    {t("aggregators.live.same")}
                </Alert>
            ) : (
                <DiffGroups diff={diff} />
            )}
            <LiveList report={report} />
        </>
    );
}

function price(value: number | null, missing: string): string {
    return value === null ? missing : value.toFixed(3);
}

function nameOrCode(name: string | null, code: string | null, none: string): string {
    return name ?? code ?? none;
}

interface DiffGroupProps {
    group: string;
    lines: string[];
}

function DiffGroup({ group, lines }: DiffGroupProps): React.JSX.Element | null {
    const { t } = useTranslation("menuAdmin");
    if (lines.length === 0) return null;
    return (
        <Box sx={{ mb: 1.5 }} data-testid={`menu-live-group-${group}`}>
            <Typography sx={{ fontWeight: 700, fontSize: "0.9rem" }}>
                {`${t(`aggregators.live.groups.${group}`)} (${lines.length})`}
            </Typography>
            <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                {lines.map((line, index) => (
                    <Typography component="li" variant="body2" key={`${line}-${index}`}>
                        {line}
                    </Typography>
                ))}
            </Box>
        </Box>
    );
}

function DiffGroups({ diff }: { diff: KeetaLiveMenuDiffTO }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const none = t("common.none");
    const missing = t("aggregators.live.missing");
    const saleWord = (onSale: boolean): string => (onSale ? t("aggregators.live.onSale") : t("aggregators.live.soldOut"));

    return (
        <>
            <DiffGroup group="onlyOnKeeta" lines={diff.onlyOnKeeta.map(entry => nameOrCode(entry.name, entry.openItemCode, none))} />
            <DiffGroup group="onlyOurs" lines={diff.onlyOurs.map(entry => nameOrCode(entry.name, entry.openItemCode, none))} />
            <DiffGroup
                group="price"
                lines={diff.priceDifferences.map(entry => {
                    const label = [nameOrCode(entry.name, entry.spuOpenItemCode, none), entry.spec].filter(Boolean).join(" ");
                    const words = t("aggregators.live.priceLine", {
                        keeta: price(entry.keetaPrice, missing),
                        ours: price(entry.ourPrice, missing),
                    });
                    return `${label}: ${words}`;
                })}
            />
            <DiffGroup
                group="name"
                lines={diff.nameDifferences.map(entry =>
                    t("aggregators.live.nameLine", {
                        keeta: entry.keetaName ?? entry.openItemCode,
                        ours: entry.ourName ?? entry.openItemCode,
                        interpolation: { escapeValue: false },
                    })
                )}
            />
            <DiffGroup
                group="status"
                lines={diff.statusDifferences.map(entry => {
                    const words = t("aggregators.live.statusLine", {
                        keeta: saleWord(entry.keetaOnSale),
                        ours: saleWord(entry.ourOnSale),
                    });
                    return `${nameOrCode(entry.name, entry.openItemCode, none)}: ${words}`;
                })}
            />
            <DiffGroup
                group="categoriesOnlyOnKeeta"
                lines={diff.categoriesOnlyOnKeeta.map(entry => nameOrCode(entry.name, entry.openItemCode, none))}
            />
            <DiffGroup
                group="categoriesOnlyOurs"
                lines={diff.categoriesOnlyOurs.map(entry => nameOrCode(entry.name, entry.openItemCode, none))}
            />
        </>
    );
}

function LiveList({ report }: { report: KeetaLiveMenuTO }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const none = t("common.none");
    const missing = t("aggregators.live.missing");
    let productIndex = 0;

    return (
        <Box data-testid="menu-live-list">
            <Typography sx={{ fontWeight: 700, fontSize: "0.9rem", mb: 1 }}>{t("aggregators.live.liveMenu")}</Typography>
            {liveProductsByCategory(report).map((group, index) => (
                <Box key={group.category?.openItemCode ?? `none-${index}`} sx={{ mb: 1.5 }} data-testid={`menu-live-category-${index}`}>
                    <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT_MUTED, fontSize: "0.85rem" }}>
                        {group.category === null
                            ? t("aggregators.live.noCategory")
                            : nameOrCode(group.category.name, group.category.openItemCode, none)}
                    </Typography>
                    {group.products.map(product => (
                        <Box
                            key={`${product.openItemCode ?? "none"}-${productIndex}`}
                            data-testid={`menu-live-product-${productIndex++}`}
                            sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", py: 0.5, borderBottom: `1px solid ${ADMIN_HAIRLINE}` }}
                        >
                            <Typography variant="body2" sx={{ flexGrow: 1, minWidth: 0, wordBreak: "break-word" }}>
                                {`${nameOrCode(product.name, product.openItemCode, none)}${
                                    product.skus.length === 0
                                        ? ""
                                        : `: ${product.skus
                                              .map(sku => `${sku.spec ? `${sku.spec} ` : ""}${price(sku.price, missing)}`)
                                              .join(" · ")}`
                                }`}
                            </Typography>
                            <Chip
                                size="small"
                                color={product.onSale ? "success" : "default"}
                                label={product.onSale ? t("aggregators.live.onSale") : t("aggregators.live.soldOut")}
                            />
                        </Box>
                    ))}
                </Box>
            ))}
        </Box>
    );
}
