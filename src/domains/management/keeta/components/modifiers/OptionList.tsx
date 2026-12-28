import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, Typography } from "@mui/material";
import AccountTreeRoundedIcon from "@mui/icons-material/AccountTreeRounded";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import { useTranslation } from "react-i18next";
import { MenuHint } from "../../../menu-editor/components/MenuHint";
import { DragHandle, SORTABLE_ROW_SX } from "../../../_shared/components/DragHandle";
import { ADMIN_HAIRLINE, ADMIN_PILL_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { useSortableList } from "../../../_shared/hooks/useSortableList";
import type { SortableRowProps } from "../../../_shared/hooks/useSortableList";
import { describeError } from "../../../_shared/utils/requestText";
import { formatBd } from "../../../statistics/components/business/businessFormat";
import { useKeetaStatusStore } from "../../context/KeetaStatusContext";
import type { KeetaGroupDetailTO, KeetaOptionStatusTO, KeetaOptionTO } from "../../types";
import { isOptionOrderLocked } from "../../utils/optionDraft";
import { KeetaStatusNote, KeetaStatusPill, KeetaStatusesAlert } from "./KeetaStatusPill";

interface OptionListProps {
    /** The group and its live options, in the order Keeta shows them. */
    detail: KeetaGroupDetailTO;
    /** Opens the option sheet: on that option, or on a new one (null). */
    onOpen: (option: KeetaOptionTO | null) => void;
    /** Rejects with the server's refusal, which the list shows. `ids` is every option, in the wanted order. */
    onReorder: (ids: number[]) => Promise<void>;
}

// Outside the component so the sortable list gets the same function on every render.
const getOptionId = (option: KeetaOptionTO): number => option.id;

/**
 * The options of one group, each row opening its sheet. Each row shows its Keeta code, so a finding of Menu →
 * Check, which names the option by that code, can be traced to it.
 */
export function OptionList({ detail, onOpen, onReorder }: OptionListProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const [error, setError] = useState<string | null>(null);
    // K5: the follower rewrites the order of a seeded ingredient-removal group, so a reorder here would not last.
    const orderLocked = isOptionOrderLocked(detail.group);
    const order = useSortableList({
        items: detail.options,
        getId: getOptionId,
        onReorder: ids => {
            setError(null);
            return onReorder(ids);
        },
        onError: failure => setError(describeError(failure, t("common.requestFailed"))),
        disabled: orderLocked,
    });

    const statuses = useKeetaStatusStore();
    const ensureStatusesLoaded = statuses?.ensureLoaded;
    const reloadStatuses = statuses?.reload;
    const statusesReady = statuses?.status === "ready";
    const optionStatuses = statuses?.options;
    // Options already re-read for, so one that never gets a status cannot loop the read.
    const reReadFor = useRef<Set<number>>(new Set());

    useEffect(() => {
        ensureStatusesLoaded?.();
    }, [ensureStatusesLoaded]);

    // An option created since the statuses were read has none yet; read once more to pick it up.
    useEffect(() => {
        if (!statusesReady || optionStatuses === undefined || reloadStatuses === undefined) return;
        const missing = detail.options.filter(option => !optionStatuses.has(option.id) && !reReadFor.current.has(option.id));
        if (missing.length === 0) return;
        missing.forEach(option => reReadFor.current.add(option.id));
        void reloadStatuses();
    }, [statusesReady, optionStatuses, reloadStatuses, detail.options]);

    // A required group with nothing on sale makes every product that offers it sold out on Keeta (S5).
    const allRequiredSoldOut =
        optionStatuses !== undefined &&
        detail.group.minNumber >= 1 &&
        detail.options.length > 0 &&
        detail.options.every(option => optionStatuses.get(option.id)?.keetaStatus === "SOLD_OUT");

    return (
        <Box data-testid="keeta-option-list">
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 1 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexGrow: 1 }}>
                    <Typography component="h3" sx={{ fontWeight: 700, fontSize: "0.95rem", color: ADMIN_TEXT }}>
                        {t("modifiers.options.title")}
                    </Typography>
                    {orderLocked && <MenuHint text={t("modifiers.options.reorderLocked")} label={t("modifiers.options.title")} testId="keeta-options-reorder-locked" />}
                </Box>
                <Button size="small" startIcon={<AddRoundedIcon />} onClick={() => onOpen(null)} sx={ADMIN_PILL_BUTTON_SX} data-testid="keeta-option-add">
                    {t("modifiers.options.add")}
                </Button>
            </Box>
            {error !== null && (
                <Alert severity="error" sx={{ mb: 1.5 }} data-testid="keeta-options-error">
                    {error}
                </Alert>
            )}
            {statuses !== null && <KeetaStatusesAlert store={statuses} />}
            {allRequiredSoldOut && (
                <Alert severity="warning" sx={{ mb: 1.5 }} data-testid="keeta-options-required-sold-out">
                    {t("modifiers.options.requiredSoldOut")}
                </Alert>
            )}
            {detail.options.length === 0 && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="keeta-options-empty">
                    {t("modifiers.options.empty")}
                </Typography>
            )}

            <Box sx={{ display: "grid", gap: 1 }}>
                {order.items.map(option => {
                    const name = option.displayName ?? option.code;
                    return (
                        <OptionRow
                            key={option.id}
                            option={option}
                            rowRef={order.rowRef(option.id)}
                            rowProps={order.rowProps(option.id)}
                            handle={
                                orderLocked ? null : (
                                    <DragHandle
                                        {...order.handleProps(option.id)}
                                        ariaLabel={t("modifiers.dragHandle", { name })}
                                        testId={`keeta-option-${option.id}-handle`}
                                    />
                                )
                            }
                            status={statuses?.options.get(option.id) ?? null}
                            pending={statuses?.pendingOptions[option.id]}
                            onToggle={enabled => void statuses?.setOptionEnabled(option.id, enabled)}
                            onOpen={() => onOpen(option)}
                        />
                    );
                })}
            </Box>
        </Box>
    );
}

interface OptionRowProps {
    option: KeetaOptionTO;
    rowRef: (element: HTMLElement | null) => void;
    /** Makes the whole row carry it, like the handle. */
    rowProps: SortableRowProps;
    /** The drag handle; null while the order is locked. */
    handle: React.ReactNode;
    /** Null: nothing to show (none read yet, none for this option, or no store above), so no pill or switch. */
    status: KeetaOptionStatusTO | null;
    /** The value asked for while the change is out. */
    pending: boolean | undefined;
    onToggle: (enabled: boolean) => void;
    onOpen: () => void;
}

function OptionRow({ option, rowRef, rowProps, handle, status, pending, onToggle, onOpen }: OptionRowProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { id } = option;
    return (
        <Box
            ref={rowRef}
            {...rowProps}
            data-testid={`keeta-option-row-${id}`}
            sx={{ display: "flex", alignItems: "center", gap: 0.5, border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, pr: 0.5, ...(handle === null ? {} : SORTABLE_ROW_SX) }}
        >
            <ButtonBase
                onClick={onOpen}
                data-testid={`keeta-option-open-${id}`}
                sx={{ flexGrow: 1, minWidth: 0, display: "flex", alignItems: "center", justifyContent: "flex-start", textAlign: "left", p: 1, borderRadius: 3 }}
            >
                <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }}>{option.displayName ?? option.code}</Typography>
                    {option.displayNameAr && (
                        <Typography variant="body2" dir="rtl" sx={{ color: ADMIN_TEXT_MUTED, textAlign: "left", wordBreak: "break-word" }}>
                            {option.displayNameAr}
                        </Typography>
                    )}
                    <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                        <Chip size="small" variant="outlined" label={option.code} data-testid={`keeta-option-code-${id}`} />
                        {option.keetaPrice === null ? (
                            <Chip size="small" color="warning" label={t("modifiers.options.noPrice")} data-testid={`keeta-option-no-price-${id}`} />
                        ) : (
                            <Chip
                                size="small"
                                label={t("modifiers.options.price", { price: formatBd(option.keetaPrice) })}
                                data-testid={`keeta-option-price-${id}`}
                            />
                        )}
                        <Chip
                            size="small"
                            label={t(`modifiers.options.sourceKinds.${option.sourceKind ?? "FREE"}`)}
                            data-testid={`keeta-option-source-${id}`}
                        />
                        {option.relatedProductId !== null && (
                            <Chip
                                size="small"
                                icon={<LinkRoundedIcon />}
                                label={t("modifiers.options.boundTo", {
                                    name: option.relatedProductName ?? `#${option.relatedProductId}`,
                                    kind: option.relatedKind ?? "",
                                })}
                                data-testid={`keeta-option-related-${id}`}
                            />
                        )}
                        {option.nestedGroups.length > 0 && (
                            <Chip
                                size="small"
                                icon={<AccountTreeRoundedIcon />}
                                label={t("modifiers.options.opens", { count: option.nestedGroups.length })}
                                data-testid={`keeta-option-nested-${id}`}
                            />
                        )}
                        {status !== null && <KeetaStatusPill status={status} testId={`keeta-option-status-${id}`} />}
                    </Box>
                    {status !== null && <KeetaStatusNote status={status} testId={`keeta-option-status-note-${id}`} />}
                </Box>
            </ButtonBase>
            {status !== null && (
                <Box sx={{ flexShrink: 0, display: "flex" }}>
                    <AdminSwitch
                        checked={pending ?? status.enabled}
                        disabled={pending !== undefined}
                        onChange={onToggle}
                        ariaLabel={t("modifiers.status.switchLabel", { name: option.displayName ?? option.code })}
                        testId={`keeta-option-switch-${id}`}
                    />
                </Box>
            )}
            {handle}
        </Box>
    );
}
