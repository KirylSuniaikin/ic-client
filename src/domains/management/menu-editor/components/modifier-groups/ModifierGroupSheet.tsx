import * as React from "react";
import { useEffect } from "react";
import { Alert, Box, Button, CircularProgress, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { AdminSegmentedControl } from "../../../_shared/components/AdminSegmentedControl";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import {
    ADMIN_HAIRLINE,
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import { useModifierGroupForm } from "../../hooks/useModifierGroupForm";
import type { UseModifierGroupFormResult } from "../../hooks/useModifierGroupForm";
import type { UseModifierGroupsResult } from "../../hooks/useModifierGroups";
import { useModifierTargets } from "../../hooks/useModifierTargets";
import type { ModifierGroupTO } from "../../modifierGroupTypes";
import { shownError } from "../../utils/addonDraft";
import { NAME_MAX_LENGTH } from "../../utils/menuRules";
import { describePerOption, describeRule } from "../../utils/modifierGroupText";
import type { TextRef } from "../../utils/modifierGroupText";
import { GroupAppliesToField } from "./GroupAppliesToField";
import { GroupOptionList } from "./GroupOptionList";
import { TranslateButton } from "./TranslateButton";

interface ModifierGroupSheetProps {
    open: boolean;
    /** The group to edit; null for a new one. */
    groupId: number | null;
    list: Pick<UseModifierGroupsResult, "patch">;
    onClose: () => void;
}

/** Everything the owner can set on a modifier group. The options open in their own sheet (a later step). */
export function ModifierGroupSheet({ open, groupId, list, onClose }: ModifierGroupSheetProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={groupId === null ? t("modifierGroups.sheet.addTitle") : t("modifierGroups.sheet.editTitle")}
            maxWidth={600}
            testId="menu-modifier-group-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from a fresh draft. */}
            <GroupForm groupId={groupId} list={list} onDone={onClose} />
        </ResponsiveSheet>
    );
}

/** The one line that says why a built-in group is partly read-only: system, then legacy, then remove. */
function lockedReason(group: ModifierGroupTO | null): string | null {
    if (group === null) return null;
    if (group.kind === "SYSTEM") return "modifierGroups.locked.system";
    if (group.legacy !== null) return "modifierGroups.locked.legacy";
    if (group.kind === "REMOVE") return "modifierGroups.locked.remove";
    return null;
}

function ruleLine(form: UseModifierGroupFormResult): TextRef[] | null {
    const { draft, errors } = form;
    if (errors.min !== null || errors.max !== null || errors.maxPerOption !== null) return null;
    const min = draft.required ? Number(draft.min.trim()) : 0;
    const max = draft.unlimited ? null : Number(draft.max.trim());
    const perOption = describePerOption(draft.repeatable ? Number(draft.maxPerOption.trim()) : 1);
    return [describeRule({ min, max }), ...(perOption === null ? [] : [perOption])];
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

function SectionTitle({ children }: { children: React.ReactNode }): React.JSX.Element {
    return <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, mb: 0.75 }}>{children}</Typography>;
}

interface GroupFormProps {
    groupId: number | null;
    list: Pick<UseModifierGroupsResult, "patch">;
    onDone: () => void;
}

function GroupForm({ groupId, list, onDone }: GroupFormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const targets = useModifierTargets();
    const { ensureLoaded } = targets;
    const form = useModifierGroupForm({ groupId, list, targets: targets.targets, onDone });
    const { draft, errors, attempted, group, readOnly } = form;

    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);

    const ready = form.status === "ready";
    const busy = form.submitting || form.warnConfirm.busy || form.reorderPending;
    const locked = readOnly || busy;
    const ruleLocked = locked || (group !== null && group.locked.rule);
    const reasonKey = lockedReason(group);
    const warnings = form.warnConfirm.warnings.map(warning => warning.message);

    // "required" waits for the first Save; a name that is too long or a malformed figure shows as typed.
    const shownName = shownError(errors.name, attempted);
    const nameText = form.nameServerError ?? (shownName !== null ? t(`validation.${shownName}`, { max: NAME_MAX_LENGTH }) : undefined);
    const figureText = (error: string | null): string | undefined => (error === null ? undefined : t(`modifierGroups.validation.${error}`));
    const minText = figureText(errors.min);
    const maxText = figureText(errors.max);
    const perOptionText = figureText(errors.maxPerOption);
    const showFix = attempted && (errors.name !== null || errors.min !== null || errors.max !== null || errors.maxPerOption !== null || errors.sizeNeeded);
    const preview = ruleLine(form);

    const archiveMessage = [t("modifierGroups.sheet.archiveMessage", { name: group?.name ?? "" }), ...form.archiveWarnings].join(" ");

    return (
        <Box data-testid="menu-modifier-group-form" sx={{ minWidth: 0 }}>
            {form.status === "loading" && (
                <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
                    <CircularProgress size={24} data-testid="menu-modifier-group-loading" />
                </Box>
            )}
            {form.status === "error" && form.loadError !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 2 }}
                    data-testid="menu-modifier-group-load-error"
                    action={
                        <Button color="inherit" size="small" onClick={form.reloadGroup} data-testid="menu-modifier-group-load-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("modifierGroups.sheet.loadFailed", { error: form.loadError })}
                </Alert>
            )}

            {ready && (
                <>
                    {form.error && (
                        <Alert severity="error" sx={{ mb: 2 }} data-testid="menu-modifier-group-error">
                            {form.error}
                        </Alert>
                    )}
                    {showFix && (
                        <Alert severity="warning" sx={{ mb: 2 }} data-testid="menu-modifier-group-fix">
                            {t("validation.fixFields")}
                        </Alert>
                    )}
                    {reasonKey !== null && (
                        <Alert severity="info" sx={{ mb: 2 }} data-testid="menu-modifier-group-locked">
                            {t(reasonKey)}
                        </Alert>
                    )}

                    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                        <TextField
                            label={t("modifierGroups.sheet.name")}
                            value={draft.name}
                            onChange={event => form.setText("name", event.target.value)}
                            error={nameText !== undefined}
                            helperText={nameText}
                            disabled={locked}
                            InputLabelProps={{ shrink: true }}
                            sx={{ ...ROUNDED_FIELD_SX, minWidth: 0 }}
                            inputProps={{ "data-testid": "menu-modifier-group-name" }}
                        />
                        <Box sx={{ minWidth: 0 }}>
                            <TextField
                                label={t("modifierGroups.sheet.nameAr")}
                                value={draft.nameAr}
                                onChange={event => form.setText("nameAr", event.target.value)}
                                disabled={locked}
                                fullWidth
                                InputLabelProps={{ shrink: true }}
                                sx={ROUNDED_FIELD_SX}
                                inputProps={{ dir: "rtl", "data-testid": "menu-modifier-group-name-ar" }}
                            />
                            <Box sx={{ mt: 0.75 }}>
                                <TranslateButton source={draft.name} onTranslated={arabic => form.setText("nameAr", arabic)} disabled={locked} />
                            </Box>
                        </Box>
                    </Box>

                    <Box sx={{ mb: 2, border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.5 }} data-testid="menu-modifier-group-rule">
                        <SectionTitle>{t("modifierGroups.sheet.rule")}</SectionTitle>
                        <AdminSegmentedControl
                            options={[
                                { value: "optional", label: t("modifierGroups.sheet.ruleOptional"), testId: "menu-modifier-group-optional" },
                                { value: "required", label: t("modifierGroups.sheet.ruleRequired"), testId: "menu-modifier-group-required" },
                            ]}
                            value={draft.required ? "required" : "optional"}
                            onChange={next => form.setFlag("required", next === "required")}
                            ariaLabel={t("modifierGroups.sheet.rule")}
                            disabled={ruleLocked}
                        />
                        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 1.5, mt: 1.5 }}>
                            {draft.required && (
                                <TextField
                                    size="small"
                                    label={t("modifierGroups.sheet.atLeast")}
                                    value={draft.min}
                                    onChange={event => form.setText("min", event.target.value)}
                                    error={minText !== undefined}
                                    helperText={minText}
                                    disabled={ruleLocked}
                                    InputLabelProps={{ shrink: true }}
                                    sx={{ ...ROUNDED_FIELD_SX, minWidth: 0 }}
                                    inputProps={{ inputMode: "numeric", "data-testid": "menu-modifier-group-min" }}
                                />
                            )}
                            <Box sx={{ minWidth: 0 }}>
                                {!draft.unlimited && (
                                    <TextField
                                        size="small"
                                        fullWidth
                                        label={t("modifierGroups.sheet.atMost")}
                                        value={draft.max}
                                        onChange={event => form.setText("max", event.target.value)}
                                        error={maxText !== undefined}
                                        helperText={maxText}
                                        disabled={ruleLocked}
                                        InputLabelProps={{ shrink: true }}
                                        sx={{ ...ROUNDED_FIELD_SX, mb: 0.5 }}
                                        inputProps={{ inputMode: "numeric", "data-testid": "menu-modifier-group-max" }}
                                    />
                                )}
                                <SwitchRow
                                    label={t("modifierGroups.sheet.noLimit")}
                                    checked={draft.unlimited}
                                    disabled={ruleLocked}
                                    onChange={next => form.setFlag("unlimited", next)}
                                    testId="menu-modifier-group-unlimited"
                                />
                            </Box>
                            <Box sx={{ minWidth: 0, gridColumn: { sm: "1 / -1" } }}>
                                <SwitchRow
                                    label={t("modifierGroups.sheet.repeatable")}
                                    checked={draft.repeatable}
                                    disabled={ruleLocked}
                                    onChange={next => form.setFlag("repeatable", next)}
                                    testId="menu-modifier-group-repeatable"
                                />
                                {draft.repeatable && (
                                    <TextField
                                        size="small"
                                        label={t("modifierGroups.sheet.repeatableUpTo")}
                                        value={draft.maxPerOption}
                                        onChange={event => form.setText("maxPerOption", event.target.value)}
                                        error={perOptionText !== undefined}
                                        helperText={perOptionText}
                                        disabled={ruleLocked}
                                        InputLabelProps={{ shrink: true }}
                                        sx={{ ...ROUNDED_FIELD_SX, mt: 1, maxWidth: 200 }}
                                        inputProps={{ inputMode: "numeric", "data-testid": "menu-modifier-group-per-option" }}
                                    />
                                )}
                            </Box>
                        </Box>
                        {preview !== null && (
                            <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, mt: 1, wordBreak: "break-word" }} data-testid="menu-modifier-group-rule-preview">
                                {preview.map(sentence => t(sentence.key, sentence.values)).join(". ")}
                            </Typography>
                        )}
                    </Box>

                    <Box sx={{ mb: 2 }}>
                        <SectionTitle>{t("modifierGroups.sheet.pricing")}</SectionTitle>
                        {form.creating ? (
                            <AdminSegmentedControl
                                options={[
                                    { value: "ONE_PRICE", label: t("modifierGroups.sheet.pricingOne"), testId: "menu-modifier-group-pricing-one" },
                                    { value: "PER_SIZE", label: t("modifierGroups.sheet.pricingPerSize"), testId: "menu-modifier-group-pricing-size" },
                                ]}
                                value={draft.pricing}
                                onChange={form.setPricing}
                                ariaLabel={t("modifierGroups.sheet.pricing")}
                                disabled={locked}
                            />
                        ) : (
                            <>
                                <Typography variant="body2" sx={{ color: ADMIN_TEXT }} data-testid="menu-modifier-group-pricing-text">
                                    {draft.pricing === "ONE_PRICE" ? t("modifierGroups.sheet.pricingOne") : t("modifierGroups.sheet.pricingPerSize")}
                                </Typography>
                                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }}>{t("modifierGroups.sheet.pricingFixedHint")}</Typography>
                            </>
                        )}
                    </Box>

                    <Box sx={{ mb: 2 }}>
                        <SectionTitle>{t("modifierGroups.sheet.soldOn")}</SectionTitle>
                        <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
                            <SwitchRow
                                label={t("modifierGroups.sheet.soldOurs")}
                                checked={draft.soldOnOurs}
                                disabled={locked}
                                onChange={next => form.setFlag("soldOnOurs", next)}
                                testId="menu-modifier-group-sold-ours"
                            />
                            <SwitchRow
                                label={t("modifierGroups.sheet.soldKeeta")}
                                checked={draft.soldOnKeeta}
                                disabled={locked}
                                onChange={next => form.setFlag("soldOnKeeta", next)}
                                testId="menu-modifier-group-sold-keeta"
                            />
                        </Box>
                    </Box>

                    <Box sx={{ mb: 2 }}>
                        <SwitchRow
                            label={t("modifierGroups.sheet.enabled")}
                            checked={draft.enabled}
                            disabled={locked}
                            onChange={next => form.setFlag("enabled", next)}
                            testId="menu-modifier-group-enabled"
                        />
                    </Box>

                    <Box sx={{ mb: 2 }}>
                        <GroupAppliesToField
                            attachments={draft.attachments}
                            targets={targets}
                            sizeNeeded={errors.sizeNeeded}
                            disabled={locked}
                            onAddCategory={form.addCategory}
                            onAddItem={form.addItem}
                            onRemove={form.removeAttachment}
                            onToggleSize={form.toggleSize}
                        />
                    </Box>

                    {!form.creating && group !== null && (
                        <Box sx={{ mb: 2 }}>
                            <GroupOptionList
                                options={form.options}
                                removeGroup={group.kind === "REMOVE"}
                                locked={group.locked.options}
                                disabled={locked}
                                onReorder={form.reorderOptions}
                            />
                        </Box>
                    )}
                </>
            )}

            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
                <Box>
                    {group !== null && !readOnly && !group.locked.archive && (
                        <Button color="error" onClick={() => void form.askArchive()} disabled={busy} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-modifier-group-archive">
                            {t("common.archive")}
                        </Button>
                    )}
                    {readOnly && (
                        <Button onClick={form.askRestore} disabled={busy} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-modifier-group-restore">
                            {t("common.restore")}
                        </Button>
                    )}
                </Box>
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Button onClick={onDone} disabled={busy} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-modifier-group-cancel">
                        {t("common.cancel")}
                    </Button>
                    {!readOnly && (
                        <Button
                            variant="contained"
                            disableElevation
                            onClick={() => void form.submit()}
                            disabled={busy || !ready}
                            startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}
                            sx={ADMIN_PRIMARY_BUTTON_SX}
                            data-testid="menu-modifier-group-save"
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
                testId="menu-modifier-group-warn-sheet"
            />
            <ConfirmSheet
                open={form.confirming === "archive"}
                title={t("modifierGroups.sheet.archiveTitle")}
                message={archiveMessage}
                confirmLabel={t("common.archive")}
                cancelLabel={t("common.cancel")}
                busy={form.submitting}
                error={form.actionError}
                onConfirm={() => void form.confirmAction()}
                onCancel={form.cancelConfirm}
                testId="menu-modifier-group-archive-sheet"
            />
            <ConfirmSheet
                open={form.confirming === "restore"}
                title={t("modifierGroups.sheet.restoreTitle")}
                message={t("modifierGroups.sheet.restoreMessage", { name: group?.name ?? "" })}
                confirmLabel={t("common.restore")}
                cancelLabel={t("common.cancel")}
                busy={form.submitting}
                error={form.actionError}
                onConfirm={() => void form.confirmAction()}
                onCancel={form.cancelConfirm}
                testId="menu-modifier-group-restore-sheet"
            />
        </Box>
    );
}
