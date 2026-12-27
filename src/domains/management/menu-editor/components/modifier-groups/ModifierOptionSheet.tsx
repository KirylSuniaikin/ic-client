import * as React from "react";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Alert, Box, Button, CircularProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { ADMIN_PILL_BUTTON_SX, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { SheetFooter } from "../../../_shared/components/SheetFooter";
import InfoHint from "../../../statistics/components/business/InfoHint";
import { useModifierOptionForm } from "../../hooks/useModifierOptionForm";
import { useNamedSheet } from "../../hooks/useNamedSheet";
import type { NamedSheetBody } from "../../hooks/useNamedSheet";
import { useModifierTargets } from "../../hooks/useModifierTargets";
import type { ModifierOptionTO } from "../../modifierGroupTypes";
import { shownError } from "../../utils/addonDraft";
import { NAME_MAX_LENGTH } from "../../utils/menuRules";
import { hasOptionErrors, isOptionLocked } from "../../utils/modifierOptionDraft";
import type { OptionGroupContext } from "../../utils/modifierOptionDraft";
import type { OptionInlineEdit } from "../../utils/optionInlineEdits";
import { hasStoredPhoto } from "../../utils/photoDraft";
import { MenuPhotoField } from "../MenuPhotoField";
import { BuiltInMark } from "./BuiltInMark";
import { DiscardSheet } from "./DiscardSheet";
import { NameFields } from "./NameFields";
import { NamePencil } from "./NamePencil";
import { OptionBranchSwitches } from "./OptionBranchSwitches";
import { OptionPriceFields } from "./OptionPriceFields";
import { OptionRecipeField } from "./OptionRecipeField";

interface ModifierOptionSheetProps {
    open: boolean;
    groupId: number;
    /** The option to edit, as the group sheet's list holds it; null for a new one. */
    option: ModifierOptionTO | null;
    context: OptionGroupContext;
    /** A price or switch changed in the group's list and not saved yet: the sheet opens with it. */
    edit?: OptionInlineEdit;
    /** The server's answer to a write, for the group sheet's list. */
    onSaved: (option: ModifierOptionTO) => void;
    onClose: () => void;
}

/** Everything a manager can set on one option of a group: names, photo, badge, default and prices. */
export function ModifierOptionSheet({ open, groupId, option, context, edit, onSaved, onClose }: ModifierOptionSheetProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { title, toggleNames, requestClose, body } = useNamedSheet(onClose);
    return (
        <ResponsiveSheet
            open={open}
            onClose={requestClose}
            title={title ?? (option === null ? t("modifierGroups.option.addTitle") : t("modifierGroups.option.editTitle"))}
            titleAction={option === null ? undefined : <NamePencil open={body.namesOpen} onToggle={toggleNames} testId="menu-modifier-option-edit-name" />}
            maxWidth={600}
            testId="menu-modifier-option-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from a fresh draft. */}
            <OptionForm groupId={groupId} option={option} context={context} edit={edit} sheet={body} onSaved={onSaved} onDone={onClose} />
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
    /** A price or switch changed in the group's list and not saved yet: the sheet opens with it. */
    edit?: OptionInlineEdit;
    onSaved: (option: ModifierOptionTO) => void;
    sheet: NamedSheetBody;
    onDone: () => void;
}

function OptionForm({ groupId, option, context, edit, sheet, onSaved, onDone }: OptionFormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const form = useModifierOptionForm({ groupId, option, context, edit, onSaved, onDone });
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
    const [discarding, setDiscarding] = useState(false);
    const { start, setTitle, closeGuard } = sheet;
    // The names are all that can be changed on a built-in option, so they are not hidden behind the pencil there.
    const openNames = form.creating || lockedFields;
    useLayoutEffect(() => start(null, openNames), [start, openNames]);
    const title = form.creating ? null : draft.name.trim() || option?.name || null;
    useLayoutEffect(() => setTitle(title), [setTitle, title]);
    useEffect(() => {
        closeGuard.current = () => {
            if (busy) return;
            if (form.dirty) setDiscarding(true);
            else onDone();
        };
        return () => {
            closeGuard.current = null;
        };
    });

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

            {(sheet.namesOpen || nameText !== undefined) && (
                <NameFields
                    name={draft.name}
                    nameAr={draft.nameAr}
                    nameError={nameText}
                    disabled={namesLocked}
                    onName={value => form.setText("name", value)}
                    onNameAr={value => form.setText("nameAr", value)}
                    testIdPrefix="menu-modifier-option"
                />
            )}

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

            <SheetFooter
                testId="menu-modifier-option-footer"
                summary={
                    !form.creating && !readOnly && !lockedFields ? (
                        <Button
                            color="error"
                            onClick={() => void form.askArchive()}
                            disabled={busy}
                            sx={{ ...ADMIN_PILL_BUTTON_SX, minHeight: 40, px: 1.5 }}
                            data-testid="menu-modifier-option-archive"
                        >
                            {t("common.archive")}
                        </Button>
                    ) : undefined
                }
            >
                {readOnly ? (
                    <Button
                        variant="contained"
                        disableElevation
                        onClick={form.askRestore}
                        disabled={busy}
                        sx={{ ...ADMIN_PRIMARY_BUTTON_SX, minHeight: 44 }}
                        data-testid="menu-modifier-option-restore"
                    >
                        {t("common.restore")}
                    </Button>
                ) : (
                    <Button
                        variant="contained"
                        disableElevation
                        onClick={() => void form.submit()}
                        disabled={busy}
                        startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}
                        sx={{ ...ADMIN_PRIMARY_BUTTON_SX, minHeight: 44 }}
                        data-testid="menu-modifier-option-save"
                    >
                        {t("common.save")}
                    </Button>
                )}
            </SheetFooter>

            <DiscardSheet open={discarding} onDiscard={onDone} onKeep={() => setDiscarding(false)} testId="menu-modifier-option-discard-sheet" />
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
