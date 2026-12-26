import * as React from "react";
import { useMemo } from "react";
import { Alert, Box, Button, CircularProgress, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_PILL_BUTTON_SX, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import InfoHint from "../../../statistics/components/business/InfoHint";
import { useModifierOptionForm } from "../../hooks/useModifierOptionForm";
import { useModifierTargets } from "../../hooks/useModifierTargets";
import type { ModifierOptionTO } from "../../modifierGroupTypes";
import { shownError } from "../../utils/addonDraft";
import { NAME_MAX_LENGTH } from "../../utils/menuRules";
import { hasOptionErrors, isOptionLocked } from "../../utils/modifierOptionDraft";
import type { OptionGroupContext } from "../../utils/modifierOptionDraft";
import { hasStoredPhoto } from "../../utils/photoDraft";
import { MenuPhotoField } from "../MenuPhotoField";
import { BuiltInMark } from "./BuiltInMark";
import { OptionBranchSwitches } from "./OptionBranchSwitches";
import { OptionPriceFields } from "./OptionPriceFields";
import { OptionRecipeField } from "./OptionRecipeField";
import { TranslateButton } from "./TranslateButton";

interface ModifierOptionSheetProps {
    open: boolean;
    groupId: number;
    /** The option to edit, as the group sheet's list holds it; null for a new one. */
    option: ModifierOptionTO | null;
    context: OptionGroupContext;
    /** The server's answer to a write, for the group sheet's list. */
    onSaved: (option: ModifierOptionTO) => void;
    onClose: () => void;
}

/** Everything a manager can set on one option of a group: names, photo, badge, default and prices. */
export function ModifierOptionSheet({ open, groupId, option, context, onSaved, onClose }: ModifierOptionSheetProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={option === null ? t("modifierGroups.option.addTitle") : t("modifierGroups.option.editTitle")}
            maxWidth={600}
            testId="menu-modifier-option-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from a fresh draft. */}
            <OptionForm groupId={groupId} option={option} context={context} onSaved={onSaved} onDone={onClose} />
        </ResponsiveSheet>
    );
}

interface SwitchRowProps {
    label: string;
    checked: boolean;
    disabled: boolean;
    onChange: (next: boolean) => void;
    testId: string;
}

function SwitchRow({ label, checked, disabled, onChange, testId }: SwitchRowProps): React.JSX.Element {
    return (
        <Box component="label" sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0, cursor: disabled ? "default" : "pointer" }}>
            <AdminSwitch size="small" checked={checked} disabled={disabled} onChange={onChange} ariaLabel={label} testId={testId} />
            <Typography variant="body2" sx={{ color: ADMIN_TEXT, wordBreak: "break-word" }}>{label}</Typography>
        </Box>
    );
}

interface OptionFormProps {
    groupId: number;
    option: ModifierOptionTO | null;
    context: OptionGroupContext;
    onSaved: (option: ModifierOptionTO) => void;
    onDone: () => void;
}

function OptionForm({ groupId, option, context, onSaved, onDone }: OptionFormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const form = useModifierOptionForm({ groupId, option, context, onSaved, onDone });
    // Read when the recipe picker is first opened, not with the sheet.
    const targets = useModifierTargets();
    const { draft, errors, attempted, readOnly } = form;
    const busy = form.submitting || form.warnConfirm.busy;
    // An archived option is read-only except Restore; a locked group lets only the names through.
    const lockedFields = isOptionLocked(context);
    const namesLocked = readOnly || busy;
    const fieldsLocked = namesLocked || lockedFields;
    const warnings = useMemo(() => form.warnConfirm.warnings.map(warning => warning.message), [form.warnConfirm.warnings]);

    // "required" waits for the first Save; a name that is too long or a malformed figure shows as typed.
    const shownName = shownError(errors.name, attempted);
    const nameText = form.nameServerError ?? (shownName !== null ? t(`validation.${shownName}`, { max: NAME_MAX_LENGTH }) : undefined);
    const showFix = attempted && hasOptionErrors(errors);
    const archiveMessage = [t("modifierGroups.option.archiveMessage", { name: option?.name ?? "" }), ...form.archiveWarnings].join(" ");

    return (
        <Box data-testid="menu-modifier-option-form" sx={{ minWidth: 0 }}>
            {form.error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="menu-modifier-option-error">
                    {form.error}
                </Alert>
            )}
            {showFix && (
                <Alert severity="warning" sx={{ mb: 2 }} data-testid="menu-modifier-option-fix">
                    {t("validation.fixFields")}
                </Alert>
            )}
            {lockedFields && (
                <BuiltInMark reason={t("modifierGroups.locked.system")} testId="menu-modifier-option-readonly-note" />
            )}

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <TextField
                    label={t("modifierGroups.option.name")}
                    value={draft.name}
                    onChange={event => form.setText("name", event.target.value)}
                    error={nameText !== undefined}
                    helperText={nameText}
                    disabled={namesLocked}
                    InputLabelProps={{ shrink: true }}
                    sx={{ ...ROUNDED_FIELD_SX, minWidth: 0 }}
                    inputProps={{ "data-testid": "menu-modifier-option-name" }}
                />
                <Box sx={{ minWidth: 0 }}>
                    <TextField
                        label={t("modifierGroups.option.nameAr")}
                        value={draft.nameAr}
                        onChange={event => form.setText("nameAr", event.target.value)}
                        disabled={namesLocked}
                        fullWidth
                        InputLabelProps={{ shrink: true }}
                        sx={ROUNDED_FIELD_SX}
                        inputProps={{ dir: "rtl", "data-testid": "menu-modifier-option-name-ar" }}
                    />
                    <Box sx={{ mt: 0.75 }}>
                        <TranslateButton source={draft.name} onTranslated={arabic => form.setText("nameAr", arabic)} disabled={namesLocked} />
                    </Box>
                </Box>
            </Box>

            <Box sx={{ mb: 2 }}>
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mb: 0.5 }}>
                    {t("modifierGroups.option.photo")}
                </Typography>
                <MenuPhotoField
                    preview={form.photo}
                    onUpload={form.uploadPhoto}
                    onRemove={hasStoredPhoto(option?.photo ?? null, draft.photo) ? form.removePhoto : undefined}
                    disabled={fieldsLocked}
                    testId="menu-modifier-option-photo"
                />
            </Box>

            <Box sx={{ mb: 2 }}>
                <SwitchRow
                    label={t("modifierGroups.option.isNew")}
                    checked={draft.isNew}
                    disabled={fieldsLocked}
                    onChange={next => form.setFlag("isNew", next)}
                    testId="menu-modifier-option-new"
                />
            </Box>

            <Box sx={{ mb: 2 }}>
                <SwitchRow
                    label={t("modifierGroups.option.isDefault")}
                    checked={draft.isDefault}
                    disabled={fieldsLocked}
                    onChange={next => form.setFlag("isDefault", next)}
                    testId="menu-modifier-option-default"
                />
                {errors.defaultsAboveMax && (
                    <Typography variant="caption" color="error" sx={{ display: "block", mt: 0.5 }} data-testid="menu-modifier-option-default-error">
                        {t("modifierGroups.option.validation.defaultsAboveMax")}
                    </Typography>
                )}
            </Box>

            <Box sx={{ mb: 2 }}>
                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, mb: 0.75 }}>{t("modifierGroups.option.prices")}</Typography>
                <OptionPriceFields
                    prices={draft.prices}
                    errors={errors.prices}
                    attempted={attempted}
                    disabled={fieldsLocked}
                    sizeNeededText={errors.sizeNeeded && attempted ? t("modifierGroups.option.validation.sizeNeeded") : undefined}
                    onChange={form.setPriceField}
                    onOffered={form.setOffered}
                />
            </Box>

            <Box sx={{ mb: 2 }}>
                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, mb: 0.75 }}>{t("modifierGroups.option.recipe")}</Typography>
                <OptionRecipeField
                    recipe={draft.recipe}
                    errors={errors.recipe}
                    pricing={context.pricing}
                    targets={targets}
                    attempted={attempted}
                    disabled={fieldsLocked}
                    onAdd={form.addRecipeLine}
                    onAmount={form.setRecipeAmount}
                    onRemove={form.removeRecipeLine}
                />
            </Box>

            {form.creating && (
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 2 }} data-testid="menu-modifier-option-branches-hint">
                    <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT }}>{t("modifierGroups.option.branches")}</Typography>
                    <InfoHint text={t("modifierGroups.option.branchesOnCreate")} label={t("modifierGroups.option.branches")} />
                </Box>
            )}
            {!form.creating && !readOnly && context.kind !== "SYSTEM" && (
                <Box sx={{ mb: 2 }}>
                    <OptionBranchSwitches
                        branches={form.branches}
                        allBranches={form.allBranches}
                        disabled={busy}
                        error={form.branchError}
                        onBranch={form.setBranchAvailable}
                        onAll={form.setAllBranches}
                    />
                </Box>
            )}

            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
                <Box>
                    {!form.creating && !readOnly && !lockedFields && (
                        <Button color="error" onClick={() => void form.askArchive()} disabled={busy} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-modifier-option-archive">
                            {t("common.archive")}
                        </Button>
                    )}
                    {readOnly && (
                        <Button onClick={form.askRestore} disabled={busy} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-modifier-option-restore">
                            {t("common.restore")}
                        </Button>
                    )}
                </Box>
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Button onClick={onDone} disabled={busy} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-modifier-option-cancel">
                        {t("common.cancel")}
                    </Button>
                    {!readOnly && (
                        <Button
                            variant="contained"
                            disableElevation
                            onClick={() => void form.submit()}
                            disabled={busy}
                            startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}
                            sx={ADMIN_PRIMARY_BUTTON_SX}
                            data-testid="menu-modifier-option-save"
                        >
                            {t("common.save")}
                        </Button>
                    )}
                </Box>
            </Box>

            <ConfirmSheet
                open={form.warnConfirm.open}
                title={t("modifierGroups.warn.title")}
                message={warnings.join(" ")}
                confirmLabel={t("modifierGroups.warn.confirm")}
                cancelLabel={t("modifierGroups.warn.back")}
                busy={form.warnConfirm.busy}
                error={null}
                onConfirm={form.warnConfirm.confirm}
                onCancel={form.warnConfirm.cancel}
                testId="menu-modifier-option-warn-sheet"
            />
            <ConfirmSheet
                open={form.confirming === "archive"}
                title={t("modifierGroups.option.archiveTitle")}
                message={archiveMessage}
                confirmLabel={t("common.archive")}
                cancelLabel={t("common.cancel")}
                busy={form.submitting}
                error={form.actionError}
                onConfirm={() => void form.confirmAction()}
                onCancel={form.cancelConfirm}
                testId="menu-modifier-option-archive-sheet"
            />
            <ConfirmSheet
                open={form.confirming === "restore"}
                title={t("modifierGroups.option.restoreTitle")}
                message={t("modifierGroups.option.restoreMessage", { name: option?.name ?? "" })}
                confirmLabel={t("common.restore")}
                cancelLabel={t("common.cancel")}
                busy={form.submitting}
                error={form.actionError}
                onConfirm={() => void form.confirmAction()}
                onCancel={form.cancelConfirm}
                testId="menu-modifier-option-restore-sheet"
            />
        </Box>
    );
}
