import * as React from "react";
import { useMemo, useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, InputAdornment, TextField, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { useTranslation } from "react-i18next";
import { AdminSwitch } from "../../../_shared/components/AdminSwitch";
import { DragHandle, SORTABLE_ROW_SX } from "../../../_shared/components/DragHandle";
import { ADMIN_PILL_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { useSortableList } from "../../../_shared/hooks/useSortableList";
import type { SortableRowProps } from "../../../_shared/hooks/useSortableList";
import { describeError } from "../../../_shared/utils/requestText";
import InfoHint from "../../../statistics/components/business/InfoHint";
import type { ModifierGroupSummaryTO, ModifierOptionTO } from "../../modifierGroupTypes";
import { shownError } from "../../utils/addonDraft";
import { OUR_PRICE_DECIMALS } from "../../utils/menuRules";
import type { OptionGroupContext } from "../../utils/modifierOptionDraft";
import { hasInlinePrice, inlinePriceError, inlinePriceText, priceRange, storedSwitch } from "../../utils/optionInlineEdits";
import type { OptionInlineEdits } from "../../utils/optionInlineEdits";
import { SMALL_OUTLINED_INPUT_CENTRED_SX } from "../menuFieldSx";
import { ROW_LIST_SX, SWITCH_TARGET_SX } from "./itemRowStyles";
import { ModifierOptionSheet } from "./ModifierOptionSheet";

interface GroupOptionListProps {
    /** Live options in position order, then archived ones. */
    options: readonly ModifierOptionTO[];
    /**
     * The open group. A REMOVE group's options come from recipes, so its list gives way to a note; locked options
     * mean no adding and no reordering, and the option sheet then edits the names only.
     */
    group: Pick<ModifierGroupSummaryTO, "id" | "kind" | "pricing" | "max" | "locked">;
    /** The sheet is read-only (archived) or saving. */
    disabled: boolean;
    /** Prices and switches changed here; the group sheet saves them. */
    edits: OptionInlineEdits;
    /** Save was pressed: from then on an emptied price shows too. */
    attempted: boolean;
    onPrice: (optionId: number, price: string) => void;
    onAvailable: (optionId: number, available: boolean) => void;
    /** The rows show drag handles in place of their price and switch. */
    reordering: boolean;
    onReorderDone: () => void;
    /** Rejects with the refusal; the list is put back and the refusal shown. */
    onReorder: (ids: number[]) => Promise<void>;
    /** The option sheet wrote an option (create, update, archive or restore). */
    onOptionSaved: (option: ModifierOptionTO) => void;
    /** Opens on a new option at once: the group was just made for it. */
    startAdding?: boolean;
}

interface OptionSheetState {
    open: boolean;
    /** null: a new option. */
    optionId: number | null;
}

// Outside the component so the sortable list gets the same function on every render.
const getOptionId = (option: ModifierOptionTO): number => option.id;

export const LAST_ROW_BUTTON_SX = { ...ADMIN_PILL_BUTTON_SX, minHeight: 40, px: 1 } as const;

const PRICE_FIELD_SX = {
    ...SMALL_OUTLINED_INPUT_CENTRED_SX,
    width: 96,
    flexShrink: 0,
    "& .MuiOutlinedInput-root": { pr: 1, bgcolor: "#fff", fontWeight: 700 },
    "& .MuiOutlinedInput-input": { px: 0, pl: 1, textAlign: "end", fontVariantNumeric: "tabular-nums" },
} as const;

/** The options of a group: live ones in order with their price and switch, then archived ones. A name, or Add option, opens the option sheet. */
export function GroupOptionList({
    options,
    group,
    disabled,
    edits,
    attempted,
    onPrice,
    onAvailable,
    reordering,
    onReorderDone,
    onReorder,
    onOptionSaved,
    startAdding = false,
}: GroupOptionListProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const locked = group.locked.options;
    const [actionError, setActionError] = useState<string | null>(null);
    const [sheet, setSheet] = useState<OptionSheetState>({ open: startAdding, optionId: null });
    const sheetOption = sheet.optionId === null ? null : options.find(option => option.id === sheet.optionId) ?? null;
    const otherDefaults = options.filter(option => !option.archived && option.isDefault && option.id !== sheet.optionId).length;
    const context = useMemo<OptionGroupContext>(
        () => ({ pricing: group.pricing, max: group.max, otherDefaults, locked: group.locked, kind: group.kind }),
        [group.pricing, group.max, otherDefaults, group.locked, group.kind]
    );
    const openSheet = (optionId: number | null): void => setSheet({ open: true, optionId });
    // Keeps optionId, so the sheet does not flip to "Add option" while it slides away.
    const closeSheet = (): void => setSheet(prev => ({ ...prev, open: false }));
    const live = options.filter(option => !option.archived);
    const archived = options.filter(option => option.archived);
    const order = useSortableList({
        items: live,
        getId: getOptionId,
        onReorder: ids => {
            setActionError(null);
            return onReorder(ids);
        },
        onError: failure => setActionError(describeError(failure, t("common.requestFailed"))),
        disabled: locked || disabled || !reordering,
    });

    if (group.kind === "REMOVE") {
        return (
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }} data-testid="modifier-group-options">
                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT }}>{t("modifierGroups.sheet.options")}</Typography>
                <Box sx={{ display: "flex" }} data-testid="modifier-group-options-remove-note">
                    <InfoHint text={t("modifierGroups.sheet.removeOptionsNote")} label={t("modifierGroups.sheet.options")} />
                </Box>
            </Box>
        );
    }

    const priceField = (option: ModifierOptionTO): React.JSX.Element => {
        return (
            <TextField
                size="small"
                value={inlinePriceText(option, edits[option.id])}
                onChange={event => onPrice(option.id, event.target.value)}
                onFocus={event => event.target.select()}
                error={shownError(inlinePriceError(edits[option.id]), attempted) !== null}
                disabled={disabled}
                sx={PRICE_FIELD_SX}
                InputProps={{
                    endAdornment: (
                        <InputAdornment position="end" sx={{ ml: 0.5, "& .MuiTypography-root": { fontSize: "0.8rem" } }}>
                            {t("modifierGroups.option.bd")}
                        </InputAdornment>
                    ),
                }}
                inputProps={{
                    inputMode: "decimal",
                    "aria-label": t("modifierGroups.option.priceLabel", { size: option.name }),
                    "data-testid": `modifier-group-option-price-${option.id}`,
                }}
            />
        );
    };

    const switchControl = (option: ModifierOptionTO): React.JSX.Element | null => {
        const stored = storedSwitch(option, group);
        if (stored === "none") return null;
        if (stored === "mixed") {
            return (
                <ButtonBase
                    onClick={() => openSheet(option.id)}
                    disabled={disabled}
                    sx={{ width: 64, minHeight: 40, flexShrink: 0, borderRadius: 2, color: "primary.main", fontSize: "0.75rem", fontWeight: 700, lineHeight: 1.2 }}
                    data-testid={`modifier-group-option-branches-${option.id}`}
                >
                    {t("modifierGroups.option.someBranches")}
                </ButtonBase>
            );
        }
        return (
            <Box component="label" sx={SWITCH_TARGET_SX}>
                <AdminSwitch
                    checked={edits[option.id]?.available ?? stored === "on"}
                    disabled={disabled}
                    onChange={next => onAvailable(option.id, next)}
                    ariaLabel={t("modifierGroups.option.switchLabel", { name: option.name })}
                    testId={`modifier-group-option-switch-${option.id}`}
                />
            </Box>
        );
    };

    const row = (
        option: ModifierOptionTO,
        handle: React.ReactNode,
        rowRef?: (element: HTMLElement | null) => void,
        rowProps?: SortableRowProps
    ): React.JSX.Element => {
        const priceError = shownError(inlinePriceError(edits[option.id]), attempted);
        const name = (
            <Box component="span" sx={{ display: "block", minWidth: 0 }}>
                <Box component="span" sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 0.75, rowGap: 0.25 }}>
                    <Typography
                        component="span"
                        sx={{ minWidth: 0, fontWeight: 700, lineHeight: 1.3, color: option.archived ? ADMIN_TEXT_MUTED : ADMIN_TEXT, overflowWrap: "anywhere" }}
                    >
                        {option.name}
                    </Typography>
                    {option.isDefault && (
                        <Chip component="span" size="small" label={t("modifierGroups.sheet.defaultChip")} data-testid={`modifier-group-option-default-${option.id}`} />
                    )}
                    {option.archived && (
                        <Chip component="span" size="small" variant="outlined" label={t("common.archived")} data-testid={`modifier-group-option-archived-${option.id}`} />
                    )}
                </Box>
                {/* A price that cannot be typed here (one per size, or locked) is read here and changed in the option's sheet. */}
                {!reordering && !hasInlinePrice(option, group) && (
                    <Typography component="span" variant="body2" sx={{ display: "block", color: ADMIN_TEXT_MUTED }} data-testid={`modifier-group-option-range-${option.id}`}>
                        {/* A range reads low to high in Arabic too. */}
                        <Box component="span" dir="ltr" sx={{ display: "inline-block" }}>{priceRange(option.prices)}</Box> {t("modifierGroups.option.bd")}
                    </Typography>
                )}
            </Box>
        );
        return (
            <Box
                key={option.id}
                ref={rowRef}
                {...rowProps}
                data-testid={`modifier-group-option-${option.id}`}
                sx={{ px: 1, minWidth: 0, ...(reordering && handle !== null ? SORTABLE_ROW_SX : {}) }}
            >
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, minHeight: 56, py: 0.5 }}>
                    {reordering ? (
                        <>
                            <Box sx={{ flexGrow: 1, minWidth: 0, pl: 0.75 }}>{name}</Box>
                            <Box sx={{ "& .MuiIconButton-root": { width: 40, height: 40 } }}>{handle}</Box>
                        </>
                    ) : (
                        <>
                            <ButtonBase
                                onClick={() => openSheet(option.id)}
                                disabled={disabled}
                                focusRipple
                                data-testid={`modifier-group-option-open-${option.id}`}
                                sx={{ flexGrow: 1, minWidth: 0, minHeight: 44, justifyContent: "flex-start", textAlign: "start", borderRadius: 2, pl: 0.75 }}
                            >
                                {name}
                            </ButtonBase>
                            {hasInlinePrice(option, group) && priceField(option)}
                            {switchControl(option)}
                        </>
                    )}
                </Box>
                {priceError !== null && (
                    <Typography
                        variant="caption"
                        color="error"
                        role="alert"
                        sx={{ display: "block", textAlign: "end", px: 0.75, pb: 0.75 }}
                        data-testid={`modifier-group-option-price-error-${option.id}`}
                    >
                        {t(`validation.${priceError}`, { decimals: OUR_PRICE_DECIMALS })}
                    </Typography>
                )}
            </Box>
        );
    };

    const canAdd = !locked && !disabled && !reordering;

    return (
        <Box data-testid="modifier-group-options">
            {actionError !== null && (
                <Alert severity="error" sx={{ mb: 1 }} data-testid="modifier-group-options-error">
                    {actionError}
                </Alert>
            )}
            <Box sx={ROW_LIST_SX} role="group" aria-label={t("modifierGroups.sheet.options")}>
                {options.length === 0 && (
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, px: 1.75, py: 2 }} data-testid="modifier-group-options-empty">
                        {t("modifierGroups.sheet.noOptions")}
                    </Typography>
                )}
                {order.items.map(option =>
                    row(
                        option,
                        <DragHandle
                            {...order.handleProps(option.id)}
                            ariaLabel={t("common.dragHandle", { name: option.name })}
                            testId={`modifier-group-option-handle-${option.id}`}
                        />,
                        order.rowRef(option.id),
                        order.rowProps(option.id)
                    )
                )}
                {!reordering && archived.map(option => row(option, null))}
                {canAdd && (
                    <Box sx={{ px: 0.75, py: 1 }}>
                        <Button startIcon={<AddRoundedIcon />} onClick={() => openSheet(null)} sx={LAST_ROW_BUTTON_SX} data-testid="modifier-group-add-option">
                            {t("modifierGroups.sheet.addOption")}
                        </Button>
                    </Box>
                )}
                {reordering && (
                    <Box sx={{ px: 0.75, py: 1 }}>
                        <Button onClick={onReorderDone} sx={LAST_ROW_BUTTON_SX} data-testid="modifier-group-options-reorder-done">
                            {t("modifierGroups.done")}
                        </Button>
                    </Box>
                )}
            </Box>
            <ModifierOptionSheet
                open={sheet.open}
                groupId={group.id}
                option={sheetOption}
                context={context}
                edit={sheet.optionId === null ? undefined : edits[sheet.optionId]}
                onSaved={onOptionSaved}
                onClose={closeSheet}
            />
        </Box>
    );
}
