// Assumed: the right column scrolls on its own when it is taller than the window (the cost of three sizes is), and the phone strip and the footer share one sticky wrapper.
import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, Dialog } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import { FoldableCard } from "../../../_shared/components/FoldableCard";
import { useModifierGroupsFeature } from "../../../_shared/hooks/useModifierGroupsFeature";
import { ManagementTopBar } from "../../../_shared/components/ManagementTopBar";
import {
    ADMIN_HAIRLINE,
    ADMIN_PAGE_BG,
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
} from "../../../_shared/components/adminStyles";
import { useIngredientStore } from "../../context/IngredientStoreContext";
import { useCostPreview } from "../../hooks/useCostPreview";
import type { UseCostPreviewResult } from "../../hooks/useCostPreview";
import { useItemForm } from "../../hooks/useItemForm";
import { useItemKeetaProducts } from "../../hooks/useItemKeetaProducts";
import { useKeetaSellingTime } from "../../hooks/useKeetaSellingTime";
import { ProductLinksSheet } from "../../../keeta/components/modifiers/ProductLinksSheet";
import { useKeetaGroupList } from "../../../keeta/hooks/useKeetaGroups";
import { useKeetaProductList } from "../../../keeta/hooks/useKeetaProductList";
import type { KeetaProductTO } from "../../../keeta/types";
import type { ItemWriteKind, UseItemFormResult } from "../../hooks/useItemForm";
import type { CategoryTO, IngredientTO, MenuItemGroupTO } from "../../types";
import { hasItemErrors } from "../../utils/itemDraft";
import { hasStoredPhoto, itemPhotoPreview } from "../../utils/photoDraft";
import { IngredientSheet } from "../ingredients/IngredientSheet";
import { MenuPhotoField } from "../MenuPhotoField";
import { CostPanel, CostStrip } from "../recipe/CostPanel";
import { RecipeGrid } from "../recipe/RecipeGrid";
import { ItemBasicsCard } from "./ItemBasicsCard";
import { ItemBranchesCard } from "./ItemBranchesCard";
import { ItemChannelsCard } from "./ItemChannelsCard";
import { ItemModifiersSheet } from "../modifier-groups/ItemModifiersSheet";
import { ItemModifiersCard } from "./ItemModifiersCard";
import { NewItemModifiers } from "./NewItemModifiers";
import { useModifierGroups } from "../../hooks/useModifierGroups";
import type { UseModifierGroupsResult } from "../../hooks/useModifierGroups";
import { isComboCategory } from "../../utils/modifierGroupDraft";

interface ItemEditorProps {
    open: boolean;
    /** The group to edit; null for a new item. A create leaves it null: the form keeps the group it created. */
    groupId: number | null;
    /** The category a new item starts in: the exact `category` of one of `categories`. */
    initialCategory: string;
    /** The live categories in the owner's order, which every category rule of the editor comes from. */
    categories: readonly CategoryTO[];
    /** Called after every successful write, with the server's answer. */
    onSaved: (group: MenuItemGroupTO, kind: ItemWriteKind) => void;
    onClose: () => void;
}

/**
 * The full-screen editor of one item: everything the system needs in a single save. Closing with unsaved
 * changes asks first, whether through Back, Cancel or Escape.
 */
export function ItemEditor({ open, groupId, initialCategory, categories, onSaved, onClose }: ItemEditorProps): React.JSX.Element {
    // The body puts its guarded close here, so the dialog's own Escape goes through the same check as Back.
    const closeGuard = useRef<(() => void) | null>(null);
    return (
        <Dialog
            fullScreen
            open={open}
            onClose={() => (closeGuard.current ?? onClose)()}
            PaperProps={{ sx: { backgroundColor: ADMIN_PAGE_BG } }}
            data-testid="menu-item-editor"
        >
            {/* The dialog mounts its body only while open, so every opening starts from a fresh form. */}
            <ItemEditorBody
                groupId={groupId}
                initialCategory={initialCategory}
                categories={categories}
                onSaved={onSaved}
                onClose={onClose}
                closeGuard={closeGuard}
            />
        </Dialog>
    );
}

interface ItemEditorBodyProps extends Omit<ItemEditorProps, "open"> {
    closeGuard: React.MutableRefObject<(() => void) | null>;
}

/** The ingredient sheet's state. The ingredient and the name outlive `open`, so the sheet keeps its title and content while it fades out. */
interface IngredientSheetState {
    open: boolean;
    /** The ingredient to edit; null for a new one, which joins the recipe once it is saved. */
    ingredient: IngredientTO | null;
    /** The name a new ingredient starts with: what the owner typed into the recipe's picker. */
    prefillName: string | undefined;
}

function ItemEditorBody({ groupId, initialCategory, categories, onSaved, onClose, closeGuard }: ItemEditorBodyProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    // Every successful write closes the editor through onSaved, so ItemsSection decides what happens next.
    const modifierGroups = useModifierGroups();
    const form = useItemForm({ groupId, initialCategory, categories, modifierGroups: modifierGroups.groups, onSaved });
    const ingredientStore = useIngredientStore();
    const preview = useCostPreview(form.costRequest, ingredientStore.version);
    const [discarding, setDiscarding] = useState(false);
    /** Counts the saves that left the editor open, so each one brings its message into view. */
    const [refusals, setRefusals] = useState(0);
    const [ingredientSheet, setIngredientSheet] = useState<IngredientSheetState>({ open: false, ingredient: null, prefillName: undefined });

    const createIngredient = (typedName: string): void => {
        setIngredientSheet({ open: true, ingredient: null, prefillName: typedName });
    };
    const openIngredient = (componentId: number): void => {
        const ingredient = ingredientStore.ingredients.find(known => known.id === componentId);
        if (ingredient !== undefined) setIngredientSheet({ open: true, ingredient, prefillName: undefined });
    };

    // D12: one way out for Back, Cancel and Escape. A save in flight cannot be walked away from.
    const requestClose = (): void => {
        if (form.submitting) return;
        if (form.dirty) {
            setDiscarding(true);
            return;
        }
        onClose();
    };
    useEffect(() => {
        closeGuard.current = requestClose;
        return () => {
            closeGuard.current = null;
        };
    });

    const { group } = form;
    let title = t("item.editTitle");
    if (group !== null) title = group.name;
    else if (groupId === null) title = t("item.newTitle");
    const ready = !form.loading && form.loadError === null;
    const { rule } = form;

    return (
        <>
            <ManagementTopBar title={title} onBack={requestClose} />
            <Box
                sx={{
                    flexGrow: 1,
                    width: "100%",
                    maxWidth: 1100,
                    mx: "auto",
                    px: { xs: 1.5, sm: 3 },
                    py: { xs: 1.5, sm: 2.5 },
                    boxSizing: "border-box",
                    // The sheets' shell rounds fields and alerts this way; the editor is not inside one.
                    "& .MuiOutlinedInput-root": { borderRadius: "12px" },
                    "& .MuiAlert-root": { borderRadius: "12px" },
                }}
            >
                {form.loading && (
                    <Box sx={{ display: "grid", placeItems: "center", py: 6 }} data-testid="menu-item-loading">
                        <CircularProgress size={28} />
                    </Box>
                )}
                {form.loadError !== null && (
                    <Alert
                        severity="error"
                        data-testid="menu-item-load-error"
                        action={
                            <Button color="inherit" size="small" onClick={form.retryLoad} data-testid="menu-item-load-retry">
                                {t("common.retry")}
                            </Button>
                        }
                    >
                        {t("item.loadFailed", { error: form.loadError })}
                    </Alert>
                )}
                {ready && (
                    <ItemEditorForm
                        form={form}
                        categories={categories}
                        preview={preview}
                        modifierGroupList={modifierGroups}
                        refusals={refusals}
                        onCreateIngredient={createIngredient}
                        onOpenIngredient={openIngredient}
                    />
                )}
            </Box>

            {/* The strip and the footer stick together, so on a phone the cost stays in view while the form is edited. */}
            <Box sx={{ position: "sticky", bottom: 0, zIndex: 2 }}>
                {ready && rule.hasRecipe && <CostStrip sizes={form.draft.sizes} preview={preview} />}
                <Box
                    data-testid="menu-item-footer"
                    sx={{
                        bgcolor: "#fff",
                        borderTop: `1px solid ${ADMIN_HAIRLINE}`,
                        px: { xs: 1.5, sm: 3 },
                        pt: 1.5,
                        pb: "calc(12px + env(safe-area-inset-bottom))",
                    }}
                >
                    <Box sx={{ maxWidth: 1100, mx: "auto", display: "flex", justifyContent: "flex-end", gap: 1 }}>
                        <Button onClick={requestClose} disabled={form.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-item-cancel">
                            {t("common.cancel")}
                        </Button>
                        {ready && !form.readOnly && (
                            <Button
                                variant="contained"
                                disableElevation
                                onClick={() => void form.submit().then(() => setRefusals(count => count + 1))}
                                disabled={form.submitting}
                                startIcon={form.submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                                sx={ADMIN_PRIMARY_BUTTON_SX}
                                data-testid="menu-item-submit"
                            >
                                {group === null ? t("item.create") : t("item.save")}
                            </Button>
                        )}
                    </Box>
                </Box>
            </Box>

            <ConfirmSheet
                open={form.confirming === "archive"}
                title={t("item.archiveTitle")}
                message={t("item.archiveMessage", { name: group?.name ?? "" })}
                confirmLabel={t("common.archive")}
                cancelLabel={t("common.cancel")}
                busy={form.submitting}
                error={form.actionError}
                onConfirm={() => void form.confirmAction()}
                onCancel={form.cancelConfirm}
                testId="menu-item-archive-sheet"
            />
            <ConfirmSheet
                open={form.confirming === "restore"}
                title={t("item.restoreTitle")}
                message={t("item.restoreMessage", { name: group?.name ?? "" })}
                confirmLabel={t("common.restore")}
                cancelLabel={t("common.cancel")}
                busy={form.submitting}
                error={form.actionError}
                onConfirm={() => void form.confirmAction()}
                onCancel={form.cancelConfirm}
                testId="menu-item-restore-sheet"
            />
            <ConfirmSheet
                open={discarding}
                title={t("item.discardTitle")}
                message={t("item.discardMessage")}
                confirmLabel={t("common.discard")}
                cancelLabel={t("common.keepEditing")}
                busy={false}
                error={null}
                onConfirm={onClose}
                onCancel={() => setDiscarding(false)}
                testId="menu-item-discard-sheet"
            />
            <IngredientSheet
                open={ingredientSheet.open}
                ingredient={ingredientSheet.ingredient}
                prefillName={ingredientSheet.prefillName}
                onClose={() => setIngredientSheet(prev => ({ ...prev, open: false }))}
                // A new ingredient was made for this recipe, so it joins it; an existing one opened from a warning is only edited.
                onSaved={saved => {
                    if (ingredientSheet.ingredient === null) form.addIngredient(saved);
                }}
            />
        </>
    );
}

interface ItemEditorFormProps {
    form: UseItemFormResult;
    categories: readonly CategoryTO[];
    preview: UseCostPreviewResult;
    /** The live modifier groups, for a new item; read only once they are shown. */
    modifierGroupList: UseModifierGroupsResult;
    /** Goes up with every save that was refused. */
    refusals: number;
    /** The owner asked to create the ingredient with this name, from the recipe's picker. */
    onCreateIngredient: (typedName: string) => void;
    /** The owner asked to open this ingredient, from one of the cost panel's warnings. */
    onOpenIngredient: (componentId: number) => void;
}

/** What the editor shows once the group is read (or at once for a new item): its notices, then the two columns. */
function ItemEditorForm({ form, categories, preview, modifierGroupList, refusals, onCreateIngredient, onOpenIngredient }: ItemEditorFormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { group, draft, rule } = form;
    const locked = form.readOnly || form.submitting;
    const showFix = form.attempted && hasItemErrors(form.errors);
    const notices = useRef<HTMLDivElement>(null);
    useEffect(() => {
        // Save is always in reach, its message is at the top: without this a refused Save looks like a dead button.
        if (refusals > 0) notices.current?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    }, [refusals]);
    const photo = itemPhotoPreview(draft.name, group?.photo ?? null, draft.photo);
    const canArchive = group !== null && !form.readOnly && group.archivable;
    // Keeta: the selling time also names the item's Keeta products (one per size), whose size names and choice
    // groups the Channels & prices and Modifiers cards show and edit through the product's own sheet.
    const selling = useKeetaSellingTime(group?.groupId ?? null);
    const keetaProducts = useItemKeetaProducts(selling.value?.productIds ?? null);
    const keetaGroups = useKeetaGroupList();
    const keetaProductList = useKeetaProductList();
    const [linksSheet, setLinksSheet] = useState<{ open: boolean; product: KeetaProductTO | null }>({ open: false, product: null });
    const [groupsSheetOpen, setGroupsSheetOpen] = useState(false);
    const modifierGroups = useModifierGroupsFeature();
    const hasKeetaProducts = keetaProducts.products.length > 0;
    const { ensureLoaded: ensureGroupsLoaded } = keetaGroups;
    useEffect(() => {
        // The groups tell the owner's own (Keeta only) from the menu-built ones, and the sheet offers them.
        if (hasKeetaProducts) ensureGroupsLoaded();
    }, [hasKeetaProducts, ensureGroupsLoaded]);
    const editKeetaProduct = (product: KeetaProductTO): void => setLinksSheet({ open: true, product });
    const closeLinksSheet = (): void => {
        setLinksSheet(prev => ({ ...prev, open: false }));
        // A save changed the size name or the groups; a cancel costs one read.
        keetaProducts.reload();
    };

    return (
        <>
            <Box ref={notices}>
                {form.submitError && (
                    <Alert severity="error" sx={{ mb: 2 }} data-testid="menu-item-error">
                        {form.submitError}
                    </Alert>
                )}
                {showFix && (
                    <Alert severity="warning" sx={{ mb: 2 }} data-testid="menu-item-fix">
                        {t("validation.fixFields")}
                    </Alert>
                )}
            </Box>
            {form.readOnly && (
                <Alert severity="info" sx={{ mb: 2 }} data-testid="menu-item-archived-note">
                    {t("item.archivedNote")}
                </Alert>
            )}

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1fr) 360px" }, gap: 2, alignItems: "start" }}>
                <Box data-testid="menu-item-column-left" sx={{ display: "grid", gap: 2, minWidth: 0 }}>
                    <FoldableCard title={t("item.photo")} testId="menu-item-photo-card">
                        <MenuPhotoField
                            preview={photo}
                            onUpload={form.uploadPhoto}
                            // S6: offered whenever a photo is stored, even one the built-in photo hides, since Keeta is sent it.
                            onRemove={hasStoredPhoto(group?.photo ?? null, draft.photo) ? form.removePhoto : undefined}
                            disabled={locked}
                            testId="menu-item-photo"
                        />
                    </FoldableCard>
                    <ItemBasicsCard form={form} categories={categories} />
                    <ItemChannelsCard form={form} selling={selling} keetaProducts={keetaProducts} onEditKeetaProduct={editKeetaProduct} />
                    <ItemModifiersCard
                        group={group}
                        keetaProducts={keetaProducts}
                        groups={keetaGroups.groups}
                        disabled={locked}
                        onEdit={editKeetaProduct}
                        onEditGroups={modifierGroups.enabled && group !== null ? () => setGroupsSheetOpen(true) : undefined}
                        newItemGroups={
                            modifierGroups.enabled && group === null && !isComboCategory(draft.category) ? (
                                <NewItemModifiers
                                    list={modifierGroupList}
                                    category={draft.category}
                                    chosen={draft.modifiers}
                                    disabled={locked}
                                    onChange={form.changeModifiers}
                                />
                            ) : undefined
                        }
                    />
                    <RecipeGrid
                        recipe={draft.recipe}
                        sizeKeys={draft.sizes.map(row => row.key)}
                        rule={rule}
                        errors={form.errors.recipe}
                        showErrors={form.attempted}
                        disabled={locked}
                        onAdd={form.addIngredient}
                        onCreate={onCreateIngredient}
                        onRemove={form.removeIngredient}
                        onReorder={form.reorderIngredients}
                        onCommitAmount={form.commitAmount}
                        onShown={form.setShown}
                        onRemovable={form.setRemovable}
                    />
                </Box>
                <Box
                    data-testid="menu-item-column-right"
                    sx={{
                        display: "grid",
                        gap: 2,
                        minWidth: 0,
                        position: { md: "sticky" },
                        top: { md: 80 },
                        // The cost of three sizes can be taller than the window; the column then scrolls, rather than hiding its
                        // lower cards. The height leaves room for the top bar above it and the sticky footer below.
                        maxHeight: { md: "calc(100vh - 168px)" },
                        overflowY: { md: "auto" },
                    }}
                >
                    <CostPanel sizes={draft.sizes} hasRecipe={rule.hasRecipe} preview={preview} onOpenIngredient={onOpenIngredient} />
                    <ItemBranchesCard form={form} />
                    {(canArchive || form.readOnly) && (
                        <FoldableCard title={form.readOnly ? t("common.archived") : t("common.archive")} testId="menu-item-archive-card">
                            {form.readOnly ? (
                                <Button
                                    variant="outlined"
                                    onClick={form.askRestore}
                                    disabled={form.submitting}
                                    sx={ADMIN_PILL_BUTTON_SX}
                                    data-testid="menu-item-restore"
                                >
                                    {t("common.restore")}
                                </Button>
                            ) : (
                                <Button
                                    variant="outlined"
                                    color="error"
                                    onClick={form.askArchive}
                                    disabled={form.submitting}
                                    sx={ADMIN_PILL_BUTTON_SX}
                                    data-testid="menu-item-archive"
                                >
                                    {t("common.archive")}
                                </Button>
                            )}
                        </FoldableCard>
                    )}
                </Box>
            </Box>
            <ProductLinksSheet
                open={linksSheet.open}
                product={linksSheet.product}
                products={keetaProductList}
                groups={keetaGroups}
                onClose={closeLinksSheet}
            />
            {/* Mounted only while open, so the editor makes no modifier-group request until the owner asks. */}
            {groupsSheetOpen && group !== null && (
                <ItemModifiersSheet open itemGroupId={group.groupId} onClose={() => setGroupsSheetOpen(false)} />
            )}
        </>
    );
}
