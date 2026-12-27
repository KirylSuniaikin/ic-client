import * as React from "react";
import { useEffect, useLayoutEffect, useState } from "react";
import { Alert, Box, Button, CircularProgress, IconButton, Menu, MenuItem, TextField, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import MoreHorizRoundedIcon from "@mui/icons-material/MoreHorizRounded";
import { useTranslation } from "react-i18next";
import { AdminSegmentedControl } from "../../../_shared/components/AdminSegmentedControl";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import ResponsiveSheet, { SHEET_MENU_PROPS } from "../../../_shared/components/ResponsiveSheet";
import { SheetFooter } from "../../../_shared/components/SheetFooter";
import {
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../../_shared/components/adminStyles";
import InfoHint from "../../../statistics/components/business/InfoHint";
import { useModifierGroupForm } from "../../hooks/useModifierGroupForm";
import type { UseModifierGroupsResult } from "../../hooks/useModifierGroups";
import { useModifierTargets } from "../../hooks/useModifierTargets";
import { useNamedSheet } from "../../hooks/useNamedSheet";
import type { NamedSheetBody } from "../../hooks/useNamedSheet";
import type { ModifierGroupTO } from "../../modifierGroupTypes";
import { shownError } from "../../utils/addonDraft";
import { NAME_MAX_LENGTH } from "../../utils/menuRules";
import { toAttachmentRequest } from "../../utils/modifierGroupDraft";
import { soldWithText } from "../../utils/modifierGroupText";
import { SMALL_OUTLINED_INPUT_CENTRED_SX } from "../menuFieldSx";
import { BuiltInMark } from "./BuiltInMark";
import { DiscardSheet } from "./DiscardSheet";
import { GroupAppliesToField } from "./GroupAppliesToField";
import { GroupOptionList, LAST_ROW_BUTTON_SX } from "./GroupOptionList";
import { NameFields } from "./NameFields";
import { NamePencil } from "./NamePencil";
import { SheetRow } from "./SheetRow";
import { ROW_LIST_SX } from "./itemRowStyles";

interface ModifierGroupSheetProps {
    open: boolean;
    /** The group to edit; null for a new one. */
    groupId: number | null;
    list: Pick<UseModifierGroupsResult, "patch">;
    onClose: () => void;
}

/** One modifier group: its options first, then what a customer picks, where it is sold, and on/off. */
export function ModifierGroupSheet({ open, groupId, list, onClose }: ModifierGroupSheetProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { title, toggleNames, requestClose, body } = useNamedSheet(onClose);
    return (
        <ResponsiveSheet
            open={open}
            onClose={requestClose}
            title={title ?? (groupId === null ? t("modifierGroups.sheet.addTitle") : t("modifierGroups.sheet.editTitle"))}
            // Only once the group is read: its name is the title then.
            titleAction={title === null ? undefined : <NamePencil open={body.namesOpen} onToggle={toggleNames} testId="menu-modifier-group-edit-name" />}
            maxWidth={600}
            testId="menu-modifier-group-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from a fresh draft. */}
            <GroupForm groupId={groupId} list={list} sheet={body} onDone={onClose} />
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

interface SwitchRowProps {
    label: string;
    checked: boolean;
    disabled: boolean;
    onChange: (next: boolean) => void;
    testId: string;
}

/** The label and its switch at the row's end; the whole row is the switch's label. */
function SwitchRow({ label, checked, disabled, onChange, testId }: SwitchRowProps): React.JSX.Element {
    return (
        <Box
            component="label"
            sx={{ display: "flex", alignItems: "center", gap: 1.5, minHeight: 48, px: 1.75, py: 0.5, minWidth: 0, cursor: disabled ? "default" : "pointer" }}
        >
            <Typography component="span" sx={{ flexGrow: 1, minWidth: 0, color: ADMIN_TEXT, overflowWrap: "anywhere" }}>{label}</Typography>
            <AdminSwitch checked={checked} disabled={disabled} onChange={onChange} ariaLabel={label} testId={testId} />
        </Box>
    );
}

function SectionLabel({ children, info }: { children: string; info?: string }): React.JSX.Element {
    return (
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 2, mb: 0.75, px: 0.25 }}>
            <Typography sx={{ fontWeight: 700, fontSize: "0.8125rem", color: ADMIN_TEXT_MUTED, textTransform: "uppercase" }}>{children}</Typography>
            {info !== undefined && <InfoHint text={info} label={children} />}
        </Box>
    );
}

interface CountFieldProps {
    label: string;
    value: string;
    invalid: boolean;
    disabled: boolean;
    onChange: (value: string) => void;
    testId: string;
}

/** A small box for a count of picks. */
function CountField({ label, value, invalid, disabled, onChange, testId }: CountFieldProps): React.JSX.Element {
    return (
        <TextField
            size="small"
            value={value}
            onChange={event => onChange(event.target.value)}
            error={invalid}
            disabled={disabled}
            sx={{ ...SMALL_OUTLINED_INPUT_CENTRED_SX, width: 72, flexShrink: 0, "& .MuiOutlinedInput-root": { bgcolor: "#fff", fontWeight: 700 } }}
            inputProps={{ inputMode: "numeric", "aria-label": label, "data-testid": testId, style: { textAlign: "center" } }}
        />
    );
}

function FigureError({ text, testId }: { text: string | undefined; testId: string }): React.JSX.Element | null {
    if (text === undefined) return null;
    return (
        <Typography variant="caption" color="error" role="alert" sx={{ display: "block", px: 0.25, mb: 0.5 }} data-testid={testId}>
            {text}
        </Typography>
    );
}

function DoneFooter({ onDone, testId }: { onDone: () => void; testId: string }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <SheetFooter>
            <Button variant="contained" disableElevation onClick={onDone} sx={{ ...ADMIN_PRIMARY_BUTTON_SX, minHeight: 44 }} data-testid={testId}>
                {t("modifierGroups.done")}
            </Button>
        </SheetFooter>
    );
}

interface GroupFormProps {
    groupId: number | null;
    list: Pick<UseModifierGroupsResult, "patch">;
    sheet: NamedSheetBody;
    onDone: () => void;
}

function GroupForm({ groupId, list, sheet, onDone }: GroupFormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const targets = useModifierTargets();
    const { ensureLoaded } = targets;
    const form = useModifierGroupForm({ groupId, list, targets: targets.targets, onDone });
    const { draft, errors, attempted, group, readOnly } = form;

    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);

    const ready = form.status === "ready";
    const busy = form.submitting || form.warnConfirm.busy || form.switchConfirm.busy || form.reorderPending;
    const locked = readOnly || busy;
    const ruleLocked = locked || (group !== null && group.locked.rule);
    const reasonKey = lockedReason(group);
    // One question at a time: the second one is asked only after the first was answered.
    const asking = form.switchConfirm.open ? form.switchConfirm : form.warnConfirm;

    // "required" waits for the first Save; a name that is too long or a malformed figure shows as typed.
    const shownName = shownError(errors.name, attempted);
    const nameText = form.nameServerError ?? (shownName !== null ? t(`validation.${shownName}`, { max: NAME_MAX_LENGTH }) : undefined);
    const figureText = (error: string | null): string | undefined => (error === null ? undefined : t(`modifierGroups.validation.${error}`));
    const minText = figureText(errors.min);
    const maxText = figureText(errors.max);
    const perOptionText = figureText(errors.maxPerOption);
    const showFix = attempted && (errors.name !== null || errors.min !== null || errors.max !== null || errors.maxPerOption !== null || errors.sizeNeeded || form.optionErrors);

    const [editor, setEditor] = useState<"soldWith" | "soldOn" | null>(null);
    const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
    const [reordering, setReordering] = useState(false);
    /** The group was made here by Add option, so its list opens on a new option. */
    const [madeForOption, setMadeForOption] = useState(false);
    const [discarding, setDiscarding] = useState(false);
    const { start, setTitle, closeGuard } = sheet;
    const creating = form.creating;
    useLayoutEffect(() => start(null, creating), [start, creating]);
    const title = creating || group === null ? null : draft.name.trim() || group.name;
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

    const soldWith = soldWithText(
        draft.attachments.map(row => ({ ...toAttachmentRequest(row), name: row.name })),
        (key, values) => t(key, values)
    );
    const soldOn =
        [...(draft.soldOnOurs ? [t("modifierGroups.sheet.soldOurs")] : []), ...(draft.soldOnKeeta ? [t("modifierGroups.sheet.soldKeeta")] : [])].join(", ") ||
        t("modifierGroups.sheet.soldNowhere");
    const canReorder = group !== null && !readOnly && !group.locked.options && form.options.filter(option => !option.archived).length > 1;
    const canArchive = group !== null && !readOnly && !group.locked.archive;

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
                        <BuiltInMark reason={t(reasonKey)} testId="menu-modifier-group-locked" />
                    )}

                    {(sheet.namesOpen || nameText !== undefined) && (
                        <NameFields
                            name={draft.name}
                            nameAr={draft.nameAr}
                            nameError={nameText}
                            disabled={locked}
                            onName={value => form.setText("name", value)}
                            onNameAr={value => form.setText("nameAr", value)}
                            testIdPrefix="menu-modifier-group"
                        />
                    )}

                    {group !== null && (
                        <GroupOptionList
                            options={form.options}
                            group={group}
                            disabled={locked}
                            edits={form.optionEdits}
                            attempted={attempted}
                            onPrice={form.setOptionPrice}
                            onAvailable={form.setOptionAvailable}
                            reordering={reordering && canReorder}
                            onReorderDone={() => setReordering(false)}
                            onReorder={form.reorderOptions}
                            onOptionSaved={form.adoptOption}
                            startAdding={madeForOption}
                        />
                    )}
                    {creating && (
                        <Box sx={{ ...ROW_LIST_SX, px: 0.75, py: 1 }}>
                            <Button
                                startIcon={<AddRoundedIcon />}
                                onClick={() => {
                                    setMadeForOption(true);
                                    void form.createAndStay();
                                }}
                                disabled={busy}
                                sx={LAST_ROW_BUTTON_SX}
                                data-testid="menu-modifier-group-first-option"
                            >
                                {t("modifierGroups.sheet.addOption")}
                            </Button>
                        </Box>
                    )}

                    {creating && (
                        <>
                            <SectionLabel info={t("modifierGroups.sheet.pricingFixedHint")}>{t("modifierGroups.sheet.pricing")}</SectionLabel>
                            <AdminSegmentedControl
                                fullWidth
                                options={[
                                    { value: "ONE_PRICE", label: t("modifierGroups.sheet.pricingOne"), testId: "menu-modifier-group-pricing-one" },
                                    { value: "PER_SIZE", label: t("modifierGroups.sheet.pricingPerSize"), testId: "menu-modifier-group-pricing-size" },
                                ]}
                                value={draft.pricing}
                                onChange={form.setPricing}
                                ariaLabel={t("modifierGroups.sheet.pricing")}
                                disabled={locked}
                            />
                        </>
                    )}

                    <Box data-testid="menu-modifier-group-rule">
                        <SectionLabel>{t("modifierGroups.sheet.rule")}</SectionLabel>
                        <AdminSegmentedControl
                            fullWidth
                            options={[
                                { value: "optional", label: t("modifierGroups.sheet.ruleOptional"), testId: "menu-modifier-group-optional" },
                                { value: "required", label: t("modifierGroups.sheet.ruleRequired"), testId: "menu-modifier-group-required" },
                            ]}
                            value={draft.required ? "required" : "optional"}
                            onChange={next => form.setFlag("required", next === "required")}
                            ariaLabel={t("modifierGroups.sheet.rule")}
                            disabled={ruleLocked}
                        />
                        {(draft.required || !draft.unlimited) && (
                            <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, my: 1.25, px: 0.25 }}>
                                <Typography sx={{ flexGrow: 1, color: ADMIN_TEXT }}>
                                    {draft.required && !draft.unlimited
                                        ? t("modifierGroups.sheet.from")
                                        : draft.required
                                          ? t("modifierGroups.sheet.atLeast")
                                          : t("modifierGroups.sheet.atMost")}
                                </Typography>
                                {draft.required && (
                                    <CountField
                                        label={t("modifierGroups.sheet.atLeast")}
                                        value={draft.min}
                                        invalid={minText !== undefined}
                                        disabled={ruleLocked}
                                        onChange={value => form.setText("min", value)}
                                        testId="menu-modifier-group-min"
                                    />
                                )}
                                {draft.required && !draft.unlimited && <Typography sx={{ color: ADMIN_TEXT }}>{t("modifierGroups.sheet.to")}</Typography>}
                                {!draft.unlimited && (
                                    <CountField
                                        label={t("modifierGroups.sheet.atMost")}
                                        value={draft.max}
                                        invalid={maxText !== undefined}
                                        disabled={ruleLocked}
                                        onChange={value => form.setText("max", value)}
                                        testId="menu-modifier-group-max"
                                    />
                                )}
                            </Box>
                        )}
                        <FigureError text={minText} testId="menu-modifier-group-min-error" />
                        <FigureError text={maxText} testId="menu-modifier-group-max-error" />
                        <Box sx={{ ...ROW_LIST_SX, mt: 1.25 }}>
                            <SwitchRow
                                label={t("modifierGroups.sheet.noLimit")}
                                checked={draft.unlimited}
                                disabled={ruleLocked}
                                onChange={next => form.setFlag("unlimited", next)}
                                testId="menu-modifier-group-unlimited"
                            />
                            <SwitchRow
                                label={t("modifierGroups.sheet.repeatable")}
                                checked={draft.repeatable}
                                disabled={ruleLocked}
                                onChange={next => form.setFlag("repeatable", next)}
                                testId="menu-modifier-group-repeatable"
                            />
                            {draft.repeatable && (
                                <Box sx={{ px: 1.75, py: 0.5 }}>
                                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, minHeight: 48 }}>
                                        <Typography sx={{ flexGrow: 1, color: ADMIN_TEXT }}>{t("modifierGroups.sheet.repeatableUpTo")}</Typography>
                                        <CountField
                                            label={t("modifierGroups.sheet.repeatableUpTo")}
                                            value={draft.maxPerOption}
                                            invalid={perOptionText !== undefined}
                                            disabled={ruleLocked}
                                            onChange={value => form.setText("maxPerOption", value)}
                                            testId="menu-modifier-group-per-option"
                                        />
                                    </Box>
                                    <FigureError text={perOptionText} testId="menu-modifier-group-per-option-error" />
                                </Box>
                            )}
                        </Box>
                    </Box>

                    <Box sx={{ ...ROW_LIST_SX, mt: 2 }}>
                        <SheetRow
                            title={t("modifierGroups.sheet.appliesTo")}
                            summary={soldWith}
                            error={errors.sizeNeeded ? t("modifierGroups.validation.sizeNeeded") : undefined}
                            onOpen={() => setEditor("soldWith")}
                            testId="menu-modifier-group-sold-with"
                        />
                        <SheetRow
                            title={t("modifierGroups.sheet.soldOn")}
                            summary={soldOn}
                            onOpen={() => setEditor("soldOn")}
                            testId="menu-modifier-group-sold-on"
                        />
                        {!creating && (
                            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minHeight: 48, px: 1.75, py: 0.5 }}>
                                <Typography sx={{ color: ADMIN_TEXT }}>{t("modifierGroups.sheet.pricing")}</Typography>
                                <InfoHint text={t("modifierGroups.sheet.pricingFixedHint")} label={t("modifierGroups.sheet.pricing")} />
                                <Typography variant="body2" sx={{ flexGrow: 1, textAlign: "end", color: ADMIN_TEXT_MUTED }} data-testid="menu-modifier-group-pricing-text">
                                    {draft.pricing === "ONE_PRICE" ? t("modifierGroups.sheet.pricingOne") : t("modifierGroups.sheet.pricingPerSize")}
                                </Typography>
                            </Box>
                        )}
                        <SwitchRow
                            label={t("modifierGroups.sheet.enabled")}
                            checked={draft.enabled}
                            disabled={locked}
                            onChange={next => form.setFlag("enabled", next)}
                            testId="menu-modifier-group-enabled"
                        />
                    </Box>
                </>
            )}

            <SheetFooter
                testId="menu-modifier-group-footer"
                summary={
                    ready && (canReorder || canArchive) ? (
                        <>
                            <IconButton
                                onClick={event => setMenuAnchor(event.currentTarget)}
                                disabled={busy}
                                aria-label={t("modifierGroups.moreActions")}
                                aria-haspopup="menu"
                                sx={{ width: 44, height: 44, ml: -1, color: ADMIN_TEXT }}
                                data-testid="menu-modifier-group-more"
                            >
                                <MoreHorizRoundedIcon />
                            </IconButton>
                            <Menu {...SHEET_MENU_PROPS} anchorEl={menuAnchor} open={menuAnchor !== null} onClose={() => setMenuAnchor(null)}>
                                {canReorder && (
                                    <MenuItem
                                        onClick={() => {
                                            setMenuAnchor(null);
                                            setReordering(true);
                                        }}
                                        sx={{ minHeight: 44 }}
                                        data-testid="menu-modifier-group-reorder-options"
                                    >
                                        {t("modifierGroups.sheet.reorderOptions")}
                                    </MenuItem>
                                )}
                                {canArchive && (
                                    <MenuItem
                                        onClick={() => {
                                            setMenuAnchor(null);
                                            void form.askArchive();
                                        }}
                                        sx={{ minHeight: 44, color: "error.main" }}
                                        data-testid="menu-modifier-group-archive"
                                    >
                                        {t("modifierGroups.sheet.archiveGroup")}
                                    </MenuItem>
                                )}
                            </Menu>
                        </>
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
                        data-testid="menu-modifier-group-restore"
                    >
                        {t("common.restore")}
                    </Button>
                ) : (
                    <Button
                        variant="contained"
                        disableElevation
                        onClick={() => void form.submit()}
                        disabled={busy || !ready}
                        startIcon={busy ? <CircularProgress size={16} color="inherit" /> : undefined}
                        sx={{ ...ADMIN_PRIMARY_BUTTON_SX, minHeight: 44 }}
                        data-testid="menu-modifier-group-save"
                    >
                        {t("common.save")}
                    </Button>
                )}
            </SheetFooter>

            {/* Both editors change this sheet's draft: Done only goes back, and Save here is what sends it. */}
            <ResponsiveSheet
                open={editor === "soldWith"}
                onClose={() => setEditor(null)}
                title={t("modifierGroups.sheet.appliesTo")}
                maxWidth={600}
                testId="menu-modifier-group-sold-with-sheet"
            >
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
                <DoneFooter onDone={() => setEditor(null)} testId="menu-modifier-group-sold-with-done" />
            </ResponsiveSheet>
            <ResponsiveSheet
                open={editor === "soldOn"}
                onClose={() => setEditor(null)}
                title={t("modifierGroups.sheet.soldOn")}
                testId="menu-modifier-group-sold-on-sheet"
            >
                <Box sx={ROW_LIST_SX}>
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
                <DoneFooter onDone={() => setEditor(null)} testId="menu-modifier-group-sold-on-done" />
            </ResponsiveSheet>

            <DiscardSheet open={discarding} onDiscard={onDone} onKeep={() => setDiscarding(false)} testId="menu-modifier-group-discard-sheet" />
            <ConfirmSheet
                open={asking.open}
                title={t("modifierGroups.warn.title")}
                message={asking.warnings.map(warning => warning.message).join(" ")}
                confirmLabel={t("modifierGroups.warn.confirm")}
                cancelLabel={t("modifierGroups.warn.back")}
                busy={asking.busy}
                error={null}
                onConfirm={asking.confirm}
                onCancel={asking.cancel}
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
