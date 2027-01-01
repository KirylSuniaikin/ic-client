import {
    IBranch, IManagementResponse,
    InventoryRow, IUser,
    ProductTO, ReportTO
} from "../types";
import { logger } from "../../../../shared/utils/logger";
import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {mapProductToRow, normalizeReportPayload, withMissingInventoryProducts, p2, rowToPayloadNumber, toDecimal, withRecalc} from "../mappers/inventoryMapper";
import CloseIcon from "@mui/icons-material/ArrowBackIosNewRounded";
import {createReport, editReport, fetchProducts, getReport} from "../../../../shared/api/management";
import Decimal from "decimal.js-light";
import {
    Box,
    Button,
    CircularProgress,
    Dialog,
    IconButton,
    Paper,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TableSortLabel,
    Typography,
    useMediaQuery,
} from "@mui/material";
import theme from "../../../../shared/utils/theme";
import {InventoryTableRow, QuantityField} from "./InventoryTableRow";
import {TableFilterBar, TableTotal} from "../../_shared/components/TableFilterBar";
import {formatStockUnit, MEASURE_UNITS} from "../../../../shared/utils/unitFormat";

type SortColumn = "name" | "unit" | "storageQuantity" | "kitchenQuantity" | "price" | "finalPrice";
type SortDir = "asc" | "desc";
type InventorySort = { column: SortColumn; dir: SortDir };

const COLUMNS: ReadonlyArray<{ column: SortColumn; label: string }> = [
    {column: "name", label: "Name"},
    {column: "unit", label: "Unit"},
    {column: "storageQuantity", label: "Storage Qty"},
    {column: "kitchenQuantity", label: "Kitchen Qty"},
    {column: "price", label: "Price / unit"},
    {column: "finalPrice", label: "Final Price"},
];

/** Names A→Z first, numbers biggest first. */
const FIRST_DIR: Record<SortColumn, SortDir> = {
    name: "asc", unit: "asc", storageQuantity: "desc", kitchenQuantity: "desc", price: "desc", finalPrice: "desc",
};

const INVENTORY_SORTS = [
    {value: "", label: "As listed"},
    {value: "name:asc", label: "Name, A → Z"},
    {value: "unit:asc", label: "Unit, A → Z"},
    {value: "storageQuantity:desc", label: "Storage qty, high → low"},
    {value: "kitchenQuantity:desc", label: "Kitchen qty, high → low"},
    {value: "price:desc", label: "Price / unit, high → low"},
    {value: "finalPrice:desc", label: "Final price, high → low"},
];

// Option values for "no unit"; no real unit is spelled like this.
const NO_UNIT = "__none__";
const UNIT_OPTIONS = [...MEASURE_UNITS.map(u => ({value: u, label: formatStockUnit(u)})), {value: NO_UNIT, label: "No unit"}];
const COUNTED = "counted";
const NOT_COUNTED = "not-counted";
const COUNT_OPTIONS = [{value: COUNTED, label: "Counted"}, {value: NOT_COUNTED, label: "Not counted"}];

function isCounted(row: InventoryRow): boolean {
    return row.kitchenQuantity !== null || row.storageQuantity !== null;
}

function sortValue(row: InventoryRow, column: SortColumn): string | number {
    switch (column) {
        case "name": return row.name.toLowerCase();
        case "unit": return row.unit ? formatStockUnit(row.unit) : "";
        case "storageQuantity": return toDecimal(row.storageQuantity).toNumber();
        case "kitchenQuantity": return toDecimal(row.kitchenQuantity).toNumber();
        case "price": return toDecimal(row.price).toNumber();
        case "finalPrice": return toDecimal(row.finalPrice).toNumber();
    }
}

/** A header click: off → the column's first direction → the other → off. */
function nextSort(current: InventorySort | null, column: SortColumn): InventorySort | null {
    const first = FIRST_DIR[column];
    if (current === null || current.column !== column) return {column, dir: first};
    if (current.dir === first) return {column, dir: first === "asc" ? "desc" : "asc"};
    return null;
}

function parseSort(value: string): InventorySort | null {
    const [column, dir] = value.split(":");
    const known = COLUMNS.find(c => c.column === column);
    return known && (dir === "asc" || dir === "desc") ? {column: known.column, dir} : null;
}

type InventoryPopupProps = {
    open: boolean;
    mode: "new" | "edit";
    branch?: IBranch;
    reportId?: number;
    author: IUser;
    onClose: () => void;
    onSaved?: (report: IManagementResponse) => void;
};

export default function InventoryPopup({
                                           open,
                                           mode,
                                           branch,
                                           reportId,
                                           author,
                                           onClose,
                                           onSaved,
                                       }: InventoryPopupProps) {
    const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
    const [rows, setRows] = useState<InventoryRow[]>([]);
    const [dirty, setDirty] = useState<Set<number>>(new Set());
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [title, setTitle] = useState<string>("");
    const [filterText, setFilterText] = useState("");
    const [unitFilter, setUnitFilter] = useState<string | null>(null);
    const [countFilter, setCountFilter] = useState<string | null>(null);
    const [sort, setSort] = useState<InventorySort | null>(null);
    const isDataLoadedRef = useRef<boolean>(false);

    useEffect(() => {
        if (!open) {
            isDataLoadedRef.current = false;
            return;
        }
        if (isDataLoadedRef.current) return;
        if (!author?.id) return;

        let alive = true;

        if (mode === "new" && !Number.isFinite(branch.branchNo)) {
            setError("branchNo is required");
            setLoading(false);
            return;
        }
        if (mode === "edit" && !Number.isFinite(reportId)) {
            setError("reportId is required");
            setLoading(false);
            return;
        }

        (async () => {
            try {
                setLoading(true);
                setError(null);
                setDirty(new Set());
                setRows([]);

                if (mode === "new") {
                    const products = await fetchProducts();
                    const data = products.filter(p => p.isInventory).map(mapProductToRow);
                    if (alive) {
                        isDataLoadedRef.current = true;
                        // The server names the report on create ({mmm}-{yy}-{LOCALE}-{BRANCH}-{firstname}); nothing to compose here.
                        setTitle("");
                        setRows(data);
                    }
                } else {
                    // The catalog is asked for too: a product marked for inventory after the report
                    // was created has no row in it yet. A failed catalog must not hide the report.
                    const [rep, products] = await Promise.all([
                        getReport(reportId!),
                        fetchProducts().catch((e: unknown): ProductTO[] => {
                            logger.warn("Inventory report opened without the product catalog:", e);
                            return [];
                        }),
                    ]);
                    setTitle(rep.title as string);
                    if (alive) {
                        isDataLoadedRef.current = true;
                        setRows(withMissingInventoryProducts(normalizeReportPayload(rep), products));
                    }
                }
            } catch (e: any) {
                if (alive) setError(e?.message ?? "Failed to load");
            } finally {
                if (alive) setLoading(false);
            }
        })();

        return () => { alive = false; };
    }, [open, mode, reportId, author?.id, branch?.id]);

    // Stable identity: InventoryTableRow is memoized on it, so a new closure per render
    // would re-render every row on any table-level state change (e.g. typing in the filter).
    const updateQuantity = useCallback((productId: number, field: QuantityField, value: string) => {
        setRows(prev => prev.map(r => {
            if (r.productId !== productId) return r;
            const oldKitchen = r.kitchenQuantity;
            const oldStorage = r.storageQuantity;
            if (value.trim() === "") {
                // Blurring an empty cell must leave it null (placeholder state), not
                // coerce to a literal "0.000" — finalPrice is recomputed treating the
                // null field as 0, same as getFinalPrice/total already do elsewhere.
                const kitchen = field === "kitchenQuantity" ? null : oldKitchen;
                const storage = field === "storageQuantity" ? null : oldStorage;
                return {
                    ...r,
                    kitchenQuantity: kitchen,
                    storageQuantity: storage,
                    finalPrice: p2(toDecimal(kitchen).add(toDecimal(storage)).mul(r.price)),
                };
            }
            return withRecalc(
                r,
                field === "kitchenQuantity" ? value : oldKitchen?.toString?.() ?? "",
                field === "storageQuantity" ? value : oldStorage?.toString?.() ?? "",
            );
        }));
        setDirty(prev => {
            const s = new Set(prev);
            s.add(productId);
            return s;
        });
    }, []);

    const filteredRows = useMemo(() => {
        const query = filterText.trim().toLowerCase();
        const matched = rows
            .filter(r => !query || r.name.toLowerCase().includes(query))
            .filter(r => unitFilter === null || (r.unit ?? "") === (unitFilter === NO_UNIT ? "" : unitFilter))
            .filter(r => countFilter === null || isCounted(r) === (countFilter === COUNTED));
        if (sort === null) return matched;
        const sign = sort.dir === "asc" ? 1 : -1;
        return [...matched].sort((a, b) => {
            const x = sortValue(a, sort.column);
            const y = sortValue(b, sort.column);
            return x < y ? -sign : x > y ? sign : 0;
        });
    }, [rows, filterText, unitFilter, countFilter, sort]);

    const total = useMemo(
        () => rows.reduce((acc, r) => acc.add(toDecimal(r.finalPrice)), new Decimal(0)).toFixed(3),
        [rows]
    );

    const handleSave = async () => {
        if (!Number.isFinite(branch.branchNo)) throw new Error("branchNo is required");
        try {
            const inventoryProducts = rows.map(rowToPayloadNumber);
            setSaving(true);
            if (mode === "new") {
                const report: IManagementResponse = await createReport({
                    type: "INVENTORY",
                    branchNo: branch.branchNo!,
                    userId: author.id,
                    finalPrice: Number(total),
                    inventoryProducts,
                });
                onSaved(report);
            } else {
                const report: IManagementResponse = await editReport({
                    id: reportId!,
                    type: "INVENTORY",
                    title,
                    branchNo: branch.branchNo,
                    userId: author.id,
                    finalPrice: Number(total),
                    inventoryProducts,
                });
                onSaved(report);
            }
            onClose();
        } catch (e: any) {
            setError(e?.message ?? "Save failed");
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullScreen
            sx={{ display: "flex", flexDirection: "column", height: "100dvh", maxHeight: "100dvh", overflow: "hidden" }}
        >
            {/* ── Top bar: the title on one line, cut with an ellipsis; a phone shows the bare total ── */}
            <Stack direction="row" gap={isPhone ? 1 : 2} alignItems="center" sx={{ p: isPhone ? 1.5 : 2, borderBottom: 1, borderColor: "divider" }}>
                <IconButton onClick={onClose} aria-label="back">
                    <CloseIcon />
                </IconButton>
                <Typography variant="body1" noWrap title={title || undefined} sx={{ flex: 1, minWidth: 0 }}>
                    {title || "New inventory report"}
                </Typography>
                <TableTotal amount={Number(total)} hideLabel={isPhone} />
                <Button
                    variant="contained"
                    disabled={dirty.size === 0 || saving}
                    sx={{ bgcolor: "#E44B4C", "&:hover": { bgcolor: "#c93d3e" }, borderRadius: 4 }}
                    onClick={handleSave}
                >
                    {saving ? "Saving..." : "Save"}
                </Button>
            </Stack>

            {/* ── Content ── */}
            <Box sx={{ p: 2, flex: 1, minHeight: 0, overflow: "auto", overscrollBehavior: "contain" }}>
                {loading ? (
                    <Box sx={{ display: "grid", placeItems: "center", flex: 1, minHeight: 200 }}>
                        <CircularProgress />
                    </Box>
                ) : error ? (
                    <Box sx={{ p: 2, border: 1, borderColor: "error.main", color: "error.main", borderRadius: 2 }}>
                        {error}
                    </Box>
                ) : (
                    <>
                        <Box sx={{ mb: 2 }}>
                            <TableFilterBar
                                search={filterText}
                                onSearchChange={setFilterText}
                                searchPlaceholder="Search product"
                                filters={[
                                    {key: "unit", label: "Unit", value: unitFilter, options: UNIT_OPTIONS},
                                    {key: "count", label: "Status", value: countFilter, options: COUNT_OPTIONS},
                                ]}
                                onFilterChange={(key, value) => (key === "unit" ? setUnitFilter : setCountFilter)(value)}
                                shown={filteredRows.length}
                                total={rows.length}
                                sort={{
                                    value: sort ? `${sort.column}:${sort.dir}` : "",
                                    choices: sort === null || INVENTORY_SORTS.some(c => c.value === `${sort.column}:${sort.dir}`)
                                        ? INVENTORY_SORTS
                                        : [...INVENTORY_SORTS, {
                                            value: `${sort.column}:${sort.dir}`,
                                            label: `${COLUMNS.find(c => c.column === sort.column)?.label ?? sort.column}, ${sort.dir === "asc" ? "low → high" : "high → low"}`,
                                        }],
                                    onChange: value => setSort(parseSort(value)),
                                }}
                                onClear={() => { setFilterText(""); setUnitFilter(null); setCountFilter(null); }}
                            />
                        </Box>

                        {/* Table */}
                        <TableContainer
                            component={Paper}
                            elevation={0}
                            sx={{
                                borderRadius: 4,
                                overflowX: "auto",
                                WebkitOverflowScrolling: "touch",
                                border: "1px solid rgba(0,0,0,0.08)",
                            }}
                        >
                            <Table size="small" aria-label="inventory" sx={{ minWidth: 660 }}>
                                <TableHead sx={{ bgcolor: "#fafafa" }}>
                                    <TableRow>
                                        {COLUMNS.map(({column, label}) => {
                                            const active = sort !== null && sort.column === column;
                                            return (
                                                <TableCell key={column} sx={{ fontWeight: "bold", color: "text.secondary" }}
                                                           sortDirection={active ? sort.dir : false}>
                                                    <TableSortLabel
                                                        active={active}
                                                        direction={active ? sort.dir : FIRST_DIR[column]}
                                                        onClick={() => setSort(prev => nextSort(prev, column))}
                                                    >
                                                        {label}
                                                    </TableSortLabel>
                                                </TableCell>
                                            );
                                        })}
                                    </TableRow>
                                </TableHead>

                                <TableBody>
                                    {filteredRows.map((row) => (
                                        <InventoryTableRow
                                            key={row.productId}
                                            row={row}
                                            onCommitQuantity={updateQuantity}
                                        />
                                    ))}

                                    {filteredRows.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={6} align="center" sx={{ py: 3, color: "text.secondary" }}>
                                                No products match the filter
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </>
                )}
            </Box>
        </Dialog>
    );
}
