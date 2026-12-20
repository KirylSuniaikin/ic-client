import * as React from "react";
import { useMemo, useState } from "react";
import { Alert, Autocomplete, Box, Button, InputAdornment, MenuItem, TextField, Typography } from "@mui/material";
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
    WriteOffPersonOption,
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
    /**
     * Set for a COOK: every entry is staff food, so the Reason field is not shown and this is sent.
     * The server enforces the same rule whatever arrives.
     */
    fixedReason?: WriteOffReason | null;
};

const NOTE_MAX_LENGTH = 500;
const FOR_NAME_MAX_LENGTH = 100;

/** A picked staff member, a typed name, or null for "myself". */
type ForWhom = WriteOffPersonOption | string | null;

/**
 * Who the entry is for, as the request carries it. A typed name that is exactly one staff member's
 * name (any case) is that staff member, so typing "Ahmed" instead of picking him still books to him.
 */
export function resolveForWhom(
    forWhom: ForWhom,
    people: WriteOffPersonOption[],
): Pick<WriteOffDraft, "forStaffId" | "forName"> {
    if (forWhom === null) return { forStaffId: null, forName: null };
    if (typeof forWhom !== "string") return { forStaffId: forWhom.staffId, forName: null };
    const name = forWhom.trim();
    if (name === "") return { forStaffId: null, forName: null };
    const matches = people.filter(p => p.name.trim().toLowerCase() === name.toLowerCase());
    if (matches.length === 1) return { forStaffId: matches[0].staffId, forName: null };
    return { forStaffId: null, forName: name };
}

const GROUP_HEADINGS: Record<WriteOffItemType, string> = {
    MENU_ITEM: "Menu items",
    COMPONENT: "Components",
    PRODUCT: "Products",
};

/**
 * "Dough" exists as a prepped component and as a bought product; staff meant one thing, so the list
 * shows it once. The component wins: it is what the kitchen actually uses, and its cost already
 * includes the ingredients.
 */
function withoutDuplicateNames(items: WriteOffPickerItem[]): WriteOffPickerItem[] {
    const componentNames = new Set(
        items.filter(i => i.itemType === "COMPONENT").map(i => i.displayName.trim().toLowerCase()),
    );
    return items.filter(i => i.itemType !== "PRODUCT" || !componentNames.has(i.displayName.trim().toLowerCase()));
}

function optionKey(item: WriteOffPickerItem): string {
    return `${item.itemType}-${item.itemId}`;
}

function unitAdornment(unit: MeasureUnit | null): string {
    return unit === null ? "no unit" : formatUnit(unit);
}

function quantityHelper(unit: MeasureUnit | null): string | undefined {
    if (unit === null) return "This product has no unit set — it will be saved without a cost";
    return undefined;
}

/** Bottom sheet on a phone, centred dialog on a PC. Its body unmounts on close, so each opening starts empty. */
export function WriteOffEntrySheet({ open, onClose, picker, onSubmit, fixedReason = null }: WriteOffEntrySheetProps): React.JSX.Element {
    return (
        <ResponsiveSheet open={open} onClose={onClose} title="New spoilage entry" testId="write-off-entry-sheet">
            <WriteOffEntryForm picker={picker} onSubmit={onSubmit} fixedReason={fixedReason} />
        </ResponsiveSheet>
    );
}

function WriteOffEntryForm({ picker, onSubmit, fixedReason }: {
    picker: WriteOffPickerTO;
    onSubmit: WriteOffEntrySheetProps["onSubmit"];
    fixedReason: WriteOffReason | null;
}): React.JSX.Element {
    const items = useMemo(() => withoutDuplicateNames(picker.items), [picker.items]);
    const [item, setItem] = useState<WriteOffPickerItem | null>(null);
    const [quantity, setQuantity] = useState<string>("");
    const [reason, setReason] = useState<WriteOffReason | "">(fixedReason ?? "");
    const [note, setNote] = useState<string>("");
    // Only MANAGER and above get a people list from the server; everyone else records for themselves.
    const people = picker.people ?? null;
    const [forWhom, setForWhom] = useState<ForWhom>(null);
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
            ...(people === null ? {} : resolveForWhom(forWhom, people)),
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
                options={items}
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

            {fixedReason === null && (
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
            )}

            {people !== null && (
                <Autocomplete<WriteOffPersonOption, false, false, true>
                    freeSolo
                    options={people}
                    value={forWhom}
                    onChange={(_, next) => setForWhom(next)}
                    // Free text is kept as typed, so a name not in the list (an investor) can be saved.
                    onInputChange={(_, text, reason) => {
                        if (reason === "input") setForWhom(text === "" ? null : text);
                    }}
                    getOptionLabel={option => (typeof option === "string" ? option : option.name)}
                    getOptionKey={option => (typeof option === "string" ? option : `staff-${option.staffId}`)}
                    isOptionEqualToValue={(option, value) =>
                        typeof value !== "string" && option.staffId === value.staffId}
                    renderOption={(props, option) => {
                        const { key, ...rest } = props;
                        return (
                            <Box component="li" key={key} {...rest}>
                                <Box sx={{ minWidth: 0 }}>
                                    <Typography sx={{ fontSize: "0.95rem" }}>{option.name}</Typography>
                                    {option.branchName && (
                                        <Typography variant="caption" sx={{ color: "#8a807a" }}>
                                            {option.branchName}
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
                            label="For whom (optional)"
                            placeholder="Me"
                            helperText="Leave empty for yourself. Pick a staff member or type any name, e.g. an investor"
                            inputProps={{
                                ...params.inputProps,
                                maxLength: FOR_NAME_MAX_LENGTH,
                                "data-testid": "write-off-for-whom",
                            }}
                        />
                    )}
                    sx={{ mb: 2, ...FIELD_SX }}
                />
            )}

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
