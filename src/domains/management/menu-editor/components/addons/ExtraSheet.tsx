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
import { useExtraForm } from "../../hooks/useExtraForm";
import type { ExtraGroupTO } from "../../types";
import { hasExtraErrors, shownError } from "../../utils/addonDraft";
import { sizeLabelKey } from "../../utils/menuLabels";
import { NAME_MAX_LENGTH, OPTION_KEETA_DECIMALS, OUR_PRICE_DECIMALS, PIZZA_SIZES } from "../../utils/menuRules";
import type { MoneyError } from "../../utils/menuRules";
import { canRemovePhoto } from "../../utils/photoDraft";
import { MenuPhotoField } from "../MenuPhotoField";

interface ExtraSheetProps {
    open: boolean;
    /** The extra to edit, as the list holds it; null for a new one. */
    extra: ExtraGroupTO | null;
    addons: UseAddonsResult;
    onClose: () => void;
}

/** Everything the owner can set on an extra: a save is the whole extra at once, all three sizes. */
export function ExtraSheet({ open, extra, addons, onClose }: ExtraSheetProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={extra === null ? t("extra.addTitle") : t("extra.editTitle")}
            maxWidth={600}
            testId="menu-extra-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from a fresh draft. */}
            <ExtraForm extra={extra} addons={addons} onDone={onClose} />
        </ResponsiveSheet>
    );
}

interface ExtraFormProps {
    extra: ExtraGroupTO | null;
    addons: UseAddonsResult;
    onDone: () => void;
}

function ExtraForm({ extra, addons, onDone }: ExtraFormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const form = useExtraForm({ extra, addons, onDone });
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
    const showFix = attempted && hasExtraErrors(errors);

    return (
        <Box data-testid="menu-extra-form">
            {form.error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="menu-extra-error">
                    {form.error}
                </Alert>
            )}
            {showFix && (
                <Alert severity="warning" sx={{ mb: 2 }} data-testid="menu-extra-fix">
                    {t("validation.fixFields")}
                </Alert>
            )}

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: form.renamed ? 1 : 2 }}>
                <TextField
                    label={t("extra.name")}
                    value={draft.name}
                    onChange={event => form.setField("name", event.target.value)}
                    error={nameText !== undefined}
                    helperText={nameText}
                    disabled={locked}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ "data-testid": "menu-extra-name" }}
                />
                <TextField
                    label={t("extra.nameAr")}
                    value={draft.nameAr}
                    onChange={event => form.setField("nameAr", event.target.value)}
                    disabled={locked}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ dir: "rtl", "data-testid": "menu-extra-name-ar" }}
                />
            </Box>
            {form.renamed && (
                <Alert severity="warning" sx={{ mb: 2 }} data-testid="menu-extra-rename-warning">
                    {t("extra.renameWarning")}
                </Alert>
            )}

            <Box sx={{ mb: 2 }}>
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mb: 0.5 }}>
                    {t("extra.photo")}
                </Typography>
                <MenuPhotoField
                    preview={form.photo}
                    onUpload={form.uploadPhoto}
                    onRemove={canRemovePhoto(form.photo) ? form.removePhoto : undefined}
                    disabled={locked}
                    testId="menu-extra-photo"
                />
            </Box>

            <Box sx={{ mb: 2 }}>
                <Box
                    role="group"
                    aria-label={t("extra.prices")}
                    sx={{
                        display: "grid",
                        gridTemplateColumns: "auto minmax(0, 1fr) minmax(0, 1fr) auto",
                        columnGap: 1.5,
                        rowGap: 1,
                        alignItems: "start",
                        border: `1px solid ${ADMIN_HAIRLINE}`,
                        borderRadius: 3,
                        p: 1.5,
                    }}
                >
                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("extra.sizeHeading")}</Typography>
                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("extra.priceHeading")}</Typography>
                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("extra.keetaHeading")}</Typography>
                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("extra.offeredHeading")}</Typography>
                    {PIZZA_SIZES.map(size => {
                        const row = draft.sizes.find(candidate => candidate.size === size);
                        if (row === undefined) return null;
                        const sizeErrors = errors.sizes[size];
                        const sizeName = t(sizeLabelKey(size));
                        const priceText = figureText(sizeErrors.price, OUR_PRICE_DECIMALS);
                        const keetaText = figureText(sizeErrors.keetaPrice, OPTION_KEETA_DECIMALS);
                        // A variable, not an inline literal: the typed slot has no index signature, so a literal would refuse data-testid.
                        const offeredInput = {
                            role: "switch",
                            "aria-label": t("extra.offeredLabel", { size: sizeName }),
                            "data-testid": `menu-extra-offered-${size}`,
                        };
                        return (
                            <React.Fragment key={size}>
                                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, lineHeight: "40px" }}>{sizeName}</Typography>
                                <TextField
                                    size="small"
                                    value={row.price}
                                    onChange={event => form.setSizeField(size, "price", event.target.value)}
                                    error={priceText !== undefined}
                                    helperText={priceText}
                                    disabled={locked}
                                    sx={ROUNDED_FIELD_SX}
                                    inputProps={{
                                        inputMode: "decimal",
                                        "aria-label": t("extra.priceLabel", { size: sizeName }),
                                        "data-testid": `menu-extra-price-${size}`,
                                    }}
                                />
                                <TextField
                                    size="small"
                                    value={row.keetaPrice}
                                    onChange={event => form.setSizeField(size, "keetaPrice", event.target.value)}
                                    error={keetaText !== undefined}
                                    helperText={keetaText}
                                    disabled={locked}
                                    sx={ROUNDED_FIELD_SX}
                                    inputProps={{
                                        inputMode: "decimal",
                                        "aria-label": t("extra.keetaLabel", { size: sizeName }),
                                        "data-testid": `menu-extra-keeta-${size}`,
                                    }}
                                />
                                <Switch
                                    checked={row.available}
                                    disabled={locked}
                                    onChange={(_, next) => form.setOffered(size, next)}
                                    // Passing slotProps.input replaces MUI's own role="switch", so it is restated.
                                    slotProps={{ input: offeredInput }}
                                    sx={BRAND_SWITCH_SX}
                                />
                            </React.Fragment>
                        );
                    })}
                </Box>
                {form.creating && (
                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mt: 0.75 }} data-testid="menu-extra-offered-hint">
                        {t("extra.offeredHint")}
                    </Typography>
                )}
            </Box>

            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
                <Box>
                    {!form.creating && !readOnly && (
                        <Button color="error" onClick={form.askArchive} disabled={form.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-extra-archive">
                            {t("common.archive")}
                        </Button>
                    )}
                    {readOnly && (
                        <Button onClick={form.askRestore} disabled={form.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-extra-restore">
                            {t("common.restore")}
                        </Button>
                    )}
                </Box>
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Button onClick={onDone} disabled={form.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-extra-cancel">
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
                            data-testid="menu-extra-save"
                        >
                            {t("common.save")}
                        </Button>
                    )}
                </Box>
            </Box>

            <ConfirmSheet
                open={form.confirming === "archive"}
                title={t("extra.archiveTitle")}
                message={t("extra.archiveMessage", { name: extra?.name ?? "" })}
                confirmLabel={t("common.archive")}
                cancelLabel={t("common.cancel")}
                busy={form.submitting}
                error={form.actionError}
                onConfirm={() => void form.confirmAction()}
                onCancel={form.cancelConfirm}
                testId="menu-extra-archive-sheet"
            />
            <ConfirmSheet
                open={form.confirming === "restore"}
                title={t("extra.restoreTitle")}
                message={t("extra.restoreMessage", { name: extra?.name ?? "" })}
                confirmLabel={t("common.restore")}
                cancelLabel={t("common.cancel")}
                busy={form.submitting}
                error={form.actionError}
                onConfirm={() => void form.confirmAction()}
                onCancel={form.cancelConfirm}
                testId="menu-extra-restore-sheet"
            />
        </Box>
    );
}
