// Assumed: the "customers see it only while it is offered" hint shows on create only, as in the extra sheet (the spec words it for extras).
import * as React from "react";
import { Alert, Box, Button, CircularProgress, Switch, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import {
    ADMIN_HAIRLINE,
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../../_shared/components/adminStyles";
import { BRAND_SWITCH_SX, ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import type { UseAddonsResult } from "../../hooks/useAddons";
import { useToppingForm } from "../../hooks/useToppingForm";
import type { ToppingTO } from "../../types";
import { hasToppingErrors, shownError } from "../../utils/addonDraft";
import { NAME_MAX_LENGTH, OPTION_KEETA_DECIMALS, OUR_PRICE_DECIMALS } from "../../utils/menuRules";
import type { MoneyError } from "../../utils/menuRules";
import { canRemovePhoto } from "../../utils/photoDraft";
import { MenuPhotoField } from "../MenuPhotoField";

interface ToppingSheetProps {
    open: boolean;
    /** The drizzle to edit, as the list holds it; null for a new one. */
    topping: ToppingTO | null;
    addons: UseAddonsResult;
    onClose: () => void;
}

/** Everything the owner can set on a drizzle: a save is the whole drizzle at once. */
export function ToppingSheet({ open, topping, addons, onClose }: ToppingSheetProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={topping === null ? t("drizzle.addTitle") : t("drizzle.editTitle")}
            maxWidth={600}
            testId="menu-drizzle-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from a fresh draft. */}
            <ToppingForm topping={topping} addons={addons} onDone={onClose} />
        </ResponsiveSheet>
    );
}

interface ToppingFormProps {
    topping: ToppingTO | null;
    addons: UseAddonsResult;
    onDone: () => void;
}

function ToppingForm({ topping, addons, onDone }: ToppingFormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const form = useToppingForm({ topping, addons, onDone });
    const { draft, errors, attempted, readOnly } = form;
    const locked = readOnly || form.submitting;

    // D3: "required" waits for the first Save; a name that is too long or a malformed figure shows as typed.
    const shownName = shownError(errors.name, attempted);
    const nameText = form.nameServerError
        ?? (shownName !== null ? t(`validation.${shownName}`, { max: NAME_MAX_LENGTH }) : undefined);
    const figureText = (error: MoneyError | null, decimals: number): string | undefined => {
        const shown = shownError(error, attempted);
        return shown === null ? undefined : t(`validation.${shown}`, { decimals });
    };
    const priceText = figureText(errors.price, OUR_PRICE_DECIMALS);
    const keetaText = figureText(errors.keetaPrice, OPTION_KEETA_DECIMALS);
    const showFix = attempted && hasToppingErrors(errors);
    // A variable, not an inline literal: the typed slot has no index signature, so a literal would refuse data-testid.
    const offeredInput = { role: "switch", "aria-label": t("drizzle.offered"), "data-testid": "menu-drizzle-offered" };

    return (
        <Box data-testid="menu-drizzle-form">
            {form.error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="menu-drizzle-error">
                    {form.error}
                </Alert>
            )}
            {showFix && (
                <Alert severity="warning" sx={{ mb: 2 }} data-testid="menu-drizzle-fix">
                    {t("validation.fixFields")}
                </Alert>
            )}

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <TextField
                    label={t("drizzle.name")}
                    value={draft.name}
                    onChange={event => form.setField("name", event.target.value)}
                    error={nameText !== undefined}
                    helperText={nameText}
                    disabled={locked}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ "data-testid": "menu-drizzle-name" }}
                />
                <TextField
                    label={t("drizzle.nameAr")}
                    value={draft.nameAr}
                    onChange={event => form.setField("nameAr", event.target.value)}
                    disabled={locked}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ dir: "rtl", "data-testid": "menu-drizzle-name-ar" }}
                />
            </Box>

            <Box sx={{ mb: 2 }}>
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mb: 0.5 }}>
                    {t("drizzle.photo")}
                </Typography>
                <MenuPhotoField
                    preview={form.photo}
                    onUpload={form.uploadPhoto}
                    onRemove={canRemovePhoto(form.photo) ? form.removePhoto : undefined}
                    disabled={locked}
                    testId="menu-drizzle-photo"
                />
            </Box>

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <TextField
                    label={t("drizzle.price")}
                    value={draft.price}
                    onChange={event => form.setField("price", event.target.value)}
                    error={priceText !== undefined}
                    helperText={priceText}
                    disabled={locked}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ inputMode: "decimal", "data-testid": "menu-drizzle-price" }}
                />
                <TextField
                    label={t("drizzle.keetaPrice")}
                    value={draft.keetaPrice}
                    onChange={event => form.setField("keetaPrice", event.target.value)}
                    error={keetaText !== undefined}
                    helperText={keetaText}
                    disabled={locked}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ inputMode: "decimal", "data-testid": "menu-drizzle-keeta" }}
                />
            </Box>

            <Box sx={{ mb: 2 }}>
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 2,
                        border: `1px solid ${ADMIN_HAIRLINE}`,
                        borderRadius: 3,
                        px: 2,
                        py: 0.5,
                    }}
                >
                    <Typography sx={{ fontWeight: 600, fontSize: "0.95rem", color: ADMIN_TEXT }}>{t("drizzle.offered")}</Typography>
                    <Switch
                        checked={draft.available}
                        disabled={locked}
                        onChange={(_, next) => form.setField("available", next)}
                        // Passing slotProps.input replaces MUI's own role="switch", so it is restated.
                        slotProps={{ input: offeredInput }}
                        sx={BRAND_SWITCH_SX}
                    />
                </Box>
                {form.creating && (
                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mt: 0.75 }} data-testid="menu-drizzle-offered-hint">
                        {t("drizzle.offeredHint")}
                    </Typography>
                )}
            </Box>

            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
                <Box>
                    {!form.creating && !readOnly && (
                        <Button color="error" onClick={form.askArchive} disabled={form.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-drizzle-archive">
                            {t("common.archive")}
                        </Button>
                    )}
                    {readOnly && (
                        <Button onClick={form.askRestore} disabled={form.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-drizzle-restore">
                            {t("common.restore")}
                        </Button>
                    )}
                </Box>
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Button onClick={onDone} disabled={form.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-drizzle-cancel">
                        {t("common.cancel")}
                    </Button>
                    {!readOnly && (
                        <Button
                            variant="contained"
                            disableElevation
                            onClick={() => void form.submit()}
                            disabled={form.submitting}
                            startIcon={form.submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                            sx={ADMIN_PRIMARY_BUTTON_SX}
                            data-testid="menu-drizzle-save"
                        >
                            {t("common.save")}
                        </Button>
                    )}
                </Box>
            </Box>

            <ConfirmSheet
                open={form.confirming === "archive"}
                title={t("drizzle.archiveTitle")}
                message={t("drizzle.archiveMessage", { name: topping?.name ?? "" })}
                confirmLabel={t("common.archive")}
                cancelLabel={t("common.cancel")}
                busy={form.submitting}
                error={form.actionError}
                onConfirm={() => void form.confirmAction()}
                onCancel={form.cancelConfirm}
                testId="menu-drizzle-archive-sheet"
            />
            <ConfirmSheet
                open={form.confirming === "restore"}
                title={t("drizzle.restoreTitle")}
                message={t("drizzle.restoreMessage", { name: topping?.name ?? "" })}
                confirmLabel={t("common.restore")}
                cancelLabel={t("common.cancel")}
                busy={form.submitting}
                error={form.actionError}
                onConfirm={() => void form.confirmAction()}
                onCancel={form.cancelConfirm}
                testId="menu-drizzle-restore-sheet"
            />
        </Box>
    );
}
