import React, {useState} from "react";
import {Box, Button, IconButton, InputAdornment, Popover, TextField} from "@mui/material";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import {describeSaveError, formatBd, parseCellInput} from "./businessFormat";
import {formatStockUnit, toStockUnitCost} from "../../../../../shared/utils/unitFormat";
import {BRAND_RED} from "../../../../../shared/utils/theme";

type Props = {
    /** The ingredient, as the row names it: what the pencil and the field are labelled with. */
    name: string;
    /** The unit the line's unit cost is in; the target is shown per kg / L / pcs of it, like the cost. */
    unit: string | null;
    /** Null: nothing to hold to a target (a batch, or no product), so a dash and no pencil. */
    productId: number | null;
    /** Per gram / ml / piece, the basis of the line's unit cost; null when the product has no target yet. */
    targetUnitCost: number | null;
    /** Saves the target per kg / L / pcs. Rejects when it is refused: the field then stays open and says why. */
    onSave: (productId: number, targetPrice: number) => Promise<void>;
};

/** The figure as it is typed: at most a fils, no trailing zeros. */
function editableText(value: number | null): string {
    return value === null ? "" : String(Number(value.toFixed(3)));
}

/**
 * An ingredient's target price on a cost line, with a pencil that opens a small field to change it.
 *
 * <p>The target is the product's, so the same figure is behind every card that uses the product; the
 * caller reloads the cards once it is saved.
 */
export default function TargetPriceCell(
    {name, unit, productId, targetUnitCost, onSave}: Props
): React.JSX.Element {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const [draft, setDraft] = useState<string>("");
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState<boolean>(false);

    if (productId === null) return <>—</>;

    const stockUnit = formatStockUnit(unit);
    const target = targetUnitCost === null ? null : toStockUnitCost(targetUnitCost, unit);

    const open = (event: React.MouseEvent<HTMLElement>): void => {
        setDraft(editableText(target));
        setError(null);
        setAnchor(event.currentTarget);
    };

    const close = (): void => {
        if (!saving) setAnchor(null);
    };

    const save = async (): Promise<void> => {
        const parsed = parseCellInput(draft, false);
        if (parsed.kind === "invalid") {
            setError(`Not saved: the target price ${parsed.reason}.`);
            return;
        }
        if (parsed.value === null) {
            setError("Not saved: enter a target price.");
            return;
        }
        // Closing with the stored figure in the field is not an edit.
        if (target !== null && parsed.value === Number(target.toFixed(3))) {
            setAnchor(null);
            return;
        }

        setSaving(true);
        try {
            await onSave(productId, parsed.value);
            setAnchor(null);
        } catch (e) {
            setError(`Not saved: ${describeSaveError(e)}`);
        } finally {
            setSaving(false);
        }
    };

    return (
        <Box component="span" sx={{display: 'inline-flex', alignItems: 'center', gap: 0.25, whiteSpace: 'nowrap'}}>
            {target === null ? "—" : `${formatBd(target)} / ${stockUnit}`}
            <IconButton
                size="small"
                aria-label={`Edit target price for ${name}`}
                onClick={open}
                sx={{color: '#8a807a', p: 0.5, '&:hover': {color: BRAND_RED}}}
            >
                <EditRoundedIcon sx={{fontSize: 16}}/>
            </IconButton>
            <Popover
                open={anchor !== null}
                anchorEl={anchor}
                onClose={close}
                anchorOrigin={{vertical: 'bottom', horizontal: 'right'}}
                transformOrigin={{vertical: 'top', horizontal: 'right'}}
                PaperProps={{sx: {borderRadius: 3, p: 1.5, mt: 0.5, boxShadow: '0 2px 12px rgba(0,0,0,0.08)', border: '1px solid #f1eae4'}}}
            >
                {/* A form, so Enter saves on submit. Saving from keydown would close the popover and hand
                    focus back to the pencil before the key press finished, and the pencil would take
                    that same Enter as a click and open the field again. */}
                <Box
                    component="form"
                    noValidate
                    onSubmit={(e: React.FormEvent) => {
                        e.preventDefault();
                        // The page's own forms must not hear a submit from this portalled one.
                        e.stopPropagation();
                        void save();
                    }}
                    sx={{display: 'flex', alignItems: 'flex-start', gap: 1}}
                >
                    <TextField
                        size="small"
                        autoFocus
                        value={draft}
                        disabled={saving}
                        error={error !== null}
                        helperText={error}
                        onChange={e => {
                            setDraft(e.target.value);
                            setError(null);
                        }}
                        sx={{width: 170}}
                        InputProps={{
                            endAdornment: <InputAdornment position="end">/ {stockUnit}</InputAdornment>,
                        }}
                        inputProps={{'aria-label': `Target price for ${name}`, inputMode: 'decimal'}}
                    />
                    <Button
                        variant="contained"
                        disableElevation
                        type="submit"
                        disabled={saving}
                        sx={{textTransform: 'none', borderRadius: 999, fontWeight: 700, minHeight: 40}}
                    >
                        Save
                    </Button>
                </Box>
            </Popover>
        </Box>
    );
}
