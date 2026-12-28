// Assumed: "the same section spacing as OptionSheet" is the 8px (mb: 1) OptionSheet leaves above the first field of a section.
import * as React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { MenuHint } from "../../../menu-editor/components/MenuHint";
import { ADMIN_PILL_BUTTON_SX, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import { describeError } from "../../../_shared/utils/requestText";
import { useMenuNotice } from "../../../menu-editor/context/MenuNoticeContext";
import type { UseKeetaGroupListResult } from "../../hooks/useKeetaGroups";
import type { UseKeetaProductListResult } from "../../hooks/useKeetaProductList";
import type { KeetaGroupSummaryTO, KeetaProductSummaryTO, KeetaProductTO } from "../../types";
import { isProductLinkLocked } from "../../utils/modifierLinks";
import { KEETA_SPEC_MAX_LENGTH, isSpecChanged, specDraftErrors, specDraftFromProduct, toSpecUpdateRequest } from "../../utils/productSpec";
import type { SpecDraft } from "../../utils/productSpec";
import { GroupLinkPicker } from "./GroupLinkPicker";

interface ProductLinksSheetProps {
    open: boolean;
    /** The product to edit, as the list holds it. */
    product: KeetaProductSummaryTO | null;
    products: UseKeetaProductListResult;
    /** Every choice group, to name and offer; read again after a save, since its product counts changed. */
    groups: UseKeetaGroupListResult;
    onClose: () => void;
}

function nameOf(product: KeetaProductSummaryTO): string {
    return product.displayName ?? product.code;
}

/**
 * The choice groups a Keeta product offers, in order: link, unlink and reorder them. Seeded links are locked (K2).
 * Also the product's Keeta size name, which saves first, through the product's own full-replace PUT.
 */
export function ProductLinksSheet({ open, product, products, groups, onClose }: ProductLinksSheetProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={t("modifiers.productLinks.title")}
            subtitle={product === null ? undefined : nameOf(product)}
            maxWidth={560}
            testId="keeta-product-links-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from a fresh read. */}
            {product !== null && <ProductLinksBody productId={product.id} products={products} groups={groups} onDone={onClose} />}
        </ResponsiveSheet>
    );
}

interface ProductLinksBodyProps {
    productId: number;
    products: UseKeetaProductListResult;
    groups: UseKeetaGroupListResult;
    onDone: () => void;
}

function ProductLinksBody({ productId, products, groups, onDone }: ProductLinksBodyProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const { loadProduct } = products;
    const [loaded, setLoaded] = useState<KeetaProductTO | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        void (async (): Promise<void> => {
            try {
                const read = await loadProduct(productId);
                if (!cancelled) setLoaded(read);
            } catch (failure) {
                if (!cancelled) setLoadError(describeError(failure, requestFailed));
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [productId, loadProduct, requestFailed]);

    // The locks are decided per group, so the links are not offered for editing before the groups are known:
    // an unknown group is never locked, and a seeded link would otherwise show up as removable.
    const groupsKnown = groups.status === "ready" || groups.groups.length > 0;
    if (loadError !== null || (!groupsKnown && groups.status === "error")) {
        return (
            <Alert severity="error" data-testid="keeta-product-links-load-error">
                {loadError !== null
                    ? t("modifiers.productLinks.loadFailed", { error: loadError })
                    : t("modifiers.groups.loadFailed", { error: groups.error ?? requestFailed })}
            </Alert>
        );
    }
    if (loaded === null || !groupsKnown) return <CircularProgress size={22} data-testid="keeta-product-links-loading" />;
    return <ProductLinksForm product={loaded} products={products} groups={groups} onDone={onDone} />;
}

interface ProductLinksFormProps {
    product: KeetaProductTO;
    products: UseKeetaProductListResult;
    groups: UseKeetaGroupListResult;
    onDone: () => void;
}

// Stands in for the Arabic name while the sentence is translated, so the name can be put back inside a <bdi>
// without being parsed as markup. A private-use character: no translation or size name contains it.
const AR_SLOT = "\uE000";

/**
 * The sentence with its Arabic name isolated: unisolated, an RTL name in an LTR sentence carries the closing
 * quote and full stop after it to the wrong side.
 */
function isolateArabic(sentence: string, arabic: string): React.ReactNode {
    const at = sentence.lastIndexOf(AR_SLOT);
    if (at < 0) return sentence;
    return (
        <>
            {sentence.slice(0, at)}
            <bdi data-testid="keeta-product-spec-shown-ar">{arabic}</bdi>
            {sentence.slice(at + AR_SLOT.length)}
        </>
    );
}

function sameIds(a: readonly number[], b: readonly number[]): boolean {
    return a.length === b.length && a.every((id, index) => id === b[index]);
}

function ProductLinksForm({ product, products, groups, onDone }: ProductLinksFormProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const requestFailed = t("common.requestFailed");
    const notify = useMenuNotice();
    const [initialIds] = useState<number[]>(() => product.groups.map(group => group.groupId));
    const [linkedIds, setLinkedIds] = useState<number[]>(initialIds);
    // The product the size-name PUT replaces. It becomes that PUT's answer once the size name is saved, so a
    // second Save after a failed links step sends only the links.
    const [baseline, setBaseline] = useState<KeetaProductTO>(product);
    const [specDraft, setSpecDraft] = useState<SpecDraft>(() => specDraftFromProduct(product));
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);
    const categoryId = baseline.categoryId;
    // The PUT requires a category: without one the server answers 400, so the size name is not offered.
    const specEditable = categoryId !== null;
    const specErrors = specDraftErrors(specDraft);
    const specInvalid = specErrors.spec !== null || specErrors.specAr !== null;
    const tooLongText = t("modifiers.validation.tooLong", { max: KEETA_SPEC_MAX_LENGTH });
    const specText = attempted && specErrors.spec !== null ? tooLongText : undefined;
    const specArText = attempted && specErrors.specAr !== null ? tooLongText : undefined;
    // Read from the stored product, not the draft: it is what Keeta is sent until the next save.
    const shownSpec: React.ReactNode =
        baseline.displaySpec === null
            ? t("modifiers.productSpec.shownNone")
            : baseline.displaySpecAr === null
              ? t("modifiers.productSpec.shownEn", { en: baseline.displaySpec })
              : isolateArabic(t("modifiers.productSpec.shownBoth", { en: baseline.displaySpec, ar: AR_SLOT }), baseline.displaySpecAr);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const isLocked = useCallback((group: KeetaGroupSummaryTO): boolean => isProductLinkLocked(product, group), [product]);

    const submit = async (): Promise<void> => {
        if (submitting) return;
        setAttempted(true);
        if (specEditable && specInvalid) return;
        const specChanged = specEditable && isSpecChanged(specDraft, baseline);
        const linksChanged = !sameIds(linkedIds, initialIds);
        if (!specChanged && !linksChanged) {
            onDone();
            return;
        }
        setSubmitting(true);
        setError(null);
        // D-W6-1: the size name first, then the links, so a refused size name sends nothing else.
        let specSaved = false;
        if (specChanged && categoryId !== null) {
            try {
                const saved = await products.updateProduct(baseline.id, toSpecUpdateRequest({ ...baseline, categoryId }, specDraft));
                if (!mounted.current) return;
                setBaseline(saved);
                specSaved = true;
            } catch (failure) {
                if (!mounted.current) return;
                setError(describeError(failure, requestFailed));
                setSubmitting(false);
                return;
            }
        }
        if (linksChanged) {
            try {
                await products.replaceGroups(baseline.id, linkedIds);
            } catch (failure) {
                if (!mounted.current) return;
                const message = describeError(failure, requestFailed);
                setError(specSaved ? t("modifiers.productSpec.linksFailed", { error: message }) : message);
                setSubmitting(false);
                return;
            }
            if (!mounted.current) return;
            // The groups' product counts changed; a size name changes none of them.
            void groups.reload();
        }
        // `submitting` stays on: the sheet is closing, and a second Save would repeat the write.
        notify({ kind: "saved", name: nameOf(baseline), warnings: [] });
        onDone();
    };

    return (
        <Box>
            {error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="keeta-product-links-error">
                    {error}
                </Alert>
            )}

            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 1 }}>
                <Typography component="h3" sx={{ fontWeight: 700, fontSize: "0.95rem", color: ADMIN_TEXT }}>
                    {t("modifiers.groups.title")}
                </Typography>
                <MenuHint text={t("modifiers.productLinks.hint")} label={t("modifiers.groups.title")} testId="keeta-product-links-hint" />
            </Box>
            <Box sx={{ mb: 2 }}>
                <GroupLinkPicker
                    groups={groups.groups}
                    linkedIds={linkedIds}
                    onChange={setLinkedIds}
                    isLocked={isLocked}
                    disabled={submitting}
                    testId="keeta-product-groups"
                />
            </Box>

            <Box sx={{ mb: 2 }} data-testid="keeta-product-spec-block">
                <Typography
                    variant="caption"
                    sx={{ color: ADMIN_TEXT_MUTED, display: "block", mb: 1 }}
                    data-testid="keeta-product-spec-title"
                >
                    {t("modifiers.productSpec.title")}
                </Typography>
                {!specEditable && (
                    <Alert severity="info" sx={{ mb: 1.5 }} data-testid="keeta-product-spec-no-category">
                        {t("modifiers.productSpec.noCategory")}
                    </Alert>
                )}
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
                    <TextField
                        label={t("modifiers.productSpec.spec")}
                        value={specDraft.spec}
                        onChange={event => setSpecDraft(prev => ({ ...prev, spec: event.target.value }))}
                        // Only an inherited name is the size word: under a stored one, blank would show a wrong promise.
                        placeholder={baseline.spec === null ? (baseline.displaySpec ?? undefined) : undefined}
                        error={specText !== undefined}
                        helperText={specText}
                        disabled={submitting || !specEditable}
                        InputLabelProps={{ shrink: true }}
                        sx={ROUNDED_FIELD_SX}
                        inputProps={{ "data-testid": "keeta-product-spec" }}
                    />
                    <TextField
                        label={t("modifiers.productSpec.specAr")}
                        value={specDraft.specAr}
                        onChange={event => setSpecDraft(prev => ({ ...prev, specAr: event.target.value }))}
                        placeholder={baseline.specAr === null ? (baseline.displaySpecAr ?? undefined) : undefined}
                        error={specArText !== undefined}
                        helperText={specArText}
                        disabled={submitting || !specEditable}
                        InputLabelProps={{ shrink: true }}
                        sx={ROUNDED_FIELD_SX}
                        inputProps={{ dir: "rtl", "data-testid": "keeta-product-spec-ar" }}
                    />
                </Box>
                <Typography
                    variant="caption"
                    sx={{ color: ADMIN_TEXT_MUTED, display: "block", mt: 0.75, minWidth: 0, wordBreak: "break-word" }}
                    data-testid="keeta-product-spec-shown"
                >
                    {shownSpec}
                </Typography>
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block" }}>
                    {t("modifiers.productSpec.hint")}
                </Typography>
            </Box>

            <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, flexWrap: "wrap" }}>
                <Button onClick={onDone} disabled={submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="keeta-product-links-cancel">
                    {t("common.cancel")}
                </Button>
                <Button
                    variant="contained"
                    disableElevation
                    onClick={() => void submit()}
                    disabled={submitting}
                    startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={ADMIN_PRIMARY_BUTTON_SX}
                    data-testid="keeta-product-links-save"
                >
                    {t("modifiers.save")}
                </Button>
            </Box>
        </Box>
    );
}
