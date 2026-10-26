import * as React from "react";
import { useEffect } from "react";
import { Alert, Box, Button, CircularProgress, MenuItem, Switch, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import ResponsiveSheet, { SHEET_Z_INDEX } from "../../../_shared/components/ResponsiveSheet";
import { BRAND_SWITCH_SX, ROUNDED_FIELD_SX, roundedMenuProps } from "../../../_shared/components/roundedSelect";
import { useKeetaProductForm, useKeetaProductLoad } from "../../hooks/useKeetaProductForm";
import type { UseKeetaCatalogResult } from "../../hooks/useKeetaCatalog";
import { KEETA_ALLERGENS } from "../../types";
import type { KeetaAllergen, KeetaProductPhoto, KeetaProductTO, KeetaSourceMenuItemTO } from "../../types";
import type { SpecialtyChoice } from "../../utils/productDraft";
import { KEETA_HAIRLINE, KEETA_PILL_BUTTON_SX, KEETA_PRIMARY_BUTTON_SX, KEETA_TEXT, KEETA_TEXT_MUTED } from "../keetaStyles";
import { KeetaConfirmSheet } from "../KeetaConfirmSheet";
import { KeetaGroupLinkPicker } from "./KeetaGroupLinkPicker";
import { KeetaPhotoField } from "./KeetaPhotoField";
import { KeetaTimeWindowField } from "./KeetaTimeWindowField";

const KEETA_ONLY_VALUE = "";
const MENU_PROPS = roundedMenuProps(SHEET_Z_INDEX + 10);

interface KeetaProductSheetProps {
    open: boolean;
    /** The product to edit; null to add a new one. */
    productId: number | null;
    catalog: UseKeetaCatalogResult;
    onClose: () => void;
}

/** Everything the owner can set on a product, in one sheet: a save is the whole product at once. */
export function KeetaProductSheet({ open, productId, catalog, onClose }: KeetaProductSheetProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={productId === null ? t("catalog.product.addTitle") : t("catalog.product.editTitle")}
            maxWidth={600}
            testId="keeta-product-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from a fresh read. */}
            <ProductSheetBody productId={productId} catalog={catalog} onClose={onClose} />
        </ResponsiveSheet>
    );
}

type ProductSheetBodyProps = Omit<KeetaProductSheetProps, "open">;

function ProductSheetBody({ productId, catalog, onClose }: ProductSheetBodyProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const loaded = useKeetaProductLoad(productId, catalog.loadProduct);
    const { loadSources } = catalog;

    useEffect(() => {
        // Only a new product picks a menu item to link, so only it needs the list.
        if (productId === null) void loadSources();
    }, [productId, loadSources]);

    if (productId !== null && loaded.product === null) {
        return loaded.error === null ? (
            <Box sx={{ display: "grid", placeItems: "center", py: 4 }} data-testid="keeta-product-loading">
                <CircularProgress size={24} />
            </Box>
        ) : (
            <Alert severity="error" data-testid="keeta-product-load-error">
                {t("catalog.product.loadFailed", { error: loaded.error })}
            </Alert>
        );
    }
    return <ProductForm product={loaded.product} catalog={catalog} onDone={onClose} />;
}

interface ProductFormProps {
    product: KeetaProductTO | null;
    catalog: UseKeetaCatalogResult;
    onDone: () => void;
}

const SPECIALTY_CHOICES: SpecialtyChoice[] = ["inherit", "yes", "no"];

function toAllergens(value: unknown): KeetaAllergen[] {
    return Array.isArray(value) ? KEETA_ALLERGENS.filter(allergen => value.includes(allergen)) : [];
}

function toSpecialtyChoice(value: unknown): SpecialtyChoice | null {
    return SPECIALTY_CHOICES.find(choice => choice === value) ?? null;
}

function sourceLabel(item: KeetaSourceMenuItemTO): string {
    const sized = item.size ? `${item.name} ${item.size}` : item.name;
    return item.category ? `${sized} · ${item.category}` : sized;
}

function photoOf(product: KeetaProductTO): KeetaProductPhoto {
    return {
        pictureUrl: product.pictureUrl,
        pictureOverrideUrl: product.pictureOverrideUrl,
        pictureRemoved: product.pictureRemoved,
    };
}

function ProductForm({ product, catalog, onDone }: ProductFormProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const form = useKeetaProductForm({
        product,
        defaultCategoryId: catalog.selectedCategory?.id ?? null,
        catalog,
        onDone,
    });
    const { draft, setField } = form;
    const linkable = (catalog.sources?.menuItems ?? []).filter(item => item.productId === null);
    const chosenItem = linkable.find(item => item.id === draft.menuItemId) ?? null;
    const source = product?.source ?? null;
    // The wording the next sync sends when an override is left empty: the exact resolved name of an
    // untouched product, the raw menu item's otherwise (the size word is the server's to add).
    const namePlaceholder = product === null
        ? chosenItem?.name
        : (product.name === null ? product.displayName : source?.name) ?? undefined;
    const nameArPlaceholder = product === null
        ? chosenItem?.nameAr ?? undefined
        : (product.nameAr === null ? product.displayNameAr : source?.nameAr) ?? undefined;
    const linked = product !== null ? source !== null : draft.menuItemId !== null;
    const inheritedFlag = source?.bestSeller === true ? t("common.yes") : t("common.no");

    return (
        <Box data-testid="keeta-product-form">
            {form.error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="keeta-product-error">
                    {form.error}
                </Alert>
            )}

            {product === null && (
                <TextField
                    select
                    fullWidth
                    label={t("catalog.product.linkedTo")}
                    value={draft.menuItemId === null ? KEETA_ONLY_VALUE : String(draft.menuItemId)}
                    onChange={event => setField("menuItemId", event.target.value === KEETA_ONLY_VALUE ? null : Number(event.target.value))}
                    SelectProps={{ displayEmpty: true, MenuProps: MENU_PROPS }}
                    InputLabelProps={{ shrink: true }}
                    helperText={catalog.sourcesError ?? undefined}
                    error={catalog.sourcesError !== null}
                    sx={{ mb: 2, ...ROUNDED_FIELD_SX }}
                    data-testid="keeta-product-source"
                >
                    <MenuItem value={KEETA_ONLY_VALUE}>{t("catalog.product.keetaOnly")}</MenuItem>
                    {linkable.map(item => (
                        <MenuItem key={item.id} value={String(item.id)}>{sourceLabel(item)}</MenuItem>
                    ))}
                </TextField>
            )}

            <TextField
                select
                fullWidth
                label={t("catalog.product.category")}
                value={draft.categoryId === null ? "" : String(draft.categoryId)}
                onChange={event => setField("categoryId", Number(event.target.value))}
                SelectProps={{ MenuProps: MENU_PROPS }}
                InputLabelProps={{ shrink: true }}
                sx={{ mb: 2, ...ROUNDED_FIELD_SX }}
                data-testid="keeta-product-category"
            >
                {catalog.categories.map(category => (
                    <MenuItem key={category.id} value={String(category.id)}>{category.displayName ?? category.code}</MenuItem>
                ))}
            </TextField>

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <TextField
                    label={t("catalog.product.name")}
                    value={draft.name}
                    onChange={event => setField("name", event.target.value)}
                    placeholder={namePlaceholder}
                    helperText={linked ? t("catalog.product.inheritedHint") : t("catalog.product.nameRequired")}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ "data-testid": "keeta-product-name" }}
                />
                <TextField
                    label={t("catalog.product.nameAr")}
                    value={draft.nameAr}
                    onChange={event => setField("nameAr", event.target.value)}
                    placeholder={nameArPlaceholder}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ dir: "rtl", "data-testid": "keeta-product-name-ar" }}
                />
            </Box>

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <TextField
                    label={t("catalog.product.description")}
                    value={draft.description}
                    onChange={event => setField("description", event.target.value)}
                    placeholder={source?.description ?? undefined}
                    multiline
                    minRows={2}
                    InputLabelProps={{ shrink: true }}
                    inputProps={{ "data-testid": "keeta-product-description" }}
                />
                <TextField
                    label={t("catalog.product.descriptionAr")}
                    value={draft.descriptionAr}
                    onChange={event => setField("descriptionAr", event.target.value)}
                    placeholder={source?.descriptionAr ?? undefined}
                    multiline
                    minRows={2}
                    InputLabelProps={{ shrink: true }}
                    inputProps={{ dir: "rtl", "data-testid": "keeta-product-description-ar" }}
                />
            </Box>

            <TextField
                label={t("catalog.product.price")}
                fullWidth
                value={draft.price}
                onChange={event => setField("price", event.target.value)}
                error={form.priceInvalid}
                helperText={form.priceInvalid ? t("catalog.product.priceInvalid") : t("catalog.product.priceHint")}
                InputLabelProps={{ shrink: true }}
                sx={{ mb: 2, ...ROUNDED_FIELD_SX }}
                inputProps={{ inputMode: "decimal", "data-testid": "keeta-product-price" }}
            />

            <Box sx={{ mb: 2 }}>
                <Typography variant="caption" sx={{ color: KEETA_TEXT_MUTED, display: "block", mb: 0.5 }}>
                    {t("catalog.product.featured")}
                </Typography>
                <ToggleButtonGroup
                    exclusive
                    size="small"
                    value={draft.specialty}
                    // MUI types the emitted value as `any`; narrowed by toSpecialtyChoice, and a click
                    // on the selected button emits null, which keeps the choice where it is.
                    onChange={(_, next: unknown) => {
                        const choice = toSpecialtyChoice(next);
                        if (choice !== null) setField("specialty", choice);
                    }}
                    sx={{ flexWrap: "wrap", "& .MuiToggleButton-root": { textTransform: "none", px: 2 } }}
                >
                    <ToggleButton value="inherit" data-testid="keeta-product-featured-inherit">
                        {t("catalog.product.featuredInherit", { state: inheritedFlag })}
                    </ToggleButton>
                    <ToggleButton value="yes" data-testid="keeta-product-featured-yes">{t("common.yes")}</ToggleButton>
                    <ToggleButton value="no" data-testid="keeta-product-featured-no">{t("common.no")}</ToggleButton>
                </ToggleButtonGroup>
            </Box>

            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, border: `1px solid ${KEETA_HAIRLINE}`, borderRadius: 3, px: 2, py: 1, mb: 2 }}>
                <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 600, fontSize: "0.95rem", color: KEETA_TEXT }}>{t("catalog.product.enabled")}</Typography>
                    <Typography variant="caption" sx={{ color: KEETA_TEXT_MUTED }}>{t("catalog.product.enabledHint")}</Typography>
                </Box>
                <Switch
                    checked={draft.enabled}
                    onChange={(_, checked) => setField("enabled", checked)}
                    // Passing slotProps.input replaces MUI's own role="switch", so it is restated.
                    slotProps={{ input: { role: "switch", "aria-label": t("catalog.product.enabled") } }}
                    sx={BRAND_SWITCH_SX}
                />
            </Box>

            <TextField
                select
                fullWidth
                label={t("catalog.product.allergens")}
                value={draft.allergens}
                onChange={event => setField("allergens", toAllergens(event.target.value))}
                SelectProps={{
                    multiple: true,
                    MenuProps: MENU_PROPS,
                    renderValue: selected => toAllergens(selected).map(allergen => t(`catalog.allergens.${allergen}`)).join(", "),
                }}
                InputLabelProps={{ shrink: true }}
                helperText={t("catalog.product.allergensHint")}
                sx={{ mb: 2, ...ROUNDED_FIELD_SX }}
                data-testid="keeta-product-allergens"
            >
                {KEETA_ALLERGENS.map(allergen => (
                    <MenuItem key={allergen} value={allergen}>{t(`catalog.allergens.${allergen}`)}</MenuItem>
                ))}
            </TextField>

            <Box sx={{ mb: 2 }}>
                <KeetaTimeWindowField
                    value={draft.availableTime}
                    onChange={next => setField("availableTime", next)}
                    disabled={form.submitting}
                />
            </Box>

            <Box sx={{ mb: 2 }}>
                <Typography variant="caption" sx={{ color: KEETA_TEXT_MUTED, display: "block", mb: 0.5 }}>
                    {t("catalog.product.groups")}
                </Typography>
                {catalog.groupsError && <Alert severity="error" sx={{ mb: 1 }}>{catalog.groupsError}</Alert>}
                <KeetaGroupLinkPicker
                    groups={catalog.groups}
                    linkedIds={draft.groupIds}
                    onChange={ids => setField("groupIds", ids)}
                    disabled={form.submitting}
                />
            </Box>

            <Box sx={{ mb: 2.5 }}>
                <Typography variant="caption" sx={{ color: KEETA_TEXT_MUTED, display: "block", mb: 0.5 }}>
                    {t("catalog.product.photo")}
                </Typography>
                {product === null ? (
                    <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED }} data-testid="keeta-product-photo-later">
                        {t("catalog.photo.saveFirst")}
                    </Typography>
                ) : (
                    <KeetaPhotoField
                        initial={photoOf(product)}
                        onUpload={file => catalog.uploadPhoto(product.id, file)}
                        onRemove={() => catalog.removePhoto(product.id)}
                    />
                )}
            </Box>

            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
                <Box>
                    {product !== null && (
                        <Button color="error" onClick={form.askDelete} disabled={form.submitting} sx={KEETA_PILL_BUTTON_SX} data-testid="keeta-product-delete">
                            {t("catalog.product.delete")}
                        </Button>
                    )}
                </Box>
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Button onClick={onDone} disabled={form.submitting} sx={KEETA_PILL_BUTTON_SX} data-testid="keeta-product-cancel">
                        {t("common.cancel")}
                    </Button>
                    <Button
                        variant="contained"
                        disableElevation
                        onClick={() => void form.submit()}
                        disabled={!form.canSubmit}
                        startIcon={form.submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                        sx={KEETA_PRIMARY_BUTTON_SX}
                        data-testid="keeta-product-save"
                    >
                        {t("common.save")}
                    </Button>
                </Box>
            </Box>

            <KeetaConfirmSheet
                open={form.confirmingDelete}
                title={t("catalog.product.deleteTitle")}
                message={t("catalog.product.deleteMessage", { name: product?.displayName ?? "" })}
                confirmLabel={t("common.delete")}
                busy={form.submitting}
                error={form.deleteError}
                onConfirm={() => void form.confirmDelete()}
                onCancel={form.cancelDelete}
                testId="keeta-product-delete-sheet"
            />
        </Box>
    );
}
