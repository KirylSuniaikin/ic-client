import * as React from "react";
import { useMemo, useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { useTranslation } from "react-i18next";
import { DragHandle } from "../../../_shared/components/DragHandle";
import { ADMIN_HAIRLINE, ADMIN_PILL_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { useSortableList } from "../../../_shared/hooks/useSortableList";
import { describeError } from "../../../_shared/utils/requestText";
import { formatBd } from "../../../statistics/components/business/businessFormat";
import InfoHint from "../../../statistics/components/business/InfoHint";
import type { ModifierGroupSummaryTO, ModifierOptionTO, PriceTO } from "../../modifierGroupTypes";
import type { OptionGroupContext } from "../../utils/modifierOptionDraft";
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
    /** Rejects with the refusal; the list is put back and the refusal shown. */
    onReorder: (ids: number[]) => Promise<void>;
    /** The option sheet wrote an option (create, update, archive or restore). */
    onOptionSaved: (option: ModifierOptionTO) => void;
}

interface OptionSheetState {
    open: boolean;
    /** null: a new option. */
    optionId: number | null;
}

// Outside the component so the sortable list gets the same function on every render.
const getOptionId = (option: ModifierOptionTO): number => option.id;

/** "0.500", or "S 0.300 · M 0.400 · L 0.500" for a price per size. */
export function priceSummary(prices: readonly PriceTO[]): string {
    const sized = prices.filter(price => price.size !== null);
    if (sized.length === 0) return formatBd(prices[0]?.price);
    return sized.map(price => `${price.size} ${formatBd(price.price)}`).join(" · ");
}

/** The options of a group: live ones in order (drag to reorder), then archived ones. A row, or Add option, opens the option sheet. */
export function GroupOptionList({ options, group, disabled, onReorder, onOptionSaved }: GroupOptionListProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const removeGroup = group.kind === "REMOVE";
    const locked = group.locked.options;
    const [actionError, setActionError] = useState<string | null>(null);
    const [sheet, setSheet] = useState<OptionSheetState>({ open: false, optionId: null });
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
        disabled: locked || disabled,
    });

    const row = (option: ModifierOptionTO, handle: React.ReactNode, rowRef?: (element: HTMLElement | null) => void): React.JSX.Element => (
        <Box
            key={option.id}
            ref={rowRef}
            data-testid={`modifier-group-option-${option.id}`}
            sx={{ display: "flex", alignItems: "center", gap: 0.5, border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1, pr: 0.5, minWidth: 0 }}
        >
            <ButtonBase
                component="div"
                onClick={() => openSheet(option.id)}
                disabled={disabled}
                focusRipple
                data-testid={`modifier-group-option-open-${option.id}`}
                sx={{ flexGrow: 1, minWidth: 0, display: "block", textAlign: "left", borderRadius: 2, p: 0.5 }}
            >
                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }}>{option.name}</Typography>
                {option.nameAr && (
                    <Typography variant="body2" dir="rtl" sx={{ color: ADMIN_TEXT_MUTED, textAlign: "left", wordBreak: "break-word" }}>
                        {option.nameAr}
                    </Typography>
                )}
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, wordBreak: "break-word" }} data-testid={`modifier-group-option-price-${option.id}`}>
                    {priceSummary(option.prices)}
                </Typography>
                {(option.isDefault || option.archived) && (
                    <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                        {option.isDefault && <Chip size="small" label={t("modifierGroups.sheet.defaultChip")} data-testid={`modifier-group-option-default-${option.id}`} />}
                        {option.archived && (
                            <Chip size="small" variant="outlined" label={t("common.archived")} data-testid={`modifier-group-option-archived-${option.id}`} />
                        )}
                    </Box>
                )}
            </ButtonBase>
            {handle}
        </Box>
    );

    return (
        <Box data-testid="modifier-group-options">
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 0.75 }}>
                <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, flexGrow: removeGroup ? 0 : 1 }}>{t("modifierGroups.sheet.options")}</Typography>
                {removeGroup && (
                    <Box sx={{ display: "flex" }} data-testid="modifier-group-options-remove-note">
                        <InfoHint text={t("modifierGroups.sheet.removeOptionsNote")} label={t("modifierGroups.sheet.options")} />
                    </Box>
                )}
                {!removeGroup && !locked && !disabled && (
                    <Button size="small" startIcon={<AddRoundedIcon />} onClick={() => openSheet(null)} sx={ADMIN_PILL_BUTTON_SX} data-testid="modifier-group-add-option">
                        {t("modifierGroups.sheet.addOption")}
                    </Button>
                )}
            </Box>

            {!removeGroup && (
                <>
                    {actionError !== null && (
                        <Alert severity="error" sx={{ mb: 1 }} data-testid="modifier-group-options-error">
                            {actionError}
                        </Alert>
                    )}
                    {options.length === 0 && (
                        <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="modifier-group-options-empty">
                            {t("modifierGroups.sheet.noOptions")}
                        </Typography>
                    )}
                    <Box sx={{ display: "grid", gap: 0.75 }}>
                        {order.items.map(option =>
                            row(
                                option,
                                locked ? null : (
                                    <DragHandle
                                        {...order.handleProps(option.id)}
                                        ariaLabel={t("common.dragHandle", { name: option.name })}
                                        testId={`modifier-group-option-handle-${option.id}`}
                                    />
                                ),
                                order.rowRef(option.id)
                            )
                        )}
                        {archived.map(option => row(option, null))}
                    </Box>
                    <ModifierOptionSheet
                        open={sheet.open}
                        groupId={group.id}
                        option={sheetOption}
                        context={context}
                        onSaved={onOptionSaved}
                        onClose={closeSheet}
                    />
                </>
            )}
        </Box>
    );
}
