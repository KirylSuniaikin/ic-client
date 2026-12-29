import React from "react";
import {
    Autocomplete,
    Box,
    Chip,
    createFilterOptions,
    IconButton,
    Stack,
    TableCell,
    TableRow,
    TextField,
    Tooltip,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import { PurchaseLineRow } from "../types";
import { ProductTO } from "../../inventory/types";
import { toDecimal } from "../mappers/purchaseMapper";
import { fmt3 } from "../../../../shared/utils/decimalUtils";
import { DecimalCellInput } from "../../../../shared/components/DecimalCellInput";
import { cleanProductName, normalizeProductName } from "../../_shared/utils/productName";
import {
    binSx,
    ComputedNumber,
    EditableNumber,
    editableFieldSx,
    fieldInputSx,
    numericInputSx,
    pillSx,
    SEARCH_HIT_BG,
    SEARCH_HIT_INK,
    WARN_ROW_BG,
    warnPillSx,
} from "./cellChrome";
import { lineWarning, packNote, unitPriceOf } from "../lineChecks";

export type NumericField = "quantity" | "finalPrice";

/** The dropdown's trailing "Add “<typed>”" entry, offered when the typed name matches no product. */
type AddProductOption = { kind: "add-product"; name: string };
type ProductOption = ProductTO | AddProductOption;

function isAddProductOption(option: ProductOption): option is AddProductOption {
    return "kind" in option && option.kind === "add-product";
}

// trim: a stray space typed around a name should still find the product.
const filterProducts = createFilterOptions<ProductOption>({ trim: true });

type PurchaseTableRowProps = {
    row: PurchaseLineRow;
    /**
     * Owning invoice, stamped onto the <tr> as data-invoice. The invoice's own identity now lives
     * in the strip row rather than this row's <tr>, so this is what lets a caller (or a test)
     * scope to one invoice's lines.
     */
    invoiceId: string;
    products: ProductTO[];
    /** The row's selected product, resolved by the table (stable identity from its product map). */
    product: ProductTO | null;
    /** Fields flagged by `validateInvoices`; undefined when the row is valid. */
    invalidFields?: Set<string>;
    /** "Add product" sits beside the bin on the last line of each invoice. */
    showAddLine?: boolean;
    /** The line matches the product search: shown blue, with a bar on its left edge. */
    searchHit?: boolean;
    onAddLine?: () => void;
    onUpdateRow: (id: string, patch: Partial<PurchaseLineRow>) => void;
    onCommitNumeric: (id: string, field: NumericField, raw: string) => void;
    onApplyProduct: (id: string, val: ProductTO | null) => void;
    /**
     * Asks for a new product named as typed, for this line. When absent (a role that may not
     * create products) the dropdown offers no "Add" entry.
     */
    onRequestCreateProduct?: (id: string, name: string) => void;
    onDelete: (id: string) => void;
};

const BRAND = "#E44B4C";

function isOverTarget(row: PurchaseLineRow, product: ProductTO | null): boolean {
    const unit = unitPriceOf(row);
    const target = toDecimal(product?.targetPrice ?? NaN);
    // A product with no target has nothing to be over; its price is checked against the last one paid.
    return target.greaterThan(0) && unit.greaterThan(target);
}

/**
 * One product line. Memoized on its own props; the callbacks it receives are pre-bound to this
 * line's invoice by PurchaseInvoiceGroup, so the (id, …) signature stays flat.
 */
function PurchaseTableRowInner({
                                   row,
                                   invoiceId,
                                   products,
                                   product,
                                   invalidFields,
                                   showAddLine,
                                   searchHit,
                                   onAddLine,
                                   onUpdateRow,
                                   onCommitNumeric,
                                   onApplyProduct,
                                   onRequestCreateProduct,
                                   onDelete,
                               }: PurchaseTableRowProps) {
    const overTarget = isOverTarget(row, product);
    const rowInvalid = invalidFields != null;
    const selectedProduct = product;
    // A line the AI read but could not match to a product: it stays amber until the user resolves it.
    const unresolvedAi = row.productId == null && !!row.extractedName;
    const warning = lineWarning(row, product);
    const pack = packNote(row);
    // Blue wins over yellow: the search is what the user is looking at right now, and the pills
    // still say why the line needs checking.
    const tint = searchHit ? SEARCH_HIT_BG : warning ? WARN_ROW_BG : null;

    // Invalid-cell highlight (validateInvoices result) as plain sx, merged onto the TableCell.
    const cellErrSx = (field: string) =>
        invalidFields?.has(field)
            ? {
                backgroundColor: "rgba(244,67,54,0.20)",
                color: "error.main",
                fontWeight: 700,
            }
            : {};

    return (
        <TableRow
            data-invoice={invoiceId}
            data-warning={warning ? "true" : undefined}
            data-search-hit={searchHit ? "true" : undefined}
            sx={{
                "&:hover > td": { backgroundColor: tint ?? "rgba(0,0,0,0.02)" },
                ...(tint ? { "& > td": { backgroundColor: tint } } : {}),
                ...(searchHit ? { "& > td:first-of-type": { boxShadow: `inset 4px 0 0 ${SEARCH_HIT_INK}` } } : {}),
                ...(rowInvalid
                    ? { "& td": (t: any) => ({ backgroundColor: `${t.palette.error.light}1a` }) }
                    : {}),
            }}
        >
            {/* Product */}
            <TableCell sx={{ minWidth: 180, ...cellErrSx("productId"), ...(unresolvedAi && !invalidFields?.has("productId") ? { backgroundColor: "rgba(237,108,2,0.12)" } : {}) }}>
                {unresolvedAi && (
                    <Box data-testid="ai-no-match" sx={{ fontSize: 12, fontWeight: 700, color: "#b25e00", mb: 0.25 }}>
                        “{row.extractedName}” — No match — pick a product or create one
                    </Box>
                )}
                {row.printedName && row.productId != null && (
                    <Stack direction="row" alignItems="center" flexWrap="wrap" gap={0.5} sx={{ mb: 0.25 }} data-testid="receipt-caption">
                        <Box component="span" sx={{ fontSize: 12, color: "text.secondary" }}>Receipt: {row.printedName}</Box>
                        {row.matchSource && row.productId === row.proposedProductId && (
                            <Chip
                                size="small"
                                variant="outlined"
                                data-testid="match-chip"
                                color={row.matchSource === "alias" ? "default" : "info"}
                                label={row.matchSource === "alias" ? "Remembered" : "AI matched, check"}
                                sx={{ height: 20, fontSize: 11 }}
                            />
                        )}
                        {pack && (
                            <Chip
                                size="small"
                                variant="outlined"
                                data-testid="pack-pill"
                                label={pack.label}
                                sx={pack.missing ? warnPillSx : pillSx}
                            />
                        )}
                    </Stack>
                )}
                <Stack direction="row" alignItems="center" flexWrap="wrap" gap={0.75}>
                <Box sx={{ ...editableFieldSx, flex: "1 1 150px", minWidth: 0 }}>
                    <Autocomplete<ProductOption, false, false, false>
                        openOnFocus
                        options={products}
                        value={selectedProduct}
                        autoHighlight
                        getOptionLabel={(o) => o.name}
                        isOptionEqualToValue={(o, v) =>
                            !isAddProductOption(o) && !isAddProductOption(v) && o.id === v.id}
                        filterOptions={(options, state) => {
                            const filtered = filterProducts(options, state);
                            if (!onRequestCreateProduct) return filtered;
                            // Offered only when nothing matches EXACTLY (by the server's duplicate
                            // rule), not merely when the fuzzy filter comes up empty: typing
                            // "tomato" must not offer to create "Tomato" beside the existing one.
                            const typedKey = normalizeProductName(state.inputValue);
                            if (typedKey === "") return filtered;
                            const exists = options.some(o =>
                                !isAddProductOption(o) && normalizeProductName(o.name) === typedKey);
                            return exists
                                ? filtered
                                : [...filtered, { kind: "add-product", name: cleanProductName(state.inputValue) }];
                        }}
                        renderOption={(props, option) => {
                            const { key, ...optionProps } = props;
                            return isAddProductOption(option) ? (
                                <li key={key} {...optionProps}>
                                    <Box
                                        component="span"
                                        sx={{ display: "flex", alignItems: "center", gap: 0.75, color: BRAND, fontWeight: 700 }}
                                    >
                                        <AddRoundedIcon fontSize="small" />
                                        Add “{option.name}”
                                    </Box>
                                </li>
                            ) : (
                                <li key={key} {...optionProps}>{option.name}</li>
                            );
                        }}
                        onChange={(_, val) => {
                            // The "Add" entry is a request, not a value: the line keeps its current
                            // product until the new one exists and the table applies it.
                            if (val === null) {
                                onApplyProduct(row.id, null);
                            } else if (isAddProductOption(val)) {
                                // The sheet's focus trap restores focus to whatever held it when it
                                // opened; with openOnFocus, handing it back to this input would pop
                                // the dropdown open again over the table as the sheet closes.
                                if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
                                onRequestCreateProduct?.(row.id, val.name);
                            } else {
                                onApplyProduct(row.id, val);
                            }
                        }}
                        renderInput={(p) => (
                            <TextField
                                {...p}
                                size="small"
                                variant="standard"
                                placeholder={product?.name ?? "Select Product"}
                                sx={fieldInputSx}
                            />
                        )}
                        fullWidth
                    />
                </Box>
                {warning?.deviation && (
                    <Tooltip
                        arrow
                        enterTouchDelay={0}
                        leaveTouchDelay={6000}
                        title={`Unit price ${fmt3(unitPriceOf(row))}, ${warning.deviation.basis === "target" ? "target" : "last price"} ${fmt3(warning.deviation.reference)}`}
                    >
                        <Chip
                            size="small"
                            variant="outlined"
                            data-testid="price-pill"
                            label={
                                <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                                    {warning.deviation.label}
                                    <InfoOutlinedIcon sx={{ fontSize: 14 }} />
                                </Box>
                            }
                            sx={{ ...warnPillSx, flex: "none" }}
                        />
                    </Tooltip>
                )}
                </Stack>
            </TableCell>

            {/* Amount (quantity) */}
            <TableCell align="right" sx={{ minWidth: 110, ...cellErrSx("quantity") }}>
                <EditableNumber>
                    <DecimalCellInput
                        value={fmt3(row.quantity)}
                        onCommit={(raw) => onCommitNumeric(row.id, "quantity", raw)}
                        width={72}
                        sx={numericInputSx}
                    />
                </EditableNumber>
            </TableCell>

            {/* Total Price (finalPrice) */}
            <TableCell align="right" sx={{ minWidth: 120, ...cellErrSx("finalPrice") }}>
                <EditableNumber>
                    <DecimalCellInput
                        value={fmt3(row.finalPrice)}
                        onCommit={(raw) => onCommitNumeric(row.id, "finalPrice", raw)}
                        width={82}
                        sx={numericInputSx}
                    />
                </EditableNumber>
            </TableCell>

            {/* Unit Price (price) — total ÷ amount, read-only. The only cell that turns red. */}
            <TableCell align="right" sx={{ minWidth: 120, ...cellErrSx("price") }} data-testid="unit-price-cell">
                <ComputedNumber tone={overTarget ? "error" : "neutral"}>{fmt3(row.price) || "—"}</ComputedNumber>
            </TableCell>

            {/* Target Price — the price we aim to buy at, straight from the product. Read-only. */}
            <TableCell align="right" sx={{ minWidth: 120 }} data-testid="target-price-cell">
                <ComputedNumber>{fmt3(product?.targetPrice ?? null) || "—"}</ComputedNumber>
            </TableCell>

            {/* Line actions. Add-product sits right next to the bin, on the invoice's last line.
                The bin is muted and the + carries the brand colour, so the destructive one is not
                the eye-catching one. */}
            <TableCell sx={{ width: 84, whiteSpace: "nowrap" }}>
                <Stack direction="row" gap={0.25}>
                    <Tooltip title="Delete this product line">
                        <IconButton
                            size="small"
                            aria-label="delete line"
                            onClick={() => onDelete(row.id)}
                            sx={binSx}
                        >
                            <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                    </Tooltip>
                    {showAddLine && onAddLine && (
                        <Tooltip title="Add product to this invoice">
                            <IconButton
                                size="small"
                                aria-label="add product"
                                data-testid={`add-line-${invoiceId}`}
                                onClick={onAddLine}
                                sx={{ color: BRAND }}
                            >
                                <AddIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    )}
                </Stack>
            </TableCell>
        </TableRow>
    );
}

export const PurchaseTableRow = React.memo(PurchaseTableRowInner);
