import * as React from "react";
import { Alert, Box, Button, CircularProgress, Switch, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import { BRAND_SWITCH_SX, ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import { useKeetaGroupLoad, useKeetaGroupSheet } from "../../hooks/useKeetaGroups";
import type { UseKeetaGroupsResult } from "../../hooks/useKeetaGroups";
import type { UseKeetaCatalogResult } from "../../hooks/useKeetaCatalog";
import type { KeetaGroupDetailTO } from "../../types";
import { KEETA_HAIRLINE, KEETA_PILL_BUTTON_SX, KEETA_PRIMARY_BUTTON_SX, KEETA_TEXT, KEETA_TEXT_MUTED } from "../keetaStyles";
import { KeetaConfirmSheet } from "../KeetaConfirmSheet";
import { KeetaOptionList } from "./KeetaOptionList";

interface KeetaGroupSheetProps {
    open: boolean;
    /** The group to edit; null to add a new one. */
    groupId: number | null;
    catalog: UseKeetaCatalogResult;
    actions: UseKeetaGroupsResult;
    onClose: () => void;
}

/**
 * A choice group: its names and size rules, and the options it offers. One title serves both uses, since
 * a new group stays open on itself once it is saved, for its options.
 */
export function KeetaGroupSheet({ open, groupId, catalog, actions, onClose }: KeetaGroupSheetProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return (
        <ResponsiveSheet open={open} onClose={onClose} title={t("catalog.group.sheetTitle")} maxWidth={640} testId="keeta-group-sheet">
            {/* The sheet mounts its body only while open, so every opening starts from a fresh read. */}
            <GroupSheetBody groupId={groupId} catalog={catalog} actions={actions} onClose={onClose} />
        </ResponsiveSheet>
    );
}

type GroupSheetBodyProps = Omit<KeetaGroupSheetProps, "open">;

function GroupSheetBody({ groupId, catalog, actions, onClose }: GroupSheetBodyProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const loaded = useKeetaGroupLoad(groupId, actions.loadGroup);

    if (groupId !== null && loaded.detail === null) {
        return loaded.error === null ? (
            <Box sx={{ display: "grid", placeItems: "center", py: 4 }} data-testid="keeta-group-loading">
                <CircularProgress size={24} />
            </Box>
        ) : (
            <Alert severity="error" data-testid="keeta-group-load-error">
                {t("catalog.group.loadFailed", { error: loaded.error })}
            </Alert>
        );
    }
    return <GroupForm initial={loaded.detail} catalog={catalog} actions={actions} onDone={onClose} />;
}

interface GroupFormProps {
    initial: KeetaGroupDetailTO | null;
    catalog: UseKeetaCatalogResult;
    actions: UseKeetaGroupsResult;
    onDone: () => void;
}

function GroupForm({ initial, catalog, actions, onDone }: GroupFormProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const sheet = useKeetaGroupSheet({ initial, actions, onDone });
    const { detail, draft, setField } = sheet;
    const group = detail?.group ?? null;
    const standardName = group !== null && group.name === null ? group.displayName : null;
    const standardNameAr = group !== null && group.nameAr === null ? group.displayNameAr : null;
    const busy = sheet.submitting || sheet.checkingUsage;
    // The preview the owner reads before confirming: what loses the group if it goes.
    const { usage } = sheet;
    const groupName = group?.displayName ?? "";
    const deleteMessage =
        usage === null
            ? ""
            : usage.products.length === 0 && usage.options.length === 0
              ? t("catalog.group.deleteUnused", { name: groupName })
              : t("catalog.group.deleteUsed", { name: groupName, products: usage.products.length, options: usage.options.length });

    return (
        <Box data-testid="keeta-group-form">
            {sheet.error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid="keeta-group-error">
                    {sheet.error}
                </Alert>
            )}
            {sheet.created && (
                <Alert severity="success" sx={{ mb: 2 }} data-testid="keeta-group-created">
                    {t("catalog.group.created")}
                </Alert>
            )}

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <TextField
                    label={t("catalog.group.name")}
                    value={draft.name}
                    onChange={event => setField("name", event.target.value)}
                    placeholder={standardName ?? undefined}
                    helperText={sheet.nameRequired ? t("catalog.group.nameRequired") : t("catalog.group.nameStandard")}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ "data-testid": "keeta-group-name" }}
                />
                <TextField
                    label={t("catalog.group.nameAr")}
                    value={draft.nameAr}
                    onChange={event => setField("nameAr", event.target.value)}
                    placeholder={standardNameAr ?? undefined}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ dir: "rtl", "data-testid": "keeta-group-name-ar" }}
                />
            </Box>

            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, mb: 2 }}>
                <TextField
                    label={t("catalog.group.min")}
                    value={draft.min}
                    onChange={event => setField("min", event.target.value)}
                    error={sheet.minInvalid}
                    helperText={sheet.minInvalid ? t("catalog.group.minInvalid") : undefined}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ inputMode: "numeric", "data-testid": "keeta-group-min" }}
                />
                <TextField
                    label={t("catalog.group.max")}
                    value={draft.max}
                    onChange={event => setField("max", event.target.value)}
                    placeholder={t("catalog.group.maxPlaceholder")}
                    error={sheet.maxInvalid}
                    helperText={sheet.maxInvalid ? t("catalog.group.maxInvalid") : t("catalog.group.maxHint")}
                    InputLabelProps={{ shrink: true }}
                    sx={ROUNDED_FIELD_SX}
                    inputProps={{ inputMode: "numeric", "data-testid": "keeta-group-max" }}
                />
            </Box>

            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, border: `1px solid ${KEETA_HAIRLINE}`, borderRadius: 3, px: 2, py: 1, mb: 2.5 }}>
                <Typography sx={{ fontWeight: 600, fontSize: "0.95rem", color: KEETA_TEXT }}>{t("catalog.group.repeatable")}</Typography>
                <Switch
                    checked={draft.repeatable}
                    onChange={(_, checked) => setField("repeatable", checked)}
                    // Passing slotProps.input replaces MUI's own role="switch", so it is restated.
                    slotProps={{ input: { role: "switch", "aria-label": t("catalog.group.repeatable") } }}
                    sx={BRAND_SWITCH_SX}
                />
            </Box>

            <Box sx={{ mb: 2.5 }}>
                {detail === null ? (
                    <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED }} data-testid="keeta-options-save-first">
                        {t("catalog.options.saveFirst")}
                    </Typography>
                ) : (
                    <KeetaOptionList
                        group={detail.group}
                        options={detail.options}
                        catalog={catalog}
                        actions={actions}
                        onReorder={sheet.reorderOptions}
                        onDelete={sheet.deleteOption}
                        onChanged={() => void sheet.refresh()}
                    />
                )}
            </Box>

            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}>
                <Box>
                    {detail !== null && (
                        <Button
                            color="error"
                            onClick={() => void sheet.askDelete()}
                            disabled={busy}
                            startIcon={sheet.checkingUsage ? <CircularProgress size={16} color="inherit" /> : undefined}
                            sx={KEETA_PILL_BUTTON_SX}
                            data-testid="keeta-group-delete"
                        >
                            {t("catalog.group.delete")}
                        </Button>
                    )}
                </Box>
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Button onClick={onDone} disabled={sheet.submitting} sx={KEETA_PILL_BUTTON_SX} data-testid="keeta-group-cancel">
                        {t("common.cancel")}
                    </Button>
                    <Button
                        variant="contained"
                        disableElevation
                        onClick={() => void sheet.submit()}
                        disabled={!sheet.canSubmit}
                        startIcon={sheet.submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                        sx={KEETA_PRIMARY_BUTTON_SX}
                        data-testid="keeta-group-save"
                    >
                        {t("common.save")}
                    </Button>
                </Box>
            </Box>

            <KeetaConfirmSheet
                open={sheet.confirmingDelete}
                title={t("catalog.group.deleteTitle")}
                message={deleteMessage}
                confirmLabel={t("common.delete")}
                busy={sheet.deleting}
                error={sheet.deleteError}
                onConfirm={() => void sheet.confirmDelete()}
                onCancel={sheet.cancelDelete}
                testId="keeta-group-delete-sheet"
            />
        </Box>
    );
}
