import * as React from "react";
import { useState } from "react";
import { Alert, Autocomplete, Box, Button, createFilterOptions, InputAdornment, MenuItem, TextField, Typography } from "@mui/material";
import ResponsiveSheet, { SHEET_Z_INDEX } from "../../_shared/components/ResponsiveSheet";
import { roundedMenuProps } from "../../_shared/components/roundedSelect";
import { FIELD_SX, PRIMARY_BUTTON_SX } from "../../../delivery/components/sheetStyles";
import { formatUnit } from "../../../../shared/utils/unitFormat";
import type { MeasureUnit } from "../../../../shared/utils/unitFormat";
import { logger } from "../../../../shared/utils/logger";
import { parseQuantity, quantityPatternFor } from "../writeOffQuantity";
import type {
    CreateWriteOffRequest,
    WriteOffItemType,
    WriteOffPickerItem,
    WriteOffPickerTO,
    WriteOffReason,
} from "../types";

export type WriteOffDraft = Omit<CreateWriteOffRequest, "branchId">;

type WriteOffEntrySheetProps = {
    open: boolean;
    onClose: () => void;
    picker: WriteOffPickerTO;
    onSubmit: (draft: WriteOffDraft) => Promise<void>;  // rejects → sheet shows error
};

const NOTE_MAX_LENGTH = 500;

const GROUP_HEADINGS: Record<WriteOffItemType, string> = {
    MENU_ITEM: "Menu items",
    COMPONENT: "Components",
    PRODUCT: "Products",
};

function optionKey(item: WriteOffPickerItem): string {
    return `${item.itemType}-${item.itemId}`;
}

function unitAdornment(unit: MeasureUnit | null): string {
    return unit === null ? "no unit" : formatUnit(unit);
}

function quantityHelper(unit: MeasureUnit | null): string | undefined {
    if (unit === "GRAMS") return "Whole grams — 1 kg is 1000 g";
    if (unit === "ML") return "Whole millilitres — 1 L is 1000 ml";
    if (unit === null) return "This product has no unit set — it will be saved without a cost";
    return undefined;
}

// Matches anywhere in the name or category, ignoring case, so "moz" finds "Mozzarella" and "pep" finds
// every pepperoni item; the default would only match from the start of the label.
const filterItems = createFilterOptions<WriteOffPickerItem>({
    ignoreCase: true,
    matchFrom: "any",
    stringify: option => `${option.displayName} ${option.category ?? ""}`,
});

/** Sheet on a phone, centred dialog on a PC, for recording one write-off. Its body unmounts on close, so each opening starts empty. */
export function WriteOffEntrySheet({ open, onClose, picker, onSubmit }: WriteOffEntrySheetProps): React.JSX.Element {
    return (
        <ResponsiveSheet open={open} onClose={onClose} title="New spoilage entry" testId="write-off-entry-sheet">
            <WriteOffEntryForm picker={picker} onSubmit={onSubmit} />
        </ResponsiveSheet>
    );
}

function WriteOffEntryForm({ picker, onSubmit }: Pick<WriteOffEntrySheetProps, "picker" | "onSubmit">): React.JSX.Element {
    const [item, setItem] = useState<WriteOffPickerItem | null>(null);
    const [quantity, setQuantity] = useState<string>("");
    const [reason, setReason] = useState<WriteOffReason | "">("");
    const [note, setNote] = useState<string>("");
    const [submitting, setSubmitting] = useState<boolean>(false);
    const [formError, setFormError] = useState<string | null>(null);

    const parsedQuantity = parseQuantity(quantity);
    const canSubmit = item !== null && reason !== "" && parsedQuantity !== null && !submitting;

    const handleItemChange = (next: WriteOffPickerItem | null): void => {
        setItem(next);
        // The unit may differ between items, so a quantity typed for the old one means nothing.
        setQuantity("");
    };

    const handleQuantityChange = (raw: string): void => {
        if (item === null) return;
        if (raw === "" || quantityPatternFor(item.unit).test(raw)) setQuantity(raw);
    };

    const handleReasonChange = (raw: string): void => {
        setReason(picker.reasons.find(r => r.reason === raw)?.reason ?? "");
    };

    const handleSubmit = async (): Promise<void> => {
        if (item === null || reason === "" || parsedQuantity === null || submitting) return;

        setSubmitting(true);
        setFormError(null);
        const trimmedNote = note.trim();
        const draft: WriteOffDraft = {
            itemType: item.itemType,
            itemId: item.itemId,
            quantity: parsedQuantity,
            reason,
            note: trimmedNote === "" ? null : trimmedNote,
        };

        try {
            await onSubmit(draft);
        } catch (err) {
            logger.error("Failed to save write-off:", err);
            setFormError(err instanceof Error ? err.message : "Failed to save the spoilage entry");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Box>
            {formError && (
                <Alert severity="error" sx={{ mb: 2, borderRadius: 3 }} data-testid="write-off-entry-error">
                    {formError}
                </Alert>
            )}

            <Autocomplete<WriteOffPickerItem>
                options={picker.items}
                filterOptions={filterItems}
                autoHighlight
                value={item}
                onChange={(_, next) => handleItemChange(next)}
                groupBy={option => GROUP_HEADINGS[option.itemType]}
                getOptionLabel={option => option.displayName}
                // The same name can exist under two types (a "Ranch Sauce" component and product),
                // so identity is type + id, never the label.
                getOptionKey={optionKey}
                isOptionEqualToValue={(option, value) => optionKey(option) === optionKey(value)}
                renderOption={(props, option) => {
                    const { key, ...rest } = props;
                    return (
                        <Box component="li" key={key} {...rest}>
                            <Box sx={{ minWidth: 0 }}>
                                <Typography sx={{ fontSize: "0.95rem" }}>{option.displayName}</Typography>
                                {option.itemType === "MENU_ITEM" && option.category && (
                                    <Typography variant="caption" sx={{ color: "#8a807a" }}>
                                        {option.category}
                                    </Typography>
                                )}
                            </Box>
                        </Box>
                    );
                }}
                slotProps={{ popper: { sx: { zIndex: SHEET_Z_INDEX + 10 } } }}
                renderInput={params => (
                    <TextField
                        {...params}
                        label="Item"
                        placeholder="Search by name"
                        inputProps={{ ...params.inputProps, "data-testid": "write-off-item-input" }}
                    />
                )}
                sx={{ mb: 2, ...FIELD_SX }}
            />

            <TextField
                label="Quantity"
                fullWidth
                value={quantity}
                disabled={item === null}
                onChange={e => handleQuantityChange(e.target.value)}
                helperText={item === null ? undefined : quantityHelper(item.unit)}
                inputProps={{
                    inputMode: item?.unit === "GRAMS" || item?.unit === "ML" ? "numeric" : "decimal",
                    "data-testid": "write-off-quantity",
                }}
                InputProps={{
                    endAdornment: item === null
                        ? undefined
                        : <InputAdornment position="end">{unitAdornment(item.unit)}</InputAdornment>,
                }}
                sx={{ mb: 2, ...FIELD_SX }}
            />

            <TextField
                select
                label="Reason"
                fullWidth
                value={reason}
                onChange={e => handleReasonChange(e.target.value)}
                SelectProps={{ MenuProps: roundedMenuProps(SHEET_Z_INDEX + 10) }}
                sx={{ mb: 2, ...FIELD_SX }}
                data-testid="write-off-reason"
            >
                {picker.reasons.map(option => (
                    <MenuItem key={option.reason} value={option.reason}>{option.label}</MenuItem>
                ))}
            </TextField>

            <TextField
                label="Note (optional)"
                fullWidth
                multiline
                minRows={2}
                value={note}
                onChange={e => setNote(e.target.value)}
                inputProps={{ maxLength: NOTE_MAX_LENGTH, "data-testid": "write-off-note" }}
                sx={{ mb: 3, ...FIELD_SX }}
            />

            <Button
                variant="contained"
                disableElevation
                onClick={handleSubmit}
                disabled={!canSubmit}
                sx={PRIMARY_BUTTON_SX}
                data-testid="write-off-save"
            >
                {submitting ? "Saving…" : "Save spoilage entry"}
            </Button>
        </Box>
    );
}
