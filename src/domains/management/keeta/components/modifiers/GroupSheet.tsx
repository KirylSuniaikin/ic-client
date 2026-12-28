import * as React from "react";
import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Button, Chip, CircularProgress, TextField, Typography } from "@mui/material";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import { useTranslation } from "react-i18next";
import { MenuHint } from "../../../menu-editor/components/MenuHint";
import { AdminSwitchRow } from "../../../_shared/components/AdminSwitch";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import {
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TEXT_MUTED,
} from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import { shownError } from "../../../menu-editor/utils/addonDraft";
import { NAME_MAX_LENGTH } from "../../../menu-editor/utils/menuRules";
import { useGroupProductLinks } from "../../hooks/useGroupProductLinks";
import { useKeetaGroupLoad, useKeetaGroupSheet } from "../../hooks/useKeetaGroups";
import type { UseKeetaGroupListResult, UseKeetaGroupsResult } from "../../hooks/useKeetaGroups";
import type { UseKeetaProductListResult } from "../../hooks/useKeetaProductList";
import type { KeetaGroupDetailTO, KeetaGroupSummaryTO, KeetaOptionTO } from "../../types";
import { isCustomGroup, isRequiredGroup } from "../../utils/groupDraft";
import { GroupProductsField } from "./GroupProductsField";
import { OptionList } from "./OptionList";
import { OptionSheet } from "./OptionSheet";

interface GroupSheetProps {
    open: boolean;
    /** The group to edit, as the list holds it; null for a new one. */
    group: KeetaGroupSummaryTO | null;
    /** The list on screen. Every write reloads it through `actions`, which was made from it. */
    groups: UseKeetaGroupListResult;
    /** Every Keeta product, for an option's related product. */
    products: UseKeetaProductListResult;
    actions: UseKeetaGroupsResult;
    onClose: () => void;
}

/** A choice group: its names and limits, then the options it offers. A new group stays open once saved, for its options. */
export function GroupSheet({ open, group, groups, products, actions, onClose }: GroupSheetProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    // The `group` prop stays null after a create, so the title follows the form: once saved, the sheet edits the group.
    const [createdHere, setCreatedHere] = useState(false);
    const [wasOpen, setWasOpen] = useState(open);
    if (open !== wasOpen) {
        setWasOpen(open);
        // Reset on opening, not closing, so the title holds while the sheet fades out.
        if (open) setCreatedHere(false);
    }
    const onCreated = useCallback((): void => setCreatedHere(true), []);
    const adding = group === null && !createdHere;
    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={adding ? t("modifiers.group.addTitle") : t("modifiers.group.editTitle")}
            maxWidth={600}
            testId="keeta-group-sheet"
        >
            {/* The sheet mounts its body only while open, so every opening starts from a fresh read. */}
            <GroupSheetBody
                groupId={group?.id ?? null}
                groups={groups}
                products={products}
                actions={actions}
                onDone={onClose}
                onCreated={onCreated}
            />
        </ResponsiveSheet>
    );
}

interface GroupSheetBodyProps {
    groupId: number | null;
    groups: UseKeetaGroupListResult;
    products: UseKeetaProductListResult;
    actions: UseKeetaGroupsResult;
    onDone: () => void;
    onCreated: () => void;
}

function GroupSheetBody({ groupId, groups, products, actions, onDone, onCreated }: GroupSheetBodyProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const loaded = useKeetaGroupLoad(groupId, actions.loadGroup);

    if (groupId !== null && loaded.detail === null) {
        return loaded.error === null ? (
            <CircularProgress size={22} data-testid="keeta-group-loading" />
        ) : (
            <Alert severity="error" data-testid="keeta-group-load-error">
                {t("modifiers.group.loadFailed", { error: loaded.error })}
            </Alert>
        );
    }
    return <GroupForm initial={loaded.detail} groups={groups} products={products} actions={actions} onDone={onDone} onCreated={onCreated} />;
}

/** The option sheet's state. The option outlives `open`, so the sheet keeps its title and content while it fades out. */
interface OptionSheetState {
    open: boolean;
    /** The option to edit; null for a new one. */
    option: KeetaOptionTO | null;
}

interface GroupFormProps {
    initial: KeetaGroupDetailTO | null;
    groups: UseKeetaGroupListResult;
    products: UseKeetaProductListResult;
    actions: UseKeetaGroupsResult;
    onDone: () => void;
    onCreated: () => void;
}

function GroupForm({ initial, groups, products, actions, onDone, onCreated }: GroupFormProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    // The links follow the group on screen, which a create sets from null; the sheet hook below is what learns the
    // new id, so the links hook (which must run before it, to hand it afterUpdate) catches up on the next render.
    const [linksGroupId, setLinksGroupId] = useState<number | null>(initial?.group.id ?? null);
    const links = useGroupProductLinks(linksGroupId, actions);
    const sheet = useKeetaGroupSheet({
        initial,
        actions,
        onDone,
        afterUpdate: links.dirty && links.status === "ready" ? links.save : undefined,
    });
    const shownGroupId = sheet.detail?.group.id ?? null;
    if (shownGroupId !== linksGroupId) setLinksGroupId(shownGroupId);
    useEffect(() => {
        if (sheet.created) onCreated();
    }, [sheet.created, onCreated]);
    const { detail, draft, setField, errors, attempted } = sheet;
    const [optionSheet, setOptionSheet] = useState<OptionSheetState>({ open: false, option: null });
    const group = detail?.group ?? null;
    const creating = group === null;
    const deletable = group !== null && isCustomGroup(group);
    const busy = sheet.submitting || sheet.checkingUsage;

    // "Required" waits for the first Save; a name that is too long or a malformed count shows as typed.
    const shownName = shownError(errors.name, attempted);
    const nameText = shownName !== null
        ? t(`modifiers.validation.${shownName}`, { max: NAME_MAX_LENGTH })
        : undefined;
    const nameArText = errors.nameAr !== null ? t(`modifiers.validation.${errors.nameAr}`, { max: NAME_MAX_LENGTH }) : undefined;
    const standardName = group !== null && group.name === null ? group.displayName : null;
    const standardNameAr = group !== null && group.nameAr === null ? group.displayNameAr : null;

    // The preview the owner reads before confirming: what loses the group if it goes.
    const { usage } = sheet;
    const groupName = group?.displayName ?? group?.code ?? "";
    let deleteMessage = "";
    if (usage !== null) {
        deleteMessage = usage.products.length === 0 && usage.options.length === 0
            ? t("modifiers.group.deleteUnused", { name: groupName })
            : t("modifiers.group.deleteUsed", { name: groupName, products: usage.products.length, options: usage.options.length });
    }

    return (
        <Box data-testid="keeta-group-form">
            {sheet.error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="keeta-group-error">
                    {sheet.error}
                </Alert>
            )}
            {sheet.created && (
                <Alert severity="success" sx={{ mb: 2 }} data-testid="keeta-group-created">
                    {t("modifiers.group.created")}
                </Alert>
            )}
            {detail !== null && isRequiredGroup(detail.group) && detail.options.length === 0 && (
                <Alert severity="warning" sx={{ mb: 2 }} data-testid="keeta-group-empty-required">
                    {t("modifiers.group.emptyRequired")}
                </Alert>
            )}

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <TextField
                    label={t("modifiers.group.name")}
                    value={draft.name}
                    onChange={event => setField("name", event.target.value)}
                    placeholder={standardName ?? undefined}
                    error={shownName !== null}
                    helperText={nameText}
                    disabled={sheet.submitting}
                    InputProps={
                        sheet.nameRequired
                            ? undefined
                            : { endAdornment: <MenuHint text={t("modifiers.group.nameStandard")} label={t("modifiers.group.name")} testId="keeta-group-name-hint" /> }
                    }
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ "data-testid": "keeta-group-name" }}
                />
                <TextField
                    label={t("modifiers.group.nameAr")}
                    value={draft.nameAr}
                    onChange={event => setField("nameAr", event.target.value)}
                    placeholder={standardNameAr ?? undefined}
                    error={nameArText !== undefined}
                    helperText={nameArText}
                    disabled={sheet.submitting}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ dir: "rtl", "data-testid": "keeta-group-name-ar" }}
                />
            </Box>

            <Box sx={{ mb: 2 }}>
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
                    <TextField
                        label={t("modifiers.group.min")}
                        value={draft.min}
                        onChange={event => setField("min", event.target.value)}
                        error={errors.min !== null}
                        helperText={errors.min !== null ? t("modifiers.group.minInvalid") : undefined}
                        disabled={sheet.submitting}
                        InputProps={{ endAdornment: <MenuHint text={t("modifiers.group.requiredHint")} label={t("modifiers.group.min")} testId="keeta-group-min-hint" /> }}
                        InputLabelProps={{ shrink: true }}
                        sx={ROUNDED_FIELD_SX}
                        inputProps={{ inputMode: "numeric", "data-testid": "keeta-group-min" }}
                    />
                    <TextField
                        label={t("modifiers.group.max")}
                        value={draft.max}
                        onChange={event => setField("max", event.target.value)}
                        error={errors.max !== null}
                        helperText={errors.max !== null ? t("modifiers.group.maxInvalid") : undefined}
                        disabled={sheet.submitting}
                        InputProps={{ endAdornment: <MenuHint text={t("modifiers.group.maxHint")} label={t("modifiers.group.max")} testId="keeta-group-max-hint" /> }}
                        InputLabelProps={{ shrink: true }}
                        sx={ROUNDED_FIELD_SX}
                        inputProps={{ inputMode: "numeric", "data-testid": "keeta-group-max" }}
                    />
                </Box>
            </Box>

            <Box sx={{ mb: 2 }}>
                <AdminSwitchRow
                    label={t("modifiers.group.repeatable")}
                    checked={draft.repeatable}
                    disabled={sheet.submitting}
                    onChange={next => setField("repeatable", next)}
                    testId="keeta-group-repeatable"
                />
            </Box>

            {group !== null && !deletable && (
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 2 }}>
                    <Chip size="small" icon={<LockRoundedIcon />} label={t("modifiers.builtFromMenu")} />
                    <MenuHint text={t("modifiers.group.lockedDelete")} label={t("modifiers.builtFromMenu")} testId="keeta-group-locked" />
                </Box>
            )}

            <Box sx={{ mb: 2 }}>
                {detail === null ? (
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, color: ADMIN_TEXT_MUTED }}>
                        <Typography variant="body2">{t("modifiers.options.title")}</Typography>
                        <MenuHint text={t("modifiers.options.saveFirst")} label={t("modifiers.options.title")} testId="keeta-options-save-first" />
                    </Box>
                ) : (
                    <OptionList
                        detail={detail}
                        onOpen={option => setOptionSheet({ open: true, option })}
                        onReorder={sheet.reorderOptions}
                    />
                )}
            </Box>

            <Box sx={{ mb: 2 }}>
                {group === null ? (
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, color: ADMIN_TEXT_MUTED }}>
                        <Typography variant="body2">{t("modifiers.groupProducts.title")}</Typography>
                        <MenuHint text={t("modifiers.groupProducts.saveFirst")} label={t("modifiers.groupProducts.title")} testId="keeta-group-products-save-first" />
                    </Box>
                ) : (
                    <GroupProductsField group={group} products={products} links={links} disabled={sheet.submitting} />
                )}
            </Box>

            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
                <Box>
                    {deletable && (
                        <Button
                            color="error"
                            onClick={() => void sheet.askDelete()}
                            disabled={busy}
                            startIcon={sheet.checkingUsage ? <CircularProgress size={16} color="inherit" /> : undefined}
                            sx={ADMIN_PILL_BUTTON_SX}
                            data-testid="keeta-group-delete"
                        >
                            {t("modifiers.delete")}
                        </Button>
                    )}
                </Box>
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Button onClick={onDone} disabled={sheet.submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid="keeta-group-cancel">
                        {t("common.cancel")}
                    </Button>
                    <Button
                        variant="contained"
                        disableElevation
                        onClick={() => void sheet.submit()}
                        disabled={sheet.submitting}
                        startIcon={sheet.submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                        sx={ADMIN_PRIMARY_BUTTON_SX}
                        data-testid="keeta-group-save"
                    >
                        {creating ? t("modifiers.create") : t("modifiers.save")}
                    </Button>
                </Box>
            </Box>

            {group !== null && (
                <OptionSheet
                    open={optionSheet.open}
                    group={group}
                    option={optionSheet.option}
                    groups={groups}
                    products={products}
                    actions={actions}
                    onChanged={() => void sheet.refresh()}
                    onClose={() => setOptionSheet(prev => ({ ...prev, open: false }))}
                />
            )}
            <ConfirmSheet
                open={sheet.confirmingDelete}
                title={t("modifiers.group.deleteTitle")}
                message={deleteMessage}
                confirmLabel={t("modifiers.delete")}
                cancelLabel={t("common.cancel")}
                busy={sheet.deleting}
                error={sheet.deleteError}
                onConfirm={() => void sheet.confirmDelete()}
                onCancel={sheet.cancelDelete}
                testId="keeta-group-delete-sheet"
            />
        </Box>
    );
}
