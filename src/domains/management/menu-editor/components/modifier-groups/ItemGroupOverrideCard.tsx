import * as React from "react";
import { useState } from "react";
import { Box, ButtonBase, IconButton, TextField, Typography } from "@mui/material";
import ArrowBackIosNewRoundedIcon from "@mui/icons-material/ArrowBackIosNewRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { useTranslation } from "react-i18next";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import InfoHint from "../../../statistics/components/business/InfoHint";
import { formatBd } from "../../../statistics/components/business/businessFormat";
import type { ItemModifiersTO, ResolvedGroupTO, ResolvedOptionTO } from "../../modifierGroupTypes";
import { findOptionOverride, seedOptionPrices, updateGroupOverride, updateOptionOverride } from "../../utils/itemOverrideDraft";
import type { GroupOverrideDraft, ItemGroupErrors, ItemModifiersDraft, OptionOverrideDraft } from "../../utils/itemOverrideDraft";
import { parseMoney } from "../../utils/menuRules";
import type { ItemSize } from "../../types";
import { ROUNDED_SMALL_FIELD_SX } from "../menuFieldSx";
import { CHANGED_COLOR, ChangedMark } from "./ChangedMark";
import { ROW_LIST_SX, SWITCH_TARGET_SX } from "./itemRowStyles";
import { OptionPriceFields } from "./OptionPriceFields";

/** The rule the group has with no override of this item: what a blank min or max falls back to. */
export interface InheritedRule {
    min: number;
    max: number | null;
}

interface ItemGroupOverrideCardProps {
    group: ResolvedGroupTO;
    /** What the draft holds for this group; null when it inherits everything. */
    override: GroupOverrideDraft | null;
    errors: ItemGroupErrors;
    inherited: InheritedRule;
    /** The option's default with no override of this item. */
    inheritedDefault: (optionId: number, resolved: boolean) => boolean;
    /** The item as read, for seeding a price override from what each size pays now. */
    item: ItemModifiersTO;
    /** The size whose prices the option rows show. */
    size: ItemSize;
    /** Save was pressed: from then on a missing figure shows too. */
    attempted: boolean;
    /** Attached to this item directly, so it can be removed. */
    removable: boolean;
    disabled: boolean;
    backRef: React.Ref<HTMLButtonElement>;
    onBack: () => void;
    onUpdate: (change: (draft: ItemModifiersDraft) => ItemModifiersDraft) => void;
    onRemove: (groupId: number) => void;
}

/** What one item changes in one group: on or off, its min and max, and its options one by one. */
export function ItemGroupOverrideCard({
    group,
    override,
    errors,
    inherited,
    inheritedDefault,
    item,
    size,
    attempted,
    removable,
    disabled,
    backRef,
    onBack,
    onUpdate,
    onRemove,
}: ItemGroupOverrideCardProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const [expanded, setExpanded] = useState<ReadonlySet<number>>(new Set());
    const hidden = override?.hidden ?? false;
    // SYSTEM and REMOVE groups take only the switch and the position.
    const plain = group.kind === "SYSTEM" || group.kind === "REMOVE";
    const id = group.groupId;

    const setHidden = (visible: boolean): void => onUpdate(draft => updateGroupOverride(draft, id, current => ({ ...current, hidden: !visible })));
    const setLimit = (field: "min" | "max", value: string): void => onUpdate(draft => updateGroupOverride(draft, id, current => ({ ...current, [field]: value })));
    const toggleOption = (optionId: number): void =>
        setExpanded(current => {
            const next = new Set(current);
            if (!next.delete(optionId)) next.add(optionId);
            return next;
        });

    /** What the option costs at the shown size; null when that is not known or it is not sold there. */
    const priceNow = (option: ResolvedOptionTO, optionOverride: OptionOverrideDraft | null): number | null => {
        const prices = optionOverride?.prices ?? null;
        if (prices !== null) {
            const row = prices.find(entry => entry.size === size) ?? prices.find(entry => entry.size === null);
            return row === undefined || !row.offered ? null : parseMoney(row.price);
        }
        // The item was read with its stored price in it, so once that is undone the general price is not known here.
        const stored = item.overrides.find(entry => entry.groupId === id)?.options.find(entry => entry.optionId === option.optionId);
        return stored !== undefined && stored.prices !== null ? null : option.price;
    };

    const optionRow = (option: ResolvedOptionTO): React.JSX.Element => {
        const optionId = option.optionId;
        // A REMOVE option is an ingredient of the recipe: it is listed, never edited.
        if (optionId === null || plain) {
            return (
                <Box key={`c${option.componentId}-${option.name}`} sx={{ px: 1.75, py: 1.25, minWidth: 0 }} data-testid={`item-option-component-${option.componentId}`}>
                    <Typography sx={{ color: ADMIN_TEXT, overflowWrap: "anywhere" }}>{option.name}</Typography>
                </Box>
            );
        }
        const optionOverride = findOptionOverride(override, optionId);
        const optionHidden = optionOverride?.hidden ?? false;
        const isDefault = optionOverride?.isDefault ?? inheritedDefault(optionId, option.isDefault);
        const prices = optionOverride?.prices ?? null;
        const optionErrors = errors.options[optionId];
        const invalid =
            optionErrors !== undefined &&
            (optionErrors.sizeNeeded || optionErrors.priceNeeded || optionErrors.prices.some(row => row.price !== null || row.keetaPrice !== null));
        // A refused Save must show the figure it was refused for, also on an option that is folded.
        const open = expanded.has(optionId) || (attempted && invalid);
        const price = priceNow(option, optionOverride);
        const setOption = (change: (current: OptionOverrideDraft) => OptionOverrideDraft): void =>
            onUpdate(draft => updateOptionOverride(draft, id, optionId, change));
        const switchRow = (label: string, changed: boolean, control: React.JSX.Element): React.JSX.Element => (
            <Box component="label" sx={{ display: "flex", alignItems: "center", gap: 1, minHeight: 40, minWidth: 0, cursor: disabled ? "default" : "pointer" }}>
                <Typography variant="body2" sx={{ color: ADMIN_TEXT, overflowWrap: "anywhere" }}>
                    {label}
                </Typography>
                {changed && <ChangedMark />}
                <Box sx={{ flexGrow: 1 }} />
                {control}
            </Box>
        );
        return (
            <Box key={optionId} data-testid={`item-option-${optionId}`} sx={{ minWidth: 0 }}>
                <Box sx={{ display: "flex", alignItems: "stretch", minHeight: 56 }}>
                    <ButtonBase
                        onClick={() => toggleOption(optionId)}
                        aria-expanded={open}
                        focusRipple
                        data-testid={`item-option-toggle-${optionId}`}
                        sx={{ flexGrow: 1, minWidth: 0, justifyContent: "flex-start", textAlign: "start", gap: 0.5, pl: 1.75, pr: 1, py: 1 }}
                    >
                        <Box sx={{ minWidth: 0 }}>
                            <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 1, rowGap: 0.25 }}>
                                <Typography component="span" sx={{ fontWeight: 700, color: optionHidden ? ADMIN_TEXT_MUTED : ADMIN_TEXT, overflowWrap: "anywhere" }}>
                                    {option.name}
                                </Typography>
                                {optionOverride !== null && <ChangedMark testId={`item-option-changed-${optionId}`} />}
                            </Box>
                            <Typography component="span" variant="body2" sx={{ display: "block", color: ADMIN_TEXT_MUTED }} data-testid={`item-option-summary-${optionId}`}>
                                {price !== null && (
                                    <Box component="span" sx={prices !== null ? { color: CHANGED_COLOR, fontWeight: 700 } : undefined}>
                                        {t("modifierGroups.itemSheet.price", { price: formatBd(price) })}
                                    </Box>
                                )}
                                {price !== null && isDefault && " · "}
                                {isDefault && t("modifierGroups.itemSheet.optionDefault")}
                            </Typography>
                        </Box>
                        <Box sx={{ flexGrow: 1 }} />
                        <ExpandMoreRoundedIcon fontSize="small" sx={{ color: ADMIN_TEXT_MUTED, flexShrink: 0, transform: open ? "rotate(180deg)" : "none" }} />
                    </ButtonBase>
                    <Box component="label" sx={{ ...SWITCH_TARGET_SX, mr: 1.25 }}>
                        <AdminSwitch
                            checked={!optionHidden}
                            disabled={disabled}
                            onChange={visible => setOption(current => ({ ...current, hidden: !visible }))}
                            ariaLabel={t("modifierGroups.itemSheet.optionVisible", { name: option.name })}
                            testId={`item-option-visible-${optionId}`}
                        />
                    </Box>
                </Box>
                {open && (
                    <Box sx={{ px: 1.75, pb: 1.5, display: "grid", gap: 0.5, minWidth: 0 }}>
                        {switchRow(
                            t("modifierGroups.itemSheet.optionDefault"),
                            (optionOverride?.isDefault ?? null) !== null,
                            <AdminSwitch
                                checked={isDefault}
                                disabled={disabled}
                                onChange={next =>
                                    // Back to what the group says means no override at all.
                                    setOption(current => ({ ...current, isDefault: next === inheritedDefault(optionId, option.isDefault) ? null : next }))
                                }
                                ariaLabel={t("modifierGroups.itemSheet.optionDefault")}
                                testId={`item-option-default-${optionId}`}
                            />
                        )}
                        {switchRow(
                            t("modifierGroups.itemSheet.priceOverride"),
                            prices !== null,
                            <AdminSwitch
                                checked={prices !== null}
                                disabled={disabled}
                                onChange={on => setOption(current => ({ ...current, prices: on ? seedOptionPrices(item, id, optionId, group.pricing) : null }))}
                                ariaLabel={t("modifierGroups.itemSheet.priceOverride")}
                                testId={`item-option-price-switch-${optionId}`}
                            />
                        )}
                        {prices !== null && (
                            <OptionPriceFields
                                prices={prices}
                                errors={optionErrors?.prices ?? []}
                                attempted={attempted}
                                disabled={disabled}
                                sizeNeededText={optionErrors?.sizeNeeded && attempted ? t("modifierGroups.option.validation.sizeNeeded") : undefined}
                                testIdPrefix={`item-option-${optionId}`}
                                onChange={(rowSize: ItemSize, field, value) =>
                                    setOption(current => ({
                                        ...current,
                                        prices: (current.prices ?? []).map(row => (row.size === rowSize ? { ...row, [field]: value } : row)),
                                    }))
                                }
                                onOffered={(rowSize: ItemSize, offered) =>
                                    setOption(current => ({
                                        ...current,
                                        prices: (current.prices ?? []).map(row => (row.size === rowSize ? { ...row, offered } : row)),
                                    }))
                                }
                            />
                        )}
                        {prices !== null && attempted && optionErrors?.priceNeeded && (
                            <Typography variant="caption" color="error" data-testid={`item-option-price-needed-${optionId}`}>
                                {t("modifierGroups.itemSheet.validation.priceNeeded")}
                            </Typography>
                        )}
                    </Box>
                )}
            </Box>
        );
    };

    const limitField = (field: "min" | "max"): React.JSX.Element => {
        const label = field === "min" ? t("modifierGroups.itemSheet.min") : t("modifierGroups.itemSheet.max");
        const placeholder = field === "min" ? String(inherited.min) : inherited.max === null ? "∞" : String(inherited.max);
        return (
            <Box component="label" sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ color: ADMIN_TEXT }}>
                    {label}
                </Typography>
                <TextField
                    size="small"
                    value={override?.[field] ?? ""}
                    onChange={event => setLimit(field, event.target.value)}
                    error={field === "min" ? errors.min : errors.max || errors.maxBelowMin}
                    disabled={disabled}
                    sx={{ ...ROUNDED_SMALL_FIELD_SX, width: 68, flexShrink: 0 }}
                    inputProps={{ inputMode: "numeric", placeholder, "aria-label": label, "data-testid": `item-group-${field}-${id}`, style: { textAlign: "center" } }}
                />
            </Box>
        );
    };
    const limitErrors = [
        ...(errors.min ? [t("modifierGroups.itemSheet.validation.minAbove")] : []),
        ...(errors.max ? [t("modifierGroups.itemSheet.validation.maxBelowOne")] : []),
        ...(errors.maxBelowMin ? [t("modifierGroups.itemSheet.validation.maxBelowMin")] : []),
    ];
    const limitsChanged = (override?.min ?? "").trim() !== "" || (override?.max ?? "").trim() !== "";

    return (
        <Box data-testid={`item-group-details-${id}`} sx={{ minWidth: 0 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minHeight: 48, mb: 1.5 }}>
                <IconButton
                    ref={backRef}
                    onClick={onBack}
                    aria-label={t("modifierGroups.itemSheet.back")}
                    data-testid="item-group-back"
                    sx={{ width: 40, height: 40, ml: -1.25, flexShrink: 0 }}
                >
                    <ArrowBackIosNewRoundedIcon fontSize="small" sx={theme => (theme.direction === "rtl" ? { transform: "scaleX(-1)" } : {})} />
                </IconButton>
                <Box sx={{ flexGrow: 1, minWidth: 0, display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 1, rowGap: 0.25 }}>
                    <Typography component="h3" sx={{ fontWeight: 700, fontSize: "1.05rem", color: hidden ? ADMIN_TEXT_MUTED : ADMIN_TEXT, overflowWrap: "anywhere" }}>
                        {group.name}
                    </Typography>
                    {hidden && <ChangedMark testId={`item-group-off-${id}`} />}
                </Box>
                <Box component="label" sx={{ ...SWITCH_TARGET_SX, mr: 1.25 }}>
                    <AdminSwitch
                        checked={!hidden}
                        disabled={disabled}
                        onChange={setHidden}
                        ariaLabel={t("modifierGroups.itemSheet.optionVisible", { name: group.name })}
                        testId={`item-group-visible-${id}`}
                    />
                </Box>
            </Box>

            <Box sx={{ display: "grid", gap: 1.5, minWidth: 0 }}>
                {(!plain || (override !== null && override.priority !== null)) && (
                    <Box sx={ROW_LIST_SX}>
                        {!plain && (
                            <Box sx={{ px: 1.75, py: 1.25, minWidth: 0 }}>
                                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
                                    <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT }}>{t("modifierGroups.itemSheet.picks")}</Typography>
                                    <InfoHint text={t("modifierGroups.itemSheet.inheritHint")} label={t("modifierGroups.itemSheet.picks")} />
                                    {limitsChanged && <ChangedMark testId={`item-group-limits-changed-${id}`} />}
                                </Box>
                                <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 2, rowGap: 1 }}>
                                    {limitField("min")}
                                    {limitField("max")}
                                </Box>
                                {limitErrors.map(message => (
                                    <Typography key={message} variant="caption" color="error" sx={{ display: "block", mt: 0.75 }}>
                                        {message}
                                    </Typography>
                                ))}
                            </Box>
                        )}
                        {override !== null && override.priority !== null && (
                            <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.75, minHeight: 48 }} data-testid={`item-group-order-changed-${id}`}>
                                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT }}>{t("modifierGroups.itemSheet.order")}</Typography>
                                <ChangedMark />
                            </Box>
                        )}
                    </Box>
                )}
                {group.options.length > 0 && <Box sx={ROW_LIST_SX}>{group.options.map(optionRow)}</Box>}
                {removable && (
                    <Box sx={ROW_LIST_SX}>
                        <ButtonBase
                            onClick={() => onRemove(id)}
                            disabled={disabled}
                            data-testid={`item-group-remove-${id}`}
                            sx={{ width: "100%", minHeight: 48, justifyContent: "flex-start", px: 1.75, color: "error.main", fontWeight: 700, fontSize: "1rem", textAlign: "start" }}
                        >
                            {t("modifierGroups.itemSheet.removeGroup")}
                        </ButtonBase>
                    </Box>
                )}
            </Box>
        </Box>
    );
}
