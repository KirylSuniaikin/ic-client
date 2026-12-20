import * as React from "react";
import { useState } from "react";
import { Box, Button, ButtonBase, Chip, TextField, Typography } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { useTranslation } from "react-i18next";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { ADMIN_HAIRLINE, ADMIN_PILL_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import type { ItemModifiersTO, ResolvedGroupTO, ResolvedOptionTO } from "../../modifierGroupTypes";
import { findOptionOverride, seedOptionPrices, updateGroupOverride, updateOptionOverride } from "../../utils/itemOverrideDraft";
import type { GroupOverrideDraft, ItemGroupErrors, ItemModifiersDraft, OptionOverrideDraft } from "../../utils/itemOverrideDraft";
import type { ItemSize } from "../../types";
import { ROUNDED_SMALL_FIELD_SX } from "../menuFieldSx";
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
    /** Save was pressed: from then on a missing figure shows too. */
    attempted: boolean;
    /** Attached to this item directly, so it can be removed. */
    removable: boolean;
    disabled: boolean;
    /** The drag handle, supplied by the sheet's sortable list. */
    handle: React.ReactNode;
    onUpdate: (change: (draft: ItemModifiersDraft) => ItemModifiersDraft) => void;
    onReset: (groupId: number) => void;
    onRemove: (groupId: number) => void;
}

/** One inherited group of an item: switch it off, change its min and max, and treat its options one by one. */
export function ItemGroupOverrideCard({
    group,
    override,
    errors,
    inherited,
    inheritedDefault,
    item,
    attempted,
    removable,
    disabled,
    handle,
    onUpdate,
    onReset,
    onRemove,
}: ItemGroupOverrideCardProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const [expanded, setExpanded] = useState(false);
    const hidden = override?.hidden ?? false;
    // SYSTEM and REMOVE groups take only the switch and the position.
    const plain = group.kind === "SYSTEM" || group.kind === "REMOVE";
    const customised = override !== null;
    const id = group.groupId;

    const setHidden = (visible: boolean): void => onUpdate(draft => updateGroupOverride(draft, id, current => ({ ...current, hidden: !visible })));
    const setLimit = (field: "min" | "max", value: string): void => onUpdate(draft => updateGroupOverride(draft, id, current => ({ ...current, [field]: value })));

    const optionRow = (option: ResolvedOptionTO): React.JSX.Element => {
        const optionId = option.optionId;
        const label = (
            <>
                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }}>{option.name}</Typography>
                {option.nameAr && (
                    <Typography variant="body2" dir="rtl" sx={{ color: ADMIN_TEXT_MUTED, textAlign: "left", wordBreak: "break-word" }}>
                        {option.nameAr}
                    </Typography>
                )}
            </>
        );
        // A REMOVE option is an ingredient of the recipe: it is listed, never edited.
        if (optionId === null || plain) {
            return (
                <Box key={`c${option.componentId}-${option.name}`} sx={{ minWidth: 0 }} data-testid={`item-option-component-${option.componentId}`}>
                    {label}
                </Box>
            );
        }
        const optionOverride = findOptionOverride(override, optionId);
        const optionHidden = optionOverride?.hidden ?? false;
        const isDefault = optionOverride?.isDefault ?? inheritedDefault(optionId, option.isDefault);
        const prices = optionOverride?.prices ?? null;
        const optionErrors = errors.options[optionId];
        const setOption = (change: (current: OptionOverrideDraft) => OptionOverrideDraft): void =>
            onUpdate(draft => updateOptionOverride(draft, id, optionId, change));
        return (
            <Box
                key={optionId}
                data-testid={`item-option-${optionId}`}
                sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.25, minWidth: 0, opacity: optionHidden ? 0.6 : 1 }}
            >
                <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start", minWidth: 0 }}>
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        {label}
                        {optionHidden && <Chip size="small" variant="outlined" label={t("modifierGroups.itemSheet.offForItem")} sx={{ mt: 0.5 }} />}
                    </Box>
                    <AdminSwitch
                        size="small"
                        checked={!optionHidden}
                        disabled={disabled}
                        onChange={visible => setOption(current => ({ ...current, hidden: !visible }))}
                        ariaLabel={t("modifierGroups.itemSheet.optionVisible", { name: option.name })}
                        testId={`item-option-visible-${optionId}`}
                    />
                </Box>
                {!optionHidden && (
                    <Box sx={{ display: "grid", gap: 0.75, mt: 1 }}>
                        <Box component="label" sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                            <AdminSwitch
                                size="small"
                                checked={isDefault}
                                disabled={disabled}
                                onChange={next =>
                                    // Back to what the group says means no override at all.
                                    setOption(current => ({ ...current, isDefault: next === inheritedDefault(optionId, option.isDefault) ? null : next }))
                                }
                                ariaLabel={t("modifierGroups.itemSheet.optionDefault")}
                                testId={`item-option-default-${optionId}`}
                            />
                            <Typography variant="body2" sx={{ color: ADMIN_TEXT, wordBreak: "break-word" }}>
                                {t("modifierGroups.itemSheet.optionDefault")}
                            </Typography>
                        </Box>
                        <Box component="label" sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
                            <AdminSwitch
                                size="small"
                                checked={prices !== null}
                                disabled={disabled}
                                onChange={on =>
                                    setOption(current => ({ ...current, prices: on ? seedOptionPrices(item, id, optionId, group.pricing) : null }))
                                }
                                ariaLabel={t("modifierGroups.itemSheet.priceOverride")}
                                testId={`item-option-price-switch-${optionId}`}
                            />
                            <Typography variant="body2" sx={{ color: ADMIN_TEXT, wordBreak: "break-word" }}>
                                {t("modifierGroups.itemSheet.priceOverride")}
                            </Typography>
                        </Box>
                        {prices !== null && (
                            <OptionPriceFields
                                prices={prices}
                                errors={optionErrors?.prices ?? []}
                                attempted={attempted}
                                disabled={disabled}
                                sizeNeededText={optionErrors?.sizeNeeded && attempted ? t("modifierGroups.option.validation.sizeNeeded") : undefined}
                                testIdPrefix={`item-option-${optionId}`}
                                onChange={(size: ItemSize, field, value) =>
                                    setOption(current => ({
                                        ...current,
                                        prices: (current.prices ?? []).map(row => (row.size === size ? { ...row, [field]: value } : row)),
                                    }))
                                }
                                onOffered={(size: ItemSize, offered) =>
                                    setOption(current => ({
                                        ...current,
                                        prices: (current.prices ?? []).map(row => (row.size === size ? { ...row, offered } : row)),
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
        const invalid = field === "min" ? errors.min : errors.max || errors.maxBelowMin;
        const message = field === "min" ? t("modifierGroups.itemSheet.validation.minAbove") : errors.max ? t("modifierGroups.itemSheet.validation.maxBelowOne") : t("modifierGroups.itemSheet.validation.maxBelowMin");
        const placeholder = field === "min" ? String(inherited.min) : inherited.max === null ? "∞" : String(inherited.max);
        return (
            <TextField
                size="small"
                label={field === "min" ? t("modifierGroups.itemSheet.min") : t("modifierGroups.itemSheet.max")}
                value={override?.[field] ?? ""}
                onChange={event => setLimit(field, event.target.value)}
                error={invalid}
                helperText={invalid ? message : undefined}
                disabled={disabled}
                InputLabelProps={{ shrink: true }}
                sx={{ ...ROUNDED_SMALL_FIELD_SX, minWidth: 0 }}
                inputProps={{ inputMode: "numeric", placeholder, "data-testid": `item-group-${field}-${id}` }}
            />
        );
    };

    return (
        <Box
            data-testid={`item-group-${id}`}
            sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1, pr: 0.5, minWidth: 0, opacity: hidden ? 0.65 : 1 }}
        >
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0 }}>
                <ButtonBase
                    component="div"
                    onClick={() => setExpanded(open => !open)}
                    aria-expanded={expanded}
                    focusRipple
                    data-testid={`item-group-toggle-${id}`}
                    sx={{ flexGrow: 1, minWidth: 0, display: "flex", justifyContent: "flex-start", alignItems: "flex-start", gap: 0.5, textAlign: "left", borderRadius: 2, p: 0.5 }}
                >
                    <ExpandMoreRoundedIcon sx={{ transform: expanded ? "none" : "rotate(-90deg)", color: ADMIN_TEXT_MUTED, flexShrink: 0, mt: 0.25 }} />
                    <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }}>{group.name}</Typography>
                        {group.nameAr && (
                            <Typography variant="body2" dir="rtl" sx={{ color: ADMIN_TEXT_MUTED, textAlign: "left", wordBreak: "break-word" }}>
                                {group.nameAr}
                            </Typography>
                        )}
                        <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                            {hidden && <Chip size="small" label={t("modifierGroups.itemSheet.offForItem")} data-testid={`item-group-off-${id}`} />}
                            {group.source === "ITEM" ? (
                                <Chip size="small" variant="outlined" label={t("modifierGroups.itemSheet.itemOnly")} />
                            ) : (
                                <Chip size="small" variant="outlined" label={t("modifierGroups.itemSheet.fromCategory")} />
                            )}
                            {customised && <Chip size="small" label={t("modifierGroups.itemSheet.customised")} data-testid={`item-group-customised-${id}`} />}
                        </Box>
                    </Box>
                </ButtonBase>
                <AdminSwitch
                    size="small"
                    checked={!hidden}
                    disabled={disabled}
                    onChange={setHidden}
                    ariaLabel={t("modifierGroups.itemSheet.offeredForItem")}
                    testId={`item-group-visible-${id}`}
                />
                {handle}
            </Box>

            {expanded && (
                <Box sx={{ mt: 1, pl: 0.5, pr: 0.5, display: "grid", gap: 1.25, minWidth: 0 }}>
                    {!plain && (
                        <Box>
                            <Box sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 1.5 }}>
                                {limitField("min")}
                                {limitField("max")}
                            </Box>
                            <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block", mt: 0.5 }}>
                                {t("modifierGroups.itemSheet.inheritHint")}
                            </Typography>
                        </Box>
                    )}
                    {group.options.length > 0 && <Box sx={{ display: "grid", gap: 0.75, minWidth: 0 }}>{group.options.map(optionRow)}</Box>}
                    <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                        {customised && (
                            <Button size="small" onClick={() => onReset(id)} disabled={disabled} sx={ADMIN_PILL_BUTTON_SX} data-testid={`item-group-reset-${id}`}>
                                {t("modifierGroups.itemSheet.resetGroup")}
                            </Button>
                        )}
                        {removable && (
                            <Button size="small" color="error" onClick={() => onRemove(id)} disabled={disabled} sx={ADMIN_PILL_BUTTON_SX} data-testid={`item-group-remove-${id}`}>
                                {t("modifierGroups.itemSheet.removeGroup")}
                            </Button>
                        )}
                    </Box>
                </Box>
            )}
        </Box>
    );
}
