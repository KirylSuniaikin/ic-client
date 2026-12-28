import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, Dialog, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import { ManagementTopBar } from "../../../_shared/components/ManagementTopBar";
import {
    ADMIN_CARD_SX,
    ADMIN_HAIRLINE,
    ADMIN_PAGE_BG,
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
} from "../../../_shared/components/adminStyles";
import InfoHint from "../../../statistics/components/business/InfoHint";
import { useIngredientStore } from "../../context/IngredientStoreContext";
import { useCostPreview } from "../../hooks/useCostPreview";
import { useItemRecipe } from "../../hooks/useItemRecipe";
import type { RecipeItemTO } from "../../types";
import { builtInLabelKey } from "../../utils/menuRules";
import { hasStoredPhoto, itemPhotoPreview } from "../../utils/photoDraft";
import { MenuPhotoField } from "../MenuPhotoField";
import { CostLine, CostProblems } from "../recipe/CostPanel";
import { RecipeGrid, useRecipeFlagsInfo } from "../recipe/RecipeGrid";

interface ItemRecipeEditorProps {
    open: boolean;
    groupId: number;
    /** The item's name as the list has it, for the title before the item is read. */
    name: string;
    /** Called with the server's answer after a save. */
    onSaved: (saved: RecipeItemTO) => void;
    onClose: () => void;
}

/**
 * The full-screen editor of one item's photo and recipe: nothing else of the item. Closing with
 * unsaved changes asks first, whether through Back, Cancel or Escape.
 */
export function ItemRecipeEditor({ open, groupId, name, onSaved, onClose }: ItemRecipeEditorProps): React.JSX.Element {
    // The body puts its guarded close here, so the dialog's own Escape goes through the same check as Back.
    const closeGuard = useRef<((fromEscape?: boolean) => void) | null>(null);
    return (
        <Dialog
            fullScreen
            open={open}
            onClose={(_, reason) => (closeGuard.current ?? onClose)(reason === "escapeKeyDown")}
            PaperProps={{ sx: { backgroundColor: ADMIN_PAGE_BG } }}
            data-testid="menu-recipe-editor"
        >
            {/* The dialog mounts its body only while open, so every opening reads the recipe afresh. */}
            <ItemRecipeEditorBody groupId={groupId} name={name} onSaved={onSaved} onClose={onClose} closeGuard={closeGuard} />
        </Dialog>
    );
}

interface ItemRecipeEditorBodyProps extends Omit<ItemRecipeEditorProps, "open"> {
    closeGuard: React.MutableRefObject<((fromEscape?: boolean) => void) | null>;
}

function ItemRecipeEditorBody({ groupId, name, onSaved, onClose, closeGuard }: ItemRecipeEditorBodyProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const form = useItemRecipe(groupId, onSaved);
    const ingredientStore = useIngredientStore();
    const preview = useCostPreview(form.costRequest, ingredientStore.version);
    const [discarding, setDiscarding] = useState(false);

    // One way out for Back, Cancel and Escape. A save in flight cannot be walked away from.
    const [escapePending, setEscapePending] = useState(false);
    const requestClose = (fromEscape: boolean = false): void => {
        if (form.submitting) return;
        // A figure still being typed reaches the draft only on blur, so Escape commits it first and decides on the
        // next render, when the dirty check can see it.
        const focused = document.activeElement;
        if (fromEscape && focused instanceof HTMLInputElement && focused.closest('[data-testid="menu-recipe-editor"]') !== null) {
            focused.blur();
            setEscapePending(true);
            return;
        }
        if (form.dirty) {
            setDiscarding(true);
            return;
        }
        onClose();
    };
    useEffect(() => {
        if (!escapePending) return;
        setEscapePending(false);
        requestClose();
    }, [escapePending]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        closeGuard.current = requestClose;
        return () => {
            closeGuard.current = null;
        };
    });

    const { item } = form;
    const hasRecipe = item !== null && item.hasRecipe;
    const rule = {
        hasRecipe,
        // Nothing to explain before the item is read.
        removableShown: item === null || item.removableShown,
        builtIn: item !== null && builtInLabelKey(item.category) !== null,
    };
    const flagsInfo = useRecipeFlagsInfo(rule);
    const title = item?.name ?? name;
    const buttons = (
        <>
            <Button
                onClick={() => requestClose()}
                disabled={form.submitting}
                // A phone has Back in the top bar; the footer's width goes to Save.
                sx={{ ...ADMIN_PILL_BUTTON_SX, display: { xs: "none", sm: "inline-flex" } }}
                data-testid="menu-recipe-cancel"
            >
                {t("common.cancel")}
            </Button>
            <Button
                variant="contained"
                disableElevation
                onClick={() => void form.submit()}
                disabled={form.submitting}
                startIcon={form.submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                sx={{ ...ADMIN_PRIMARY_BUTTON_SX, minHeight: 44, flex: { xs: 1, sm: "none" } }}
                data-testid="menu-recipe-submit"
            >
                {t("itemRecipe.save")}
            </Button>
        </>
    );

    return (
        <>
            <ManagementTopBar
                title={title}
                titleSlot={
                    // The bar's own title is cut to one line; an item's long name wraps.
                    <Typography variant="h6" component="h1" sx={{ fontWeight: 700, lineHeight: 1.2, minWidth: 0, overflowWrap: "anywhere" }}>
                        {title}
                    </Typography>
                }
                onBack={() => requestClose()}
                actions={flagsInfo !== undefined && <InfoHint text={flagsInfo} label={title} />}
            />
            <Box
                sx={{
                    flexGrow: 1,
                    width: "100%",
                    maxWidth: 900,
                    mx: "auto",
                    px: { xs: 1.5, sm: 3 },
                    py: { xs: 1.5, sm: 2.5 },
                    boxSizing: "border-box",
                    "& .MuiOutlinedInput-root": { borderRadius: "12px" },
                    "& .MuiAlert-root": { borderRadius: "12px" },
                }}
            >
                {item === null && form.loadError === null && (
                    <Box sx={{ display: "grid", placeItems: "center", py: 6 }} data-testid="menu-recipe-editor-loading">
                        <CircularProgress size={28} />
                    </Box>
                )}
                {form.loadError !== null && (
                    <Alert
                        severity="error"
                        data-testid="menu-recipe-load-error"
                        action={
                            <Button color="inherit" size="small" onClick={form.retryLoad} data-testid="menu-recipe-load-retry">
                                {t("common.retry")}
                            </Button>
                        }
                    >
                        {t("itemRecipe.loadFailed", { error: form.loadError })}
                    </Alert>
                )}
                {item !== null && (
                    <>
                        {form.submitError !== null && (
                            <Alert severity="error" sx={{ mb: 2 }} data-testid="menu-recipe-save-error">
                                {form.submitError}
                            </Alert>
                        )}
                        {form.attempted && form.errors.size > 0 && (
                            <Alert severity="warning" sx={{ mb: 2 }} data-testid="menu-recipe-fix">
                                {t("validation.fixFields")}
                            </Alert>
                        )}
                        <Box sx={{ ...ADMIN_CARD_SX, mb: 2 }}>
                            <MenuPhotoField
                                preview={itemPhotoPreview(item.name, item.photo, form.photo)}
                                onUpload={form.uploadPhoto}
                                onRemove={hasStoredPhoto(item.photo, form.photo) ? form.removePhoto : undefined}
                                disabled={form.submitting}
                                testId="menu-recipe-photo"
                            />
                        </Box>
                        <RecipeGrid
                            variant="page"
                            recipe={form.recipe}
                            sizeKeys={form.sizes.map(row => row.key)}
                            rule={rule}
                            errors={form.errors}
                            showErrors={form.attempted}
                            disabled={form.submitting}
                            onAdd={form.addIngredient}
                            onRemove={form.removeIngredient}
                            onReorder={form.reorderIngredients}
                            onCommitAmount={form.commitAmount}
                            onShown={form.setShown}
                            onRemovable={form.setRemovable}
                        />
                        {hasRecipe && (
                            <Box sx={{ mt: 1.5 }}>
                                <CostProblems preview={preview} />
                            </Box>
                        )}
                    </>
                )}
            </Box>

            {item !== null && (
                <Box
                    sx={{
                        position: "sticky",
                        bottom: 0,
                        zIndex: 2,
                        bgcolor: "#fff",
                        borderTop: `1px solid ${ADMIN_HAIRLINE}`,
                        px: { xs: 1.5, sm: 3 },
                        pt: 1,
                        pb: "calc(12px + env(safe-area-inset-bottom))",
                    }}
                    data-testid="menu-recipe-footer"
                >
                    <Box sx={{ maxWidth: 852, mx: "auto" }}>
                        {hasRecipe ? (
                            <CostLine sizes={form.sizes} preview={preview}>
                                {buttons}
                            </CostLine>
                        ) : (
                            <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>{buttons}</Box>
                        )}
                    </Box>
                </Box>
            )}

            <ConfirmSheet
                open={discarding}
                title={t("itemRecipe.discardTitle")}
                message={t("itemRecipe.discardMessage")}
                confirmLabel={t("common.discard")}
                cancelLabel={t("common.keepEditing")}
                busy={false}
                error={null}
                onConfirm={onClose}
                onCancel={() => setDiscarding(false)}
                testId="menu-recipe-discard-sheet"
            />
        </>
    );
}
