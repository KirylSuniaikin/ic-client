import { logger } from "../../../../shared/utils/logger";
import { IBranch, IUser, ProductTO } from "../../inventory/types";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    BasePurchaseResponse,
    CreatePurchasePayload,
    EditPurchasePayload,
    PurchaseInvoiceRow,
    PurchaseLineRow,
    PurchaseSort,
    PurchaseSortKey,
    PurchaseTO,
    DuplicateInvoiceTO,
    PrefilledPurchase,
    SortDir,
    VendorTO,
} from "../types";
import {
    Alert,
    Box,
    Button,
    ButtonGroup,
    IconButton,
    Dialog,
    Paper,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableRow,
    Typography,
    useMediaQuery,
} from "@mui/material";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import UnfoldLessIcon from "@mui/icons-material/UnfoldLess";
import UnfoldMoreIcon from "@mui/icons-material/UnfoldMore";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { AddButton, AddFab, ADD_FAB_CLEARANCE } from "../../_shared/components/AddFab";
import { TableFilterBar, TableTotal } from "../../_shared/components/TableFilterBar";
import theme from "../../../../shared/utils/theme";
import dayjs from "dayjs";
import {
    createPurchaseReport,
    deletePurchaseInvoiceImage,
    editPurchaseReport,
    fetchProducts,
    fetchPurchaseInvoiceDuplicates,
    fetchVendors,
    getPurchaseReport,
    getUser,
    saveLineAliases,
    uploadPurchaseInvoiceImage,
} from "../../../../shared/api/management";
import type { SavePurchaseResponse } from "../types";
import {
    DEFAULT_SORT_DIR,
    INITIAL_SORT,
    sortPurchaseInvoices,
    toDecimal,
    toPayloadInvoice,
    validateInvoices,
} from "../mappers/purchaseMapper";
import { normalizeDecimal } from "../../../../shared/utils/decimalUtils";
import { NumericField } from "./PurchaseTableRow";
import { PurchaseInvoiceGroup } from "./PurchaseInvoiceGroup";
import { PRODUCT_COLUMN_COUNT } from "./cellChrome";
import { TABLE_CONTAINER_SX } from "../../_shared/components/tableChrome";
import Decimal from "decimal.js-light";
import { InfiniteScrollSentinel } from "../../../../shared/components/InfiniteScrollSentinel";
import { useIncrementalList } from "../../../../shared/hooks/useIncrementalList";
import { useAuth } from "../../../auth/context/AuthProvider";
import { isManagerRole } from "../../../auth/types";
import CreateProductSheet from "../../_shared/components/CreateProductSheet";
import CreateVendorSheet from "../../_shared/components/CreateVendorSheet";
import { buildPrefilledInvoices } from "../receiptAi/prefill";
import { DuplicateInvoiceDialog } from "./DuplicateInvoiceDialog";
import { ConfirmLinesSheet } from "./ConfirmLinesSheet";
import { describeLineToConfirm, lineSignature, lineWarning, LineToConfirm, packToRemember } from "../lineChecks";
import { ReceiptCaptureFlow } from "./ReceiptCaptureFlow";
import { useReceiptCapture } from "../receiptAi/useReceiptCapture";

/** The line whose product dropdown asked for a new product, and the name typed there. */
type CreateProductTarget = { invoiceId: string; lineId: string; name: string };

/** The invoice whose vendor dropdown asked for a new vendor, and the name typed there. */
type CreateVendorTarget = { invoiceId: string; name: string };

type Props = {
    open: boolean;
    mode: "new" | "edit";
    purchaseId?: number;
    userId: number;
    branch: IBranch;
    onClose: () => void;
    onSaved?: (report: BasePurchaseResponse) => void;
    /**
     * Review mode for a receipt photo: the extracted invoices fill the editor (new mode only). With
     * no invoices it only pins the photo to the first, empty invoice (manual entry after a failure).
     */
    prefill?: PrefilledPurchase;
    /** "Open existing" in the duplicate warning: open that saved report instead. */
    onOpenExisting?: (reportId: number) => void;
}

const BRAND = "#E44B4C";

// House button language — brand outline, pill corners, no shouty uppercase — rather than MUI's
// default blue outlined pair.
const toolbarGroupSx = {
    bgcolor: "background.paper",
    "& .MuiButton-root": {
        textTransform: "none",
        fontWeight: 700,
        px: 2,
        color: BRAND,
        borderColor: `${BRAND}55`,
        "&:hover": { borderColor: BRAND, bgcolor: `${BRAND}14` },
    },
    // Round the end buttons themselves. Rounding the group and clipping it with overflow:hidden
    // cut the children's borders along the corner arcs, and since the group has no border of its
    // own that left the four corners with no outline at all.
    "& .MuiButton-root:first-of-type": { borderTopLeftRadius: 16, borderBottomLeftRadius: 16 },
    "& .MuiButton-root:last-of-type": { borderTopRightRadius: 16, borderBottomRightRadius: 16 },
    // The seam between the two: MUI hides one side so adjacent outlines don't double up, but its
    // default leaves a grey remnant against a brand-coloured border.
    "& .MuiButtonGroup-grouped:not(:last-of-type)": { borderRightColor: `${BRAND}33` },
} as const;

/** The phone's Sort by choices: every order the Date and Unpaid buttons can put the invoices in. */
const PURCHASE_SORTS: ReadonlyArray<{ value: string; label: string; sort: PurchaseSort }> = [
    { value: "invoiceDate:desc", label: "Newest first", sort: { key: "invoiceDate", dir: "desc" } },
    { value: "invoiceDate:asc", label: "Oldest first", sort: { key: "invoiceDate", dir: "asc" } },
    { value: "unpaid:asc", label: "Unpaid first", sort: { key: "unpaid", dir: "asc" } },
    { value: "unpaid:desc", label: "Paid first", sort: { key: "unpaid", dir: "desc" } },
];

/**
 * How an invoice answers the search and the picked vendors: not at all (null), as a whole (the
 * vendor matched, or nothing is searched), or through the lines whose product matched.
 */
function matchInvoice(
    invoice: PurchaseInvoiceRow,
    query: string,
    vendorFilter: ReadonlyArray<string>,
    productById: Map<number, ProductTO>,
): "whole" | Set<string> | null {
    if (vendorFilter.length > 0 && !vendorFilter.includes(invoice.vendorName ?? "")) return null;
    const q = query.trim().toLowerCase();
    if (q === "") return "whole";
    if ((invoice.vendorName ?? "").toLowerCase().includes(q)) return "whole";
    const hits = new Set(invoice.lines
        .filter(l => {
            const name = l.productId == null ? "" : productById.get(l.productId)?.name ?? "";
            return name.toLowerCase().includes(q);
        })
        .map(l => l.id));
    return hits.size > 0 ? hits : null;
}

/**
 * Sorting now lives in a toolbar `ButtonGroup` rather than on a column header, since Date/Vendor
 * are no longer real columns (each invoice carries its own inline header instead). `sort` is null
 * until the first tap, so an untouched button shows the direction it *would* apply, greyed,
 * exactly like the column header it replaced.
 */
function SortButton({
                        label,
                        sortKey,
                        sort,
                        onSort,
                    }: {
    label: string;
    sortKey: PurchaseSortKey;
    sort: PurchaseSort | null;
    onSort: (key: PurchaseSortKey) => void;
}) {
    const active = sort?.key === sortKey;
    const dir = active ? sort.dir : DEFAULT_SORT_DIR[sortKey];
    const Icon = dir === "asc" ? ArrowUpwardIcon : ArrowDownwardIcon;
    return (
        <Button
            data-testid={`sort-${sortKey}`}
            onClick={() => onSort(sortKey)}
            startIcon={<Icon fontSize="small" sx={{ color: active ? BRAND : "text.disabled" }} />}
        >
            {label}
        </Button>
    );
}

export function PurchaseTablePopup({open, mode, purchaseId, branch, onClose, onSaved, userId, prefill, onOpenExisting}: Props) {
    // Creating a product is MANAGER / SUPER_MANAGER / OWNER only, like POST /api/products. getUser()
    // below returns no role, so the caller's own comes from the token.
    const { role } = useAuth();
    const canCreateProducts = isManagerRole(role ?? null);
    // Same roles for POST /api/vendors.
    const canCreateVendors = isManagerRole(role ?? null);

    // Every product is kept, not only the purchasable ones, so the create form can recognise a
    // name that exists but was left out of the dropdown for not being purchasable.
    const [allProducts, setAllProducts] = useState<ProductTO[]>([]);
    const products = useMemo(() => allProducts.filter(p => p.isPurchasable === true), [allProducts]);
    const [vendors, setVendors] = useState<VendorTO[]>([]);
    const [createProductTarget, setCreateProductTarget] = useState<CreateProductTarget | null>(null);
    const [createVendorTarget, setCreateVendorTarget] = useState<CreateVendorTarget | null>(null);
    const productById = useMemo(() => new Map(products.map(p => [p.id, p] as const)), [products]);
    const isDataLoadedRef = useRef<boolean>(false);
    const vendorByName = useMemo(() => new Map(vendors.map(v => [String(v.vendorName).toLowerCase(), v] as const)), [vendors]);

    const [title, setTitle] = useState<string>("");
    const [reportDate, setReportDate] = useState<string>(dayjs().format("YYYY-MM-DD"));
    const [invoices, setInvoices] = useState<PurchaseInvoiceRow[]>([]);
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [admin, setAdmin] = useState<IUser>(null);
    const [invalid, setInvalid] = useState<Map<string, Set<string>>>(new Map());
    // Not null: the table opens already sorted newest-first, so the Date button reads as active
    // from the start because it genuinely is the order on screen.
    const [sort, setSort] = useState<PurchaseSort | null>(INITIAL_SORT);
    // Ids of COLLAPSED invoices. A month is ~40 invoices / ~200 lines, so an existing report
    // opens fully collapsed and is scanned as ~40 rows; a freshly added invoice starts expanded
    // because it has to be filled in.
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
    // Review of AI-read invoices: what blocked the save, and the saved invoices that look the same.
    const [hint, setHint] = useState<string | null>(null);
    const [duplicates, setDuplicates] = useState<DuplicateInvoiceTO[] | null>(null);
    // True once any invoice came from a receipt photo, whether prefilled on open or added from inside.
    const aiFilled = invoices.some(inv => inv.ai);
    // The reviewer can close the banner once they have checked the lines; the per-line marks stay.
    const [bannerDismissed, setBannerDismissed] = useState(false);
    const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
    // The filter bar: a product/vendor search and the Vendor pill. They only narrow what is shown;
    // save still sends every invoice.
    const [search, setSearch] = useState<string>("");
    const [vendorFilter, setVendorFilter] = useState<string[]>([]);
    // Ids of the invoices the filter hides, worked out when the filter changes and not on every
    // edit, so an invoice being typed into (or a new one, with no vendor yet) never vanishes
    // mid-edit. Null while nothing is filtered.
    const [hiddenIds, setHiddenIds] = useState<Set<string> | null>(null);
    // Per invoice, the lines a product search found. Worked out with hiddenIds for the same
    // reason, and each set keeps its identity until the search changes, so the group memo holds.
    const [searchHits, setSearchHits] = useState<Map<string, Set<string>>>(new Map());
    // The yellow lines waiting for "Numbers are correct", or null while nothing is asked.
    const [linesToConfirm, setLinesToConfirm] = useState<LineToConfirm[] | null>(null);
    // What each stored line looked like when the report opened. A yellow line somebody already
    // confirmed and saved is not asked about again on every later save of the month's report.
    const savedSignaturesRef = useRef<Map<string, string>>(new Map());
    const invoicesRef = useRef<PurchaseInvoiceRow[]>([]);
    invoicesRef.current = invoices;

    useEffect(() => {
        if (!open) {
            isDataLoadedRef.current = false;
            return;
        }

        if (isDataLoadedRef.current) return;
        let alive = true;
        (async () => {
            try {
                setLoading(true); setError(null);
                const [ps, vs, adminResponse] = await Promise.all([fetchProducts(), fetchVendors(), getUser(userId)]);
                if (!alive) return;
                setAllProducts(ps);
                setVendors(vs);
                setAdmin(adminResponse)

                if (mode === "new") {
                    // The server names the report on create ({mmm}-{yy}-{LOCALE}-{BRANCH}-{firstname}); nothing to compose here.
                    setTitle("");
                    setReportDate(dayjs().format("YYYY-MM-DD"));
                    savedSignaturesRef.current = new Map();
                    if (prefill && prefill.invoices.length > 0) {
                        setInvoices(buildPrefilledInvoices(prefill.invoices, prefill.photo, ps.filter(p => p.isPurchasable === true), vs));
                        setDirty(true);
                    } else {
                        // Manual entry after a failed read: the photo is still pinned, so it is not lost.
                        const first = mkEmptyInvoice();
                        setInvoices([prefill ? { ...first, pendingImage: prefill.photo } : first]);
                        setDirty(!!prefill);
                    }
                    isDataLoadedRef.current = true
                } else {
                    if (!purchaseId) throw new Error("purchaseId is required for edit");
                    const rep: PurchaseTO = await getPurchaseReport({id: purchaseId});
                    if (!alive) return;
                    setTitle(rep.title);
                    setReportDate(rep.purchaseDate);
                    const loaded: PurchaseInvoiceRow[] = rep.invoices.map((inv, i) => ({
                        // A null id is the backend's synthetic "unassigned" invoice, holding lines
                        // the one-shot backfill has not linked yet. It saves as a new invoice.
                        id: `inv-${i}`,
                        serverId: inv.id,
                        invoiceDate: inv.invoiceDate ?? "",
                        vendorName: inv.vendorName,
                        paid: inv.paid,
                        hasImage: inv.hasImage,
                        pendingImage: null,
                        removeImage: false,
                        lines: inv.products.map((x, j) => ({
                            id: `inv-${i}-line-${j}`,
                            productId: x.product.id,
                            price: Number(x.price),
                            quantity: Number(x.quantity),
                            finalPrice: Number(x.finalPrice),
                            finalPriceBeforeVat: x.finalPriceBeforeVat ?? null,
                        })),
                    }));
                    savedSignaturesRef.current = new Map(
                        loaded.flatMap(inv => inv.lines).map(l => [l.id, lineSignature(l)] as const));
                    // Newest invoice first. The backend returns them in insertion order, which for a
                    // month of entry is roughly "whatever order they were typed in" — the most
                    // recent one is what anyone opening the report is looking for.
                    setInvoices(sortPurchaseInvoices(loaded, INITIAL_SORT.key, INITIAL_SORT.dir));
                    // ~40 invoices a month: opening collapsed makes the whole report scannable,
                    // and the unpaid ones stand out immediately.
                    setCollapsed(new Set(loaded.map(inv => inv.id)));
                    setDirty(false);
                    isDataLoadedRef.current = true
                }
            } catch (e: any) {
                if (alive) setError(e?.message ?? "Failed to load");
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => { alive = false; };
    }, [open, mode, purchaseId, userId]);

    const isDecFinite = useCallback((d: Decimal) => Number.isFinite(d.toNumber()), []);

    // Every table-level callback uses the functional setState form and holds NO dependency on
    // `invoices`. If any of them closed over it, its identity would change on every committed
    // keystroke and every memo below would break at once.
    const updateInvoice = useCallback((invoiceId: string, patch: Partial<PurchaseInvoiceRow>) => {
        setInvoices(prev => prev.map(inv => inv.id === invoiceId ? { ...inv, ...patch } : inv));
        setDirty(true);
    }, []);

    const deleteInvoice = useCallback((invoiceId: string) => {
        setInvoices(prev => prev.filter(inv => inv.id !== invoiceId));
        setDirty(true);
    }, []);

    const addInvoice = useCallback(() => {
        setInvoices(prev => [mkEmptyInvoice(), ...prev]);
        setDirty(true);
    }, []);

    // Photo flow from inside the report: results are added in front of the rows already there
    // (like a manual Add) and nothing existing is touched, so unsaved edits survive.
    const capture = useReceiptCapture({
        onPrefill: (p) => {
            const rows = buildPrefilledInvoices(p.invoices, p.photo, products, vendors);
            setInvoices(prev => [...rows, ...prev]);
            setDirty(true);
        },
        onManual: (photo) => {
            setInvoices(prev => [{ ...mkEmptyInvoice(), pendingImage: photo }, ...prev]);
            setDirty(true);
        },
    });

    const toggleCollapse = useCallback((invoiceId: string) => {
        setCollapsed(prev => {
            const next = new Set(prev);
            if (next.has(invoiceId)) next.delete(invoiceId); else next.add(invoiceId);
            return next;
        });
    }, []);

    const collapseAll = useCallback(() => {
        setInvoices(prev => {
            setCollapsed(new Set(prev.map(inv => inv.id)));
            return prev;
        });
    }, []);

    const expandAll = useCallback(() => setCollapsed(new Set()), []);
    // The phone's one toggle: opens everything while every invoice is shut, otherwise shuts them all.
    const allCollapsed = invoices.length > 0 && invoices.every(inv => collapsed.has(inv.id));

    // Collapsed, a report is ~40 strip rows and needs no help. Expand All turns that into ~280
    // rows of selects and numeric inputs, which is the cliff. Windowing the INVOICE list bounds
    // both cases; `invoices` itself stays whole, so save still sends every invoice and the unpaid
    // banner still sums all of them.
    //
    // Keyed on the sort as well as the report: changing the order is a new order, and leaving the
    // window 200 rows deep into the old one would show an arbitrary slice of the new.
    useEffect(() => {
        if (search.trim() === "" && vendorFilter.length === 0) {
            setHiddenIds(null);
            setSearchHits(new Map());
            return;
        }
        const hidden = new Set<string>();
        const hits = new Map<string, Set<string>>();
        for (const inv of invoicesRef.current) {
            const match = matchInvoice(inv, search, vendorFilter, productById);
            if (match === null) hidden.add(inv.id);
            else if (match !== "whole") hits.set(inv.id, match);
        }
        setHiddenIds(hidden);
        setSearchHits(hits);
        // A found line inside a collapsed invoice would stay out of sight, so those open.
        if (hits.size > 0) {
            setCollapsed(prev => {
                const next = new Set(prev);
                hits.forEach((_, invoiceId) => next.delete(invoiceId));
                return next.size === prev.size ? prev : next;
            });
        }
    }, [search, vendorFilter, productById]);

    const shownInvoices = useMemo(
        () => hiddenIds === null ? invoices : invoices.filter(inv => !hiddenIds.has(inv.id)),
        [invoices, hiddenIds],
    );
    // The vendors the report's invoices are from: what the Vendor pill can narrow to.
    const vendorOptions = useMemo(
        () => Array.from(new Set(invoices.map(inv => inv.vendorName ?? "").filter(name => name !== "")))
            .sort((a, b) => a.localeCompare(b))
            .map(name => ({ value: name, label: name })),
        [invoices],
    );

    const {
        visible: visibleInvoices,
        hasMore: hasMoreInvoices,
        sentinelRef,
    } = useIncrementalList(shownInvoices, {
        pageSize: 20,
        resetKey: `${purchaseId ?? "new"}-${sort ? `${sort.key}-${sort.dir}` : "none"}-${search}-${vendorFilter.join("|")}`,
    });

    const addLine = useCallback((invoiceId: string) => {
        setInvoices(prev => prev.map(inv => inv.id === invoiceId
            ? { ...inv, lines: [...inv.lines, mkEmptyLine()] }
            : inv));
        setDirty(true);
    }, []);

    // Recomputes the unit price (price = finalPrice / quantity) on edits. A genuinely-empty
    // quantity or finalPrice must not derive a bogus 0.000 — leave price untouched in that case.
    const updateLine = useCallback((invoiceId: string, lineId: string, patch: Partial<PurchaseLineRow>) => {
        setInvoices(prev => prev.map(inv => {
            if (inv.id !== invoiceId) return inv;
            return {
                ...inv,
                lines: inv.lines.map(l => {
                    if (l.id !== lineId) return l;
                    const next = { ...l, ...patch };
                    // The stored amount before VAT belongs to the total the invoice printed.
                    if ("finalPrice" in patch && patch.finalPrice !== l.finalPrice) next.finalPriceBeforeVat = null;
                    if (next.quantity != null && next.finalPrice != null) {
                        const q = toDecimal(next.quantity);
                        const tot = toDecimal(next.finalPrice);
                        if (isDecFinite(q) && !q.isZero() && isDecFinite(tot)) {
                            next.price = Number(tot.div(q).toFixed(3));
                        }
                    }
                    return next;
                }),
            };
        }));
        setDirty(true);
    }, [isDecFinite]);

    // Raw keystrokes are held inside DecimalCellInput; the table only sees the value on blur.
    const commitNumericCell = useCallback((invoiceId: string, lineId: string, field: NumericField, raw: string) => {
        const norm = normalizeDecimal(raw);
        updateLine(invoiceId, lineId, { [field]: norm === "" ? null : Number(norm) });
    }, [updateLine]);

    const deleteLine = useCallback((invoiceId: string, lineId: string) => {
        setInvoices(prev => prev.map(inv => inv.id === invoiceId
            ? { ...inv, lines: inv.lines.filter(l => l.id !== lineId) }
            : inv));
        setDirty(true);
    }, []);

    // Picking a product fills the INVOICE's vendor from the product's top vendor — but only while
    // that vendor is still empty, so an explicit choice is never overwritten.
    const applyProduct = useCallback((invoiceId: string, lineId: string, val: ProductTO | null) => {
        const productId = val?.id ?? null;
        const top = String(val?.topVendor ?? "").trim().toLowerCase();

        setInvoices(prev => prev.map(inv => {
            if (inv.id !== invoiceId) return inv;
            const next: PurchaseInvoiceRow = {
                ...inv,
                lines: inv.lines.map(l => l.id === lineId ? { ...l, productId } : l),
            };
            if (val && top && String(inv.vendorName ?? "") === "") {
                const v = vendorByName.get(top);
                if (v) next.vendorName = v.vendorName;
            }
            return next;
        }));
        setDirty(true);
    }, [vendorByName]);

    // Passed down to every line, so it follows the same rule as the callbacks above: no dependency
    // on `invoices`, or its identity would change on every keystroke and break every row memo.
    const requestCreateProduct = useCallback((invoiceId: string, lineId: string, name: string) => {
        setCreateProductTarget({ invoiceId, lineId, name });
    }, []);

    // The new product joins the list and goes straight onto the line that asked for it, through
    // applyProduct so an empty invoice vendor is filled from its top vendor like any other pick.
    const handleProductCreated = (product: ProductTO): void => {
        if (createProductTarget === null) return;
        setAllProducts(prev => [...prev, product]);
        applyProduct(createProductTarget.invoiceId, createProductTarget.lineId, product);
        setCreateProductTarget(null);
    };

    // The invoice's own vendor is the best guess for the new product's top vendor: it is the one
    // it is being bought from right now.
    const createProductInvoiceVendor = createProductTarget === null
        ? null
        : invoices.find(inv => inv.id === createProductTarget.invoiceId)?.vendorName ?? null;

    // Passed down to every invoice group, so it follows the same rule as the callbacks above: no
    // dependency on `invoices`, or its identity would change on every keystroke and break every
    // group memo.
    const requestCreateVendor = useCallback((invoiceId: string, name: string) => {
        setCreateVendorTarget({ invoiceId, name });
    }, []);

    // The new vendor joins the list, so every invoice can pick it, and goes straight onto the
    // invoice that asked for it -- through updateInvoice, like any other vendor pick.
    const handleVendorCreated = (vendor: VendorTO): void => {
        if (createVendorTarget === null) return;
        setVendors(prev => [...prev, vendor]);
        updateInvoice(createVendorTarget.invoiceId, { vendorName: vendor.vendorName });
        setCreateVendorTarget(null);
    };

    // Sorting reorders the invoices once, on tap. It is not a data change, so it must not mark
    // the report dirty — nobody should be asked to save because they re-ordered the view.
    const sortBy = useCallback((key: PurchaseSortKey, dir: SortDir) => {
        setSort({ key, dir });
        setInvoices(prev => sortPurchaseInvoices(prev, key, dir));
    }, []);

    const applySort = useCallback((key: PurchaseSortKey) => {
        const dir: SortDir = sort?.key === key
            ? (sort.dir === "asc" ? "desc" : "asc")
            : DEFAULT_SORT_DIR[key];
        sortBy(key, dir);
    }, [sort, sortBy]);

    const total = useMemo(
        () =>
            invoices
                .flatMap(inv => inv.lines)
                .reduce((acc, l) => acc.add(toDecimal(l.finalPrice)), new Decimal(0))
                .toFixed(3),
        [invoices]
    );

    /**
     * Uploads/removes invoice photos AFTER the report is saved — a brand-new invoice has no id
     * until the save assigns one, and the response's clientRef -> invoiceId map is what connects
     * a blob held in memory to its row.
     *
     * allSettled, not all: one failed photo must not hide the fact that the report itself saved.
     * Each upload gets one retry, since the usual cause is a momentary tablet wifi drop.
     * @returns how many photo operations ultimately failed
     */
    const syncInvoiceImages = async (saved: SavePurchaseResponse): Promise<number> => {
        const serverIdByRef = new Map(saved.invoices.map(r => [r.clientRef, r.invoiceId] as const));

        const jobs: Array<() => Promise<unknown>> = [];
        for (const inv of invoices) {
            const serverId = serverIdByRef.get(inv.id);
            if (serverId == null) continue;
            if (inv.pendingImage) {
                const blob = inv.pendingImage;
                jobs.push(() => uploadPurchaseInvoiceImage(serverId, blob));
            } else if (inv.removeImage && inv.hasImage) {
                jobs.push(() => deletePurchaseInvoiceImage(serverId));
            }
        }
        if (jobs.length === 0) return 0;

        const runWithOneRetry = async (job: () => Promise<unknown>): Promise<unknown> => {
            try {
                return await job();
            } catch {
                return job();
            }
        };

        const results = await Promise.allSettled(jobs.map(runWithOneRetry));
        const failed = results.filter(r => r.status === "rejected");
        failed.forEach(r => logger.error((r as PromiseRejectedResult).reason, "invoice photo sync failed"));
        return failed.length;
    };

    /** Saved invoices matching any of ours. A failing lookup must never block saving. */
    const findDuplicates = async (): Promise<DuplicateInvoiceTO[]> => {
        const found: DuplicateInvoiceTO[] = [];
        for (const inv of invoices.filter(i => i.ai)) {
            try {
                const sum = inv.lines.reduce((acc, l) => acc.add(toDecimal(l.finalPrice)), new Decimal(0));
                const matches = await fetchPurchaseInvoiceDuplicates({
                    branchId: branch.id,
                    vendorName: String(inv.vendorName ?? "").trim(),
                    invoiceDate: inv.invoiceDate,
                    total: Number(sum.toFixed(3)),
                });
                found.push(...matches);
            } catch (e) {
                logger.warn(e instanceof Error ? e.message : "duplicate check failed");
            }
        }
        return found;
    };

    /**
     * Teaches the server which catalog product each printed receipt line meant, for the vendor it
     * was saved under. Confirmed AI proposals are sent too; only lines that came from an existing
     * alias are skipped (already remembered). Best effort: the report is saved either way.
     */
    const rememberAliases = async (): Promise<void> => {
        try {
            const aliases = invoices.filter(inv => inv.ai).flatMap(inv => {
                const vendorName = String(inv.vendorName ?? "").trim();
                if (vendorName === "") return [];
                return inv.lines
                    .filter(l => l.productId != null && !!l.printedName
                        && (packToRemember(l) !== null
                            || !(l.matchSource === "alias" && l.productId === l.proposedProductId)))
                    .map(l => ({
                        vendorName,
                        printedName: l.printedName as string,
                        productId: l.productId as number,
                        ...packToRemember(l),
                    }));
            });
            if (aliases.length > 0) await saveLineAliases(aliases);
        } catch (e) {
            logger.warn(e instanceof Error ? e.message : "saving line aliases failed");
        }
    };

    /** Yellow lines that are new or were edited since the report opened. */
    const findLinesToConfirm = (): LineToConfirm[] =>
        invoices.flatMap(inv => inv.lines).flatMap(l => {
            const product = productById.get(l.productId ?? -1) ?? null;
            const warning = lineWarning(l, product);
            if (product === null || warning === null) return [];
            if (savedSignaturesRef.current.get(l.id) === lineSignature(l)) return [];
            return [describeLineToConfirm(l, product, warning)];
        });

    const handleSave = async (opts?: { skipDuplicateCheck?: boolean; numbersConfirmed?: boolean }) => {
        try {
            setSaving(true);
            setError(null);
            setHint(null);

            const invalidMap = validateInvoices(invoices);
            setInvalid(invalidMap);

            if (invalidMap.size > 0) {
                logger.error("[save] validation failed, blocking save");
                if (aiFilled) {
                    const unresolved = invoices.flatMap(i => i.lines).filter(l => l.productId == null && l.extractedName).length;
                    setHint(unresolved > 0
                        ? `${unresolved} line${unresolved === 1 ? " has" : "s have"} no product yet. Pick a product or create one for each highlighted line.`
                        : "Some highlighted fields still need a value before this can be saved.");
                }
                return;
            }

            if (invoices.length === 0 || invoices.every(inv => inv.lines.length === 0)) {
                throw new Error("Nothing to save: add at least one invoice with one product.");
            }

            if (!opts?.numbersConfirmed) {
                const toConfirm = findLinesToConfirm();
                if (toConfirm.length > 0) {
                    setLinesToConfirm(toConfirm);
                    return;
                }
            }

            if (aiFilled && !opts?.skipDuplicateCheck) {
                const dups = await findDuplicates();
                if (dups.length > 0) {
                    setDuplicates(dups);
                    return;
                }
            }

            const payloadInvoices = invoices.map(toPayloadInvoice);

            const base: CreatePurchasePayload = {
                ...(mode === "new" ? {} : { title }),
                finalPrice: Number(total),
                userId: admin.id,
                branchNo: branch.branchNo,
                purchaseDate: reportDate,
                invoices: payloadInvoices,
            };

            try {
                const saved = mode === "new"
                    ? await createPurchaseReport(base)
                    : await editPurchaseReport({ id: purchaseId!, ...base } as EditPurchasePayload);

                await rememberAliases();

                const failedPhotos = await syncInvoiceImages(saved);

                // The report itself is already persisted, so the parent list is updated and the
                // form is no longer dirty either way. A failed photo must never present itself as
                // a failed save.
                onSaved?.(saved.report);
                setTitle(saved.report.title);
                setDirty(false);
                savedSignaturesRef.current = new Map(
                    invoices.flatMap(inv => inv.lines).map(l => [l.id, lineSignature(l)] as const));

                if (failedPhotos > 0) {
                    setError(
                        `Report saved, but ${failedPhotos} invoice photo(s) could not be uploaded. ` +
                        `Re-attach them and save again — the report data is safe.`
                    );
                    return;
                }
                onClose();
            }
            catch (e: any) {
                logger.error(e, "error with an api");
                setError(e?.message ?? "Save failed");
            }
        } catch (e: any) {
            logger.error(e);
            setError(e?.message ?? "Save failed");
        } finally {
            setSaving(false);
        }
    };

    if (!open) return null;

    return (
        <Dialog fullScreen open={open} onClose={onClose} PaperProps={{ sx: { bgcolor: "background.default" } }}>
            <ManagementTopBar
                title={title || "New purchase report"}
                onBack={onClose}
                actions={
                    <>
                        {/* The whole report's total, whatever the filter shows: it is what saves.
                            A phone shows the bare figure, so the title keeps some room. */}
                        <Box sx={{ mr: 1 }}>
                            <TableTotal amount={Number(total)} hideLabel={isPhone} />
                        </Box>
                        <AddButton ariaLabel="Add invoice" testId="add-invoice" onClick={capture.open} />
                        <Button
                            variant="contained"
                            disableElevation
                            disabled={!dirty || saving}
                            sx={{
                                bgcolor: BRAND,
                                "&:hover": { bgcolor: "#c93d3e" },
                                borderRadius: 4,
                                textTransform: "none",
                                fontWeight: 700,
                            }}
                            onClick={() => handleSave()}
                        >
                            {saving ? "Saving..." : "Save"}
                        </Button>
                    </>
                }
            />

            <Box sx={{ p: 2, pb: ADD_FAB_CLEARANCE, height: "calc(100vh - 72px)", overflow: "auto", overscrollBehavior: "contain" }}>
                {loading ? (
                    <Typography color="text.secondary">Loading…</Typography>
                ) : error ? (
                    <Box sx={{ p: 2, border: "1px solid", borderColor: "error.main", color: "error.main", borderRadius: 2 }}>
                        {error}
                    </Box>
                ) : (
                    <Stack gap={1.5}>
                        {aiFilled && !bannerDismissed && (
                            <Alert
                                severity="info"
                                data-testid="ai-banner"
                                onClose={() => setBannerDismissed(true)}
                                sx={{ borderRadius: 3 }}
                            >
                                AI-filled — check highlighted fields
                            </Alert>
                        )}
                        {hint && (
                            <Alert severity="warning" data-testid="ai-save-hint" sx={{ borderRadius: 3 }}>
                                {hint}
                            </Alert>
                        )}
                        <TableFilterBar
                            search={search}
                            onSearchChange={setSearch}
                            searchPlaceholder="Search product or vendor"
                            filters={[{ key: "vendor", label: "Vendor", multiple: true, values: vendorFilter, options: vendorOptions }]}
                            onFilterChange={() => undefined}
                            onMultiFilterChange={(_, values) => setVendorFilter(values)}
                            shown={shownInvoices.length}
                            total={invoices.length}
                            sort={{
                                value: sort ? `${sort.key}:${sort.dir}` : "",
                                choices: PURCHASE_SORTS,
                                onChange: value => {
                                    const picked = PURCHASE_SORTS.find(c => c.value === value);
                                    if (picked) sortBy(picked.sort.key, picked.sort.dir);
                                },
                            }}
                            onClear={() => { setSearch(""); setVendorFilter([]); }}
                            phoneAction={
                                <IconButton
                                    data-testid="toggle-all"
                                    aria-label={allCollapsed ? "Expand all invoices" : "Collapse all invoices"}
                                    onClick={allCollapsed ? expandAll : collapseAll}
                                    sx={{ flex: "none", color: BRAND, border: `1px solid ${BRAND}55`, width: 34, height: 34 }}
                                >
                                    {allCollapsed ? <UnfoldMoreIcon fontSize="small" /> : <UnfoldLessIcon fontSize="small" />}
                                </IconButton>
                            }
                        />
                        {/* Date/Vendor are no longer columns — each invoice carries its own inline
                            header now — so their sort affordance lives here instead, beside the
                            collapse controls. */}
                        {/* On a phone the order is picked in the Filter & sort sheet and the expand
                            toggle sits on the filter bar's row, so this toolbar is PC only. */}
                        {!isPhone && <Stack
                            data-testid="purchase-toolbar"
                            direction="row"
                            alignItems="center"
                            justifyContent="space-between"
                        >
                            <Stack direction="row" alignItems="center" gap={1}>
                                {/* Date is the order the table opens in; Unpaid sits beside it and
                                    lifts the still-owed invoices to the top — on a ~40-invoice
                                    month that is the question actually being asked of this table.
                                    Both reorder; neither hides anything. */}
                                <ButtonGroup size="small" variant="outlined" sx={toolbarGroupSx}>
                                    <SortButton label="Date" sortKey="invoiceDate" sort={sort} onSort={applySort} />
                                    <SortButton label="Unpaid" sortKey="unpaid" sort={sort} onSort={applySort} />
                                </ButtonGroup>
                            </Stack>
                            <ButtonGroup size="small" variant="outlined" sx={toolbarGroupSx}>
                                <Button
                                    data-testid="collapse-all"
                                    onClick={collapseAll}
                                    startIcon={<UnfoldLessIcon />}
                                >
                                    Collapse
                                </Button>
                                <Button
                                    data-testid="expand-all"
                                    onClick={expandAll}
                                    startIcon={<UnfoldMoreIcon />}
                                >
                                    Expand
                                </Button>
                            </ButtonGroup>
                        </Stack>}

                        <TableContainer
                            component={Paper}
                            elevation={0}
                            sx={TABLE_CONTAINER_SX}
                        >
                            <Table size="small" aria-label="purchases" sx={{ minWidth: 860 }}>
                                <TableBody>
                                    {visibleInvoices.map((invoice) => (
                                        <PurchaseInvoiceGroup
                                            key={invoice.id}
                                            invoice={invoice}
                                            products={products}
                                            vendors={vendors}
                                            productById={productById}
                                            invalid={invalid}
                                            collapsed={collapsed.has(invoice.id)}
                                            searchHits={searchHits.get(invoice.id)}
                                            onToggleCollapse={toggleCollapse}
                                            onUpdateInvoice={updateInvoice}
                                            onDeleteInvoice={deleteInvoice}
                                            onAddLine={addLine}
                                            onUpdateLine={updateLine}
                                            onCommitNumeric={commitNumericCell}
                                            onApplyProduct={applyProduct}
                                            onRequestCreateProduct={canCreateProducts ? requestCreateProduct : undefined}
                                            onRequestCreateVendor={canCreateVendors ? requestCreateVendor : undefined}
                                            onDeleteLine={deleteLine}
                                        />
                                    ))}

                                    {invoices.length > 0 && shownInvoices.length === 0 && (
                                        <TableRow data-testid="purchase-no-match">
                                            <TableCell colSpan={PRODUCT_COLUMN_COUNT} align="center" sx={{ py: 3, color: "text.secondary" }}>
                                                No invoices match the filters
                                            </TableCell>
                                        </TableRow>
                                    )}
                                    {invoices.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={PRODUCT_COLUMN_COUNT} align="center" sx={{ py: 3, color: "text.secondary" }}>
                                                No invoices yet — tap + to add one
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                            {/* Outside the table: a Box is not valid inside tbody, and the sentinel
                                has to sit in normal flow for the observer to see it. */}
                            {hasMoreInvoices && (
                                <InfiniteScrollSentinel sentinelRef={sentinelRef}
                                                        testId="purchase-invoices-sentinel"/>
                            )}
                        </TableContainer>
                    </Stack>
                )}
            </Box>

            <AddFab ariaLabel="Add invoice" testId="add-invoice" onClick={capture.open} />

            {canCreateProducts && (
                <CreateProductSheet
                    open={createProductTarget !== null}
                    initialName={createProductTarget?.name}
                    lockPurchasable
                    initialTopVendor={createProductInvoiceVendor}
                    vendors={vendors}
                    existingProducts={allProducts}
                    onCreated={handleProductCreated}
                    onClose={() => setCreateProductTarget(null)}
                />
            )}

            <ReceiptCaptureFlow capture={capture} onManualEntry={addInvoice} />

            <ConfirmLinesSheet
                lines={linesToConfirm}
                onBack={() => setLinesToConfirm(null)}
                onConfirm={() => { setLinesToConfirm(null); void handleSave({ numbersConfirmed: true }); }}
            />

            <DuplicateInvoiceDialog
                open={duplicates !== null}
                duplicates={duplicates ?? []}
                onCancel={() => setDuplicates(null)}
                onSaveAnyway={() => { setDuplicates(null); void handleSave({ skipDuplicateCheck: true, numbersConfirmed: true }); }}
                onOpenExisting={(reportId) => {
                    setDuplicates(null);
                    if (onOpenExisting) onOpenExisting(reportId);
                    else onClose();
                }}
            />

            {canCreateVendors && (
                <CreateVendorSheet
                    open={createVendorTarget !== null}
                    initialName={createVendorTarget?.name}
                    vendors={vendors}
                    onCreated={handleVendorCreated}
                    onClose={() => setCreateVendorTarget(null)}
                />
            )}
        </Dialog>
    );
}

function mkEmptyLine(): PurchaseLineRow {
    return {
        id: crypto.randomUUID(),
        productId: null,
        price: null,
        quantity: null,
        finalPrice: null,
    };
}

function mkEmptyInvoice(): PurchaseInvoiceRow {
    return {
        id: crypto.randomUUID(),
        serverId: null,
        invoiceDate: dayjs().format("YYYY-MM-DD"),
        vendorName: "",
        paid: false,
        hasImage: false,
        pendingImage: null,
        removeImage: false,
        lines: [mkEmptyLine()],
    };
}
