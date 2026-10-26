// Assumed: the right column scrolls on its own when it is taller than the window (the cost of three sizes is), and the phone strip and the footer share one sticky wrapper.
import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, Dialog, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import { FoldableCard } from "../../../_shared/components/FoldableCard";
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
import type { ItemWriteKind, UseItemFormResult } from "../../hooks/useItemForm";
import type { IngredientTO, MenuItemGroupTO } from "../../types";
import { hasItemErrors } from "../../utils/itemDraft";
import { ruleFor } from "../../utils/menuRules";
import type { MenuCategory } from "../../utils/menuRules";
import { canRemovePhoto, itemPhotoPreview } from "../../utils/photoDraft";
import { IngredientSheet } from "../ingredients/IngredientSheet";
import { MenuPhotoField } from "../MenuPhotoField";
import { CostPanel, CostStrip } from "../recipe/CostPanel";
import { RecipeGrid } from "../recipe/RecipeGrid";
import { ItemBasicsCard } from "./ItemBasicsCard";
import { ItemBranchesCard } from "./ItemBranchesCard";
import { ItemSizesCard } from "./ItemSizesCard";

interface ItemEditorProps {
    open: boolean;
    /** The group to edit; null for a new item. A create leaves it null: the form keeps the group it created. */
    groupId: number | null;
    /** The category a new item starts in. */
    initialCategory: MenuCategory;
    /** Called after every successful write, with the server's answer. */
    onSaved: (group: MenuItemGroupTO, kind: ItemWriteKind) => void;
    onClose: () => void;
}

/**
 * The full-screen editor of one item: everything the system needs in a single save. Closing with unsaved
 * changes asks first, whether through Back, Cancel or Escape.
 */
export function ItemEditor({ open, groupId, initialCategory, onSaved, onClose }: ItemEditorProps): React.JSX.Element {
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

function ItemEditorBody({ groupId, initialCategory, onSaved, onClose, closeGuard }: ItemEditorBodyProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    // An archive closes the editor by itself: the item has left the menu, so there is nothing left to keep.
    const form = useItemForm({ groupId, initialCategory, onSaved, onArchived: onClose });
    const ingredientStore = useIngredientStore();
    const preview = useCostPreview(form.costRequest, ingredientStore.version);
    const [discarding, setDiscarding] = useState(false);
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
    const rule = ruleFor(form.draft.category);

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
                {ready && <ItemEditorForm form={form} preview={preview} onCreateIngredient={createIngredient} onOpenIngredient={openIngredient} />}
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
                                onClick={() => void form.submit()}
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
    preview: UseCostPreviewResult;
    /** The owner asked to create the ingredient with this name, from the recipe's picker. */
    onCreateIngredient: (typedName: string) => void;
    /** The owner asked to open this ingredient, from one of the cost panel's warnings. */
    onOpenIngredient: (componentId: number) => void;
}

/** What the editor shows once the group is read (or at once for a new item): its notices, then the two columns. */
function ItemEditorForm({ form, preview, onCreateIngredient, onOpenIngredient }: ItemEditorFormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { group, draft } = form;
    const rule = ruleFor(draft.category);
    const locked = form.readOnly || form.submitting;
    const showFix = form.attempted && hasItemErrors(form.errors);
    const photo = itemPhotoPreview(draft.name, group?.photo ?? null, draft.photo);
    const canArchive = group !== null && !form.readOnly && group.archivable;

    return (
        <>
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
            {form.notice !== null && (
                <Alert severity="success" sx={{ mb: 2 }} data-testid="menu-item-saved">
                    {form.notice === "created" ? t("item.created") : t("item.saved")}
                </Alert>
            )}
            {form.warnings.length > 0 && (
                <Alert severity="warning" sx={{ mb: 2 }} data-testid="menu-item-warnings">
                    {form.warnings.map((warning, index) => (
                        // The server may repeat a warning, so the code alone is not a unique key.
                        <Typography key={`${index}-${warning.code}`} variant="body2">
                            {warning.message}
                        </Typography>
                    ))}
                </Alert>
            )}
            {form.readOnly && (
                <Alert severity="info" sx={{ mb: 2 }} data-testid="menu-item-archived-note">
                    {t("item.archivedNote")}
                </Alert>
            )}

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1fr) 360px" }, gap: 2, alignItems: "start" }}>
                <Box data-testid="menu-item-column-left" sx={{ display: "grid", gap: 2, minWidth: 0 }}>
                    <ItemBasicsCard form={form} />
                    <ItemSizesCard form={form} />
                    <FoldableCard title={t("item.photo")} testId="menu-item-photo-card">
                        <MenuPhotoField
                            preview={photo}
                            onUpload={form.uploadPhoto}
                            // D5: a built-in photo has nothing stored that customers see, so there is nothing to remove.
                            onRemove={canRemovePhoto(photo) ? form.removePhoto : undefined}
                            disabled={locked}
                            testId="menu-item-photo"
                        />
                    </FoldableCard>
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
        </>
    );
}
