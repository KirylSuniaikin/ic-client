import * as React from "react";
import { useId, useMemo, useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, CircularProgress, Typography } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { useTranslation } from "react-i18next";
import { FoldableCard } from "../../../_shared/components/FoldableCard";
import { ADMIN_HAIRLINE, ADMIN_PAGE_BG, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { formatBd } from "../../../statistics/components/business/businessFormat";
import { useIngredientStore } from "../../context/IngredientStoreContext";
import type { UseCostPreviewResult } from "../../hooks/useCostPreview";
import type { CostLineTO, CostPreviewSizeTO, CostWarningTO, ItemSize } from "../../types";
import { formatAmount, formatPercent, formatUnitCost, isNegative } from "../../utils/costFormat";
import { costWarningLabelKey, linksToIngredient, sizeLabelKey, unitLabelKey } from "../../utils/menuLabels";
import type { SizeKey } from "../../utils/menuRules";
import { isAboveTarget, isFoodCostAboveLimit } from "../../../../../shared/utils/costFlags";
import { WARNING_TEXT } from "../menuFieldSx";
import { CostSourceChip } from "../ingredients/IngredientSheet";

/** A size of the item being edited: the key its figures are filed under and the size it stands for. */
interface CostSize {
    key: SizeKey;
    size: ItemSize;
}

interface CostPanelProps {
    sizes: readonly CostSize[];
    /** The category has a recipe: a combo's cost comes from the items the customer picks, not from here. */
    hasRecipe: boolean;
    preview: UseCostPreviewResult;
    /** Absent: warnings offer no way into an ingredient (a manager cannot edit them). */
    onOpenIngredient?: (componentId: number) => void;
}

interface CostStripProps {
    sizes: readonly CostSize[];
    preview: UseCostPreviewResult;
}

// What the panel draws in red: a loss, a food cost at our own price above the limit and an ingredient bought
// above its target price. The Keeta food cost is never called good or bad.
const NEGATIVE_COLOR = "error.main";

/** The unit of a cost line as the owner reads it ("g"); the raw text for one the web does not know, nothing for none. */
function unitTextOf(unit: string | null, translate: (key: string) => string): string | null {
    if (unit === null) return null;
    const key = unitLabelKey(unit);
    return key === null ? unit : translate(key);
}

function warningId(warning: CostWarningTO): string {
    return `${warning.code}|${warning.componentId ?? ""}|${warning.message}`;
}

/** The warnings of every size, each one once: the same missing cost is raised by every size that uses the ingredient. */
function uniqueWarnings(entries: readonly CostPreviewSizeTO[]): CostWarningTO[] {
    const seen = new Set<string>();
    const unique: CostWarningTO[] = [];
    for (const entry of entries) {
        for (const warning of entry.summary.warnings) {
            const id = warningId(warning);
            if (seen.has(id)) continue;
            seen.add(id);
            unique.push(warning);
        }
    }
    return unique;
}

interface FigureProps {
    label: string;
    value: string;
    testId: string;
    /** Set on a margin: red only when it is a loss. */
    negative?: boolean;
    /** Set on our food cost: red only above the limit. */
    overLimit?: boolean;
    /** Beside the label (the "Incomplete" chip). */
    flag?: React.ReactNode;
}

/** One line of a size's figures: what it is on the left, the number on the right. */
function Figure({ label, value, testId, negative, overLimit, flag }: FigureProps): React.JSX.Element {
    const red = negative === true || overLimit === true;
    return (
        <>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 0 }}>
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                    {label}
                </Typography>
                {flag}
            </Box>
            <Typography
                variant="body2"
                data-testid={testId}
                data-negative={negative === true ? "true" : undefined}
                data-over-limit={overLimit === true ? "true" : undefined}
                sx={{ fontWeight: 700, textAlign: "right", color: red ? NEGATIVE_COLOR : ADMIN_TEXT, fontVariantNumeric: "tabular-nums" }}
            >
                {value}
            </Typography>
        </>
    );
}

interface CostLinesProps {
    sizeKey: SizeKey;
    lines: readonly CostLineTO[];
}

/** The ingredients behind a size's cost: how much of each, what a unit of it costs and where that cost comes from. */
function CostLines({ sizeKey, lines }: CostLinesProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <Box sx={{ mt: 0.5 }}>
            {lines.map(line => {
                const unit = unitTextOf(line.unit, key => t(key));
                const aboveTarget = isAboveTarget(line.unitCost, line.targetUnitCost);
                return (
                    <Box
                        key={line.componentId}
                        data-testid={`menu-cost-${sizeKey}-line-${line.componentId}`}
                        data-above-target={aboveTarget ? "true" : undefined}
                        sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", columnGap: 1, alignItems: "center", py: 0.75, borderTop: `1px solid ${ADMIN_HAIRLINE}` }}
                    >
                        <Typography variant="body2" sx={{ fontWeight: 600, color: aboveTarget ? NEGATIVE_COLOR : ADMIN_TEXT, wordBreak: "break-word" }}>
                            {line.componentName}
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, color: ADMIN_TEXT, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                            {formatBd(line.lineCost)}
                        </Typography>
                        {/* One text node, amount and unit cost together: above target the whole line reads red. */}
                        <Typography variant="caption" sx={{ color: aboveTarget ? NEGATIVE_COLOR : ADMIN_TEXT_MUTED, fontWeight: aboveTarget ? 700 : undefined }}>
                            {unit === null ? formatAmount(line.amount) : `${formatAmount(line.amount)} ${unit}`}
                            {" · "}
                            {unit === null ? t("cost.unitCostNoUnit", { cost: formatUnitCost(line.unitCost) }) : t("cost.unitCost", { cost: formatUnitCost(line.unitCost), unit })}
                        </Typography>
                        <CostSourceChip source={line.costSource} testId={`menu-cost-${sizeKey}-line-${line.componentId}-source`} />
                    </Box>
                );
            })}
        </Box>
    );
}

interface SizeCostProps {
    size: CostSize;
    /** What the server worked out for this size; undefined when the size has no ingredients yet. */
    entry: CostPreviewSizeTO | undefined;
}

function SizeCost({ size, entry }: SizeCostProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const [showLines, setShowLines] = useState(false);
    const { key } = size;

    return (
        <Box data-testid={`menu-cost-size-${key}`} sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.25 }}>
            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, mb: 0.5 }}>{t(sizeLabelKey(size.size))}</Typography>
            {entry === undefined ? (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                    {t("cost.sizeEmpty")}
                </Typography>
            ) : (
                <>
                    <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", columnGap: 1, rowGap: 0.25 }}>
                        <Figure
                            label={t("cost.total")}
                            value={formatBd(entry.summary.totalCost)}
                            testId={`menu-cost-${key}-total`}
                            flag={
                                entry.summary.complete ? undefined : (
                                    <Chip size="small" color="warning" label={t("cost.incomplete")} data-testid={`menu-cost-${key}-incomplete`} />
                                )
                            }
                        />
                        <Figure label={t("cost.price")} value={formatBd(entry.summary.price)} testId={`menu-cost-${key}-price`} />
                        <Figure
                            label={t("cost.margin")}
                            value={formatBd(entry.summary.margin)}
                            testId={`menu-cost-${key}-margin`}
                            negative={isNegative(entry.summary.margin)}
                        />
                        <Figure
                            label={t("cost.foodCost")}
                            value={formatPercent(entry.summary.foodCostPercent)}
                            testId={`menu-cost-${key}-food-cost`}
                            overLimit={isFoodCostAboveLimit(entry.summary.foodCostPercent)}
                        />
                        <Figure label={t("cost.keetaPrice")} value={formatBd(entry.summary.keetaPrice)} testId={`menu-cost-${key}-keeta-price`} />
                        <Figure
                            label={t("cost.keetaMargin")}
                            value={formatBd(entry.summary.keetaMargin)}
                            testId={`menu-cost-${key}-keeta-margin`}
                            negative={isNegative(entry.summary.keetaMargin)}
                        />
                        <Figure
                            label={t("cost.keetaFoodCost")}
                            value={formatPercent(entry.summary.keetaFoodCostPercent)}
                            testId={`menu-cost-${key}-keeta-food-cost`}
                        />
                    </Box>
                    <Button
                        size="small"
                        onClick={() => setShowLines(open => !open)}
                        aria-expanded={showLines}
                        endIcon={<ExpandMoreRoundedIcon sx={{ transform: showLines ? "rotate(180deg)" : "none", transition: "transform 150ms" }} />}
                        sx={{ textTransform: "none", mt: 0.5, ml: -1 }}
                        data-testid={`menu-cost-${key}-lines-toggle`}
                    >
                        {t("cost.showLines", { total: entry.lines.length })}
                    </Button>
                    {showLines && <CostLines sizeKey={key} lines={entry.lines} />}
                </>
            )}
        </Box>
    );
}

interface CostWarningsProps {
    warnings: readonly CostWarningTO[];
    onOpenIngredient?: (componentId: number) => void;
}

/** What the server could not cost properly. A fault of the ingredient itself offers to open its sheet. */
function CostWarnings({ warnings, onOpenIngredient }: CostWarningsProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { ingredients } = useIngredientStore();

    return (
        <Alert severity="warning" sx={{ mt: 1.5 }} data-testid="menu-cost-warnings">
            {warnings.map((warning, index) => {
                // The ingredient is the store's, so a warning about one that is not there (not loaded, or deleted) names and links nothing.
                const ingredient = warning.componentId === null ? undefined : ingredients.find(known => known.id === warning.componentId);
                const labelKey = costWarningLabelKey(warning.code);
                let text = warning.message;
                if (labelKey !== null) {
                    text = ingredient === undefined ? t(labelKey) : t("cost.warningFor", { warning: t(labelKey), ingredient: ingredient.name });
                }
                return (
                    // The server may repeat a message for another ingredient, so the position settles the key.
                    <Box key={`${index}-${warningId(warning)}`} data-testid={`menu-cost-warning-${index}`} sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 1 }}>
                        <Typography variant="body2">{text}</Typography>
                        {onOpenIngredient !== undefined && ingredient !== undefined && linksToIngredient(warning.code) && (
                            <Button
                                size="small"
                                color="inherit"
                                onClick={() => onOpenIngredient(ingredient.id)}
                                sx={{ textTransform: "none", textDecoration: "underline" }}
                                data-testid={`menu-cost-warning-${index}-open`}
                            >
                                {t("cost.openIngredient")}
                            </Button>
                        )}
                    </Box>
                );
            })}
        </Alert>
    );
}

interface CostErrorProps {
    preview: UseCostPreviewResult;
}

/** The cost could not be worked out, with a way to ask again; nothing while all is well. */
function CostError({ preview }: CostErrorProps): React.JSX.Element | null {
    const { t } = useTranslation("menuAdmin");
    if (preview.error === null) return null;
    return (
        <Alert
            severity="error"
            sx={{ mb: 1.5 }}
            data-testid="menu-cost-error"
            action={
                <Button color="inherit" size="small" onClick={preview.retry} data-testid="menu-cost-retry">
                    {t("common.retry")}
                </Button>
            }
        >
            {t("cost.loadFailed", { error: preview.error })}
        </Alert>
    );
}

function entriesByKey(entries: readonly CostPreviewSizeTO[] | undefined): Map<string, CostPreviewSizeTO> {
    return new Map((entries ?? []).map((entry): [string, CostPreviewSizeTO] => [entry.key, entry]));
}

/**
 * What the item costs to make, size by size, against both prices: the live answer of the cost preview. The last
 * figures stay on screen, dimmed, while the next ones are worked out. A loss, a food cost above the limit and an
 * ingredient bought above its target are drawn in red.
 */
export function CostPanel({ sizes, hasRecipe, preview, onOpenIngredient }: CostPanelProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { result, loading, error } = preview;
    const entries = useMemo(() => entriesByKey(result?.sizes), [result]);
    const warnings = useMemo(() => uniqueWarnings(result?.sizes ?? []), [result]);

    if (!hasRecipe) {
        return (
            <FoldableCard title={t("cost.title")} testId="menu-cost">
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-cost-no-recipe">
                    {t("cost.noRecipe")}
                </Typography>
            </FoldableCard>
        );
    }

    return (
        <FoldableCard title={t("cost.title")} testId="menu-cost">
            <CostError preview={preview} />
            {result === null && loading && <CircularProgress size={22} data-testid="menu-cost-loading" />}
            {result === null && !loading && error === null && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-cost-empty">
                    {t("cost.empty")}
                </Typography>
            )}
            {result !== null && (
                <Box aria-busy={loading} sx={{ opacity: loading ? 0.5 : 1, transition: "opacity 150ms" }}>
                    <Box sx={{ display: "grid", gap: 1 }}>
                        {sizes.map(size => (
                            <SizeCost key={size.key} size={size} entry={entries.get(size.key)} />
                        ))}
                    </Box>
                    {warnings.length > 0 && <CostWarnings warnings={warnings} onOpenIngredient={onOpenIngredient} />}
                </Box>
            )}
        </FoldableCard>
    );
}

/**
 * The phone's compact cost: the food cost of each size in one line above the footer, where the full panel is
 * far down the page. Shown below `md` only, where the editor is a single column. A size above the food-cost limit
 * is red here too.
 */
export function CostStrip({ sizes, preview }: CostStripProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const entries = useMemo(() => entriesByKey(preview.result?.sizes), [preview.result]);

    return (
        <Box
            data-testid="menu-cost-strip"
            role="group"
            aria-label={t("cost.foodCost")}
            aria-busy={preview.loading}
            sx={{
                display: { xs: "flex", md: "none" },
                justifyContent: "center",
                flexWrap: "wrap",
                columnGap: 2.5,
                px: 1.5,
                py: 0.75,
                bgcolor: ADMIN_PAGE_BG,
                borderTop: `1px solid ${ADMIN_HAIRLINE}`,
                opacity: preview.loading ? 0.5 : 1,
                transition: "opacity 150ms",
            }}
        >
            {sizes.map(size => {
                const foodCost = entries.get(size.key)?.summary.foodCostPercent;
                const overLimit = isFoodCostAboveLimit(foodCost);
                return (
                    <Typography
                        key={size.key}
                        variant="body2"
                        sx={{ fontWeight: 600, color: overLimit ? NEGATIVE_COLOR : ADMIN_TEXT }}
                        data-testid={`menu-cost-strip-${size.key}`}
                        data-over-limit={overLimit ? "true" : undefined}
                    >
                        {`${t(sizeLabelKey(size.size))} ${formatPercent(foodCost)}`}
                    </Typography>
                );
            })}
        </Box>
    );
}

interface CostProblemsProps {
    preview: UseCostPreviewResult;
    onOpenIngredient?: (componentId: number) => void;
}

/** What stands in the way of a trustworthy cost, for the screens that fold the figures: it is never folded. */
export function CostProblems({ preview, onOpenIngredient }: CostProblemsProps): React.JSX.Element {
    const warnings = useMemo(() => uniqueWarnings(preview.result?.sizes ?? []), [preview.result]);
    return (
        <>
            <CostError preview={preview} />
            {warnings.length > 0 && <CostWarnings warnings={warnings} onOpenIngredient={onOpenIngredient} />}
        </>
    );
}

interface CostLineProps extends CostStripProps {
    /** Beside the line: Save and what goes with it. They stay put while the detail opens above. */
    children: React.ReactNode;
}

/**
 * The cost of each size in one line beside the footer's buttons. Pressing it opens the full figures above the line: the
 * margins, the food cost and the lines behind each size.
 */
export function CostLine({ sizes, preview, children }: CostLineProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const detailId = useId();
    const [open, setOpen] = useState(false);
    const { result, loading, error } = preview;
    const entries = useMemo(() => entriesByKey(result?.sizes), [result]);
    const flagged = error !== null || (result?.sizes ?? []).some(entry => !entry.summary.complete || entry.summary.warnings.length > 0);

    return (
        <>
            {/* Always there, so the line's aria-controls resolves. */}
            <Box id={detailId} hidden={!open} data-testid="menu-cost-details" sx={{ maxHeight: "50vh", overflowY: "auto", mb: 1 }}>
                {open && result === null && (
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-cost-empty">
                        {loading || error !== null ? t("common.none") : t("cost.empty")}
                    </Typography>
                )}
                {open && result !== null && (
                    <Box
                        aria-busy={loading}
                        sx={{
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                            alignItems: "start",
                            gap: 1,
                            opacity: loading ? 0.5 : 1,
                            transition: "opacity 150ms",
                        }}
                    >
                        {sizes.map(size => (
                            <SizeCost key={size.key} size={size} entry={entries.get(size.key)} />
                        ))}
                    </Box>
                )}
            </Box>
            <Box sx={{ display: "flex", flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "stretch", sm: "center" }, gap: 1 }}>
                <ButtonBase
                    onClick={() => setOpen(shown => !shown)}
                    aria-expanded={open}
                    aria-controls={detailId}
                    aria-busy={loading}
                    data-testid="menu-cost-line"
                    sx={{
                        flex: { sm: 1 },
                        minWidth: 0,
                        minHeight: 40,
                        justifyContent: "flex-start",
                        columnGap: { xs: 1, sm: 3 },
                        borderRadius: 2,
                        opacity: loading ? 0.5 : 1,
                        transition: "opacity 150ms",
                    }}
                >
                    <Typography component="span" sx={{ fontSize: "0.8125rem", color: ADMIN_TEXT_MUTED, whiteSpace: "nowrap" }}>
                        {t("cost.line")}
                    </Typography>
                    <Box
                        component="span"
                        sx={{ display: "flex", flexWrap: "wrap", flexGrow: { xs: 1, sm: 0 }, justifyContent: "space-around", columnGap: { xs: 1, sm: 3 } }}
                    >
                        {sizes.map(size => {
                            const summary = entries.get(size.key)?.summary;
                            return (
                                <Typography
                                    key={size.key}
                                    component="span"
                                    data-testid={`menu-cost-line-${size.key}`}
                                    sx={{ fontWeight: 700, fontSize: "0.9375rem", color: ADMIN_TEXT, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}
                                >
                                    {size.size !== null && (
                                        <Box component="span" sx={{ fontWeight: 400, color: ADMIN_TEXT_MUTED }}>
                                            {`${t(sizeLabelKey(size.size))} `}
                                        </Box>
                                    )}
                                    {formatBd(summary?.totalCost)}
                                </Typography>
                            );
                        })}
                    </Box>
                    {flagged && <WarningAmberRoundedIcon fontSize="small" titleAccess={t("cost.incomplete")} sx={{ color: WARNING_TEXT }} data-testid="menu-cost-line-flag" />}
                    <ExpandMoreRoundedIcon fontSize="small" sx={{ color: ADMIN_TEXT_MUTED, transform: open ? "none" : "rotate(180deg)", transition: "transform 150ms" }} />
                </ButtonBase>
                {children}
            </Box>
        </>
    );
}
