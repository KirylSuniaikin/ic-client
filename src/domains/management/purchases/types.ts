import type { ProductTO } from '../inventory/types';

export type BasePurchaseResponse = {
    id: number;
    title: string;
    finalPrice: number;
    createdAt: string;
    unpaidCount: number;
    unpaidAmount: number;
}

export type VendorTO = {
    id: number;
    vendorName: string;
}

// POST /api/vendors. MANAGER / SUPER_MANAGER / OWNER only, like POST /api/products.
export type CreateVendorRequest = {
    vendorName: string;
}

export const DUPLICATE_VENDOR_NAME_MESSAGE = "A vendor with this name already exists";

// Thrown by createVendor on a 409 -- the server compares names trimmed, whitespace-collapsed and
// case-insensitively (see normalizeVendorName), so this can fire even when the client-side check
// passed against a vendor list loaded before someone else added the same name.
export class DuplicateVendorNameError extends Error {
    constructor() {
        super(DUPLICATE_VENDOR_NAME_MESSAGE);
        this.name = "DuplicateVendorNameError";
    }
}

// ── Wire types (backend read contract) ──────────────────────────────────────

export type PurchaseLineTO = {
    product: ProductTO;
    quantity: number;
    finalPrice: number;
    price: number;
    /** The line before VAT, stored for accounting; null unless a scanned invoice showed it. */
    finalPriceBeforeVat?: number | null;
}

export type PurchaseInvoiceTO = {
    // Null for the synthetic "unassigned" invoice the backend emits when a report still has lines
    // with no invoice_id (i.e. the one-shot backfill has not run against that database). Such an
    // invoice cannot be edited or hold a photo — it exists so the lines are never silently dropped.
    id: number | null;
    invoiceDate: string | null;
    vendorName: string | null;
    paid: boolean;
    finalPrice: number;
    hasImage: boolean;
    products: PurchaseLineTO[];
}

export type PurchaseTO = {
    id: number;
    title: string;
    finalPrice: number;
    userId: number;
    purchaseDate: string;
    invoices: PurchaseInvoiceTO[];
}

// ── Wire types (backend write contract) ─────────────────────────────────────

export type PurchaseLineRequest = {
    id: number; // PRODUCT id, as today
    quantity: number;
    price: number;
    finalPrice: number;
    finalPriceBeforeVat?: number;
}

export type PurchaseInvoiceRequest = {
    id: number | null; // server invoice id; null = new invoice
    clientRef: string; // == PurchaseInvoiceRow.id; echoed back as InvoiceRefTO.clientRef
    invoiceDate: string;
    vendorName: string | null;
    paid: boolean;
    products: PurchaseLineRequest[];
}

export type CreatePurchasePayload = {
    /** Ignored by the server on create, which names every new report. */
    title?: string;
    finalPrice: number;
    userId: number;
    purchaseDate: string;
    branchNo: number;
    invoices: PurchaseInvoiceRequest[];
}

export type EditPurchasePayload = CreatePurchasePayload & { id: number };

// ── Save response ────────────────────────────────────────────────────────────

export type InvoiceRefTO = {
    clientRef: string;
    invoiceId: number;
}

export type SavePurchaseResponse = {
    report: BasePurchaseResponse;
    invoices: InvoiceRefTO[];
}

// ── Unpaid / image types — verified field-by-field against the Phase 2 backend records in
// backend/src/main/java/com/icpizza/backend/admin/dto/purchase/.

export type UnpaidInvoiceTO = {
    invoiceId: number;
    reportId: number;
    reportTitle: string;
    invoiceDate: string;
    vendorName: string | null;
    finalPrice: number;
    hasImage: boolean;
}

// `count` is sent alongside the list so the badge does not have to trust invoices.length.
export type UnpaidInvoicesResponse = {
    invoices: UnpaidInvoiceTO[];
    count: number;
    totalOwed: number;
}

// Metadata only — the bytes are served exclusively by GET /purchase_invoice_image. The backend
// does not return createdAt here.
export type InvoiceImageMetaTO = {
    invoiceId: number;
    contentType: string;
    sizeBytes: number;
}

export type SetPurchaseInvoicePaidPayload = {
    invoiceId: number;
    paid: boolean;
}

// ── UI state model ───────────────────────────────────────────────────────────

/**
 * Orders the invoice list can be put in. `unpaid` is not a column — it groups the still-owed
 * invoices to the top, which is the question this screen exists to answer. It deliberately
 * reorders rather than filters: hiding the paid ones made the report look like it was missing
 * invoices, and the totals below never matched what was on screen.
 */
export type PurchaseSortKey = "invoiceDate" | "vendorName" | "unpaid";

export type SortDir = "asc" | "desc";

export type PurchaseSort = {
    key: PurchaseSortKey;
    dir: SortDir;
};

export type MatchSource = "alias" | "ai" | null;

/** How a scanned line was counted on the invoice: in packs (cartons, bundles, packets). */
export type PackInfo = {
    /** The invoice's unit column as printed, e.g. "CTN". */
    unit: string;
    /** The invoice's quantity column: how many packs. */
    printedQuantity: number;
    /** How much one pack holds, in the product's own unit; null when the invoice did not say. */
    size: number | null;
    /** The size came from an earlier correction, so a new correction replaces it. */
    remembered: boolean;
};

export type PurchaseLineRow = {
    id: string;
    productId: number | null;
    quantity: number | null;
    finalPrice: number | null;
    price: number | null; // derived (unit price), read-only in the UI
    /** Name the AI read off the receipt; kept while productId is null so the user can resolve it. */
    extractedName?: string | null;
    /** Text exactly as printed on the receipt, kept for the caption and for alias learning. */
    printedName?: string | null;
    /** Who proposed the product: a remembered alias, the AI, or nothing server-side. */
    matchSource?: MatchSource;
    /** The product the server proposed, so the chip hides once the user picks a different one. */
    proposedProductId?: number | null;
    /** The line before VAT as the invoice showed it. Never displayed; cleared when the total is retyped. */
    finalPriceBeforeVat?: number | null;
    /** Present only on scanned lines the invoice counts in packs. */
    pack?: PackInfo;
};

export type PurchaseInvoiceRow = {
    id: string; // client uuid — sent as clientRef
    serverId: number | null; // null until first save
    invoiceDate: string;
    vendorName: string | null;
    paid: boolean;
    hasImage: boolean; // server has a stored photo
    pendingImage: Blob | null; // compressed, not uploaded yet — uploaded after the report saves
    // No preview objectURL is stored here on purpose: InvoiceImageField derives it from
    // pendingImage inside an effect, so it is revoked on unmount and on replace. An object URL
    // held in shared state outlives the component that created it and leaks.
    removeImage: boolean;
    lines: PurchaseLineRow[];
    /** Present only on rows prefilled from a receipt photo. */
    ai?: {
        /** Vendor name as read from the receipt when it matched no known vendor; else null. */
        unmatchedVendorName: string | null;
        /** Total printed on the receipt, for the "matches receipt" check. */
        total: number | null;
    };
};

// ── AI receipt extraction (POST /api/purchase_invoice_extract) ───────────────

export type ExtractedLineTO = {
    name: string;
    quantity: number | null;
    unit: string | null;
    unitPrice: number | null;
    lineTotal: number | null;
    /** Catalog product id chosen server-side (already validated there), or null. */
    matchedProductId?: number | null;
    matchSource?: MatchSource;
    /** lineTotal is the amount paid (VAT included when the invoice shows it); this is the same line before VAT. */
    lineTotalBeforeVat?: number | null;
    /** The quantity column as printed; `quantity` is already multiplied by packSize. */
    printedQuantity?: number | null;
    packSize?: number | null;
    /** The invoice counts packs of a product bought by the piece and gives no count per pack. */
    packSizeMissing?: boolean;
    packSizeRemembered?: boolean;
};

export type ExtractedInvoiceTO = {
    vendorName: string | null;
    invoiceNumber: string | null;
    invoiceDate: string | null; // yyyy-MM-dd
    currency: string | null;
    subtotal: number | null;
    vatAmount: number | null;
    total: number | null;
    lines: ExtractedLineTO[];
    /** Vendor spelled exactly as in our vendor list, or null. */
    matchedVendorName?: string | null;
};

export type ExtractInvoicesResponse = { invoices: ExtractedInvoiceTO[] };

/** 422 UNREADABLE: the model could not find a receipt in the photo. */
export class ReceiptUnreadableError extends Error {
    constructor(message = "Couldn't read this receipt") {
        super(message);
        this.name = "ReceiptUnreadableError";
    }
}

/** 503 AI_UNAVAILABLE (or any 5xx): the AI service did not answer. */
export class ReceiptAiUnavailableError extends Error {
    constructor(message = "The AI service didn't respond") {
        super(message);
        this.name = "ReceiptAiUnavailableError";
    }
}

// POST /api/purchase_line_aliases: remembers that, for this vendor, this printed text is this product.
export type LineAliasRequest = {
    vendorName: string;
    printedName: string;
    productId: number;
    /** "One packUnit of this line holds packSize", sent when the user corrected the amount. */
    packUnit?: string;
    packSize?: number;
};

// GET /api/purchase_invoice_duplicates
export type DuplicateInvoiceTO = {
    invoiceId: number;
    reportId: number;
    reportTitle: string;
    invoiceDate: string;
    vendorName: string | null;
    finalPrice: number;
    paid: boolean;
};

export type DuplicateInvoiceQuery = {
    branchId: string;
    vendorName: string;
    invoiceDate: string;
    total: number;
};

/** What the capture flow hands to the review popup. */
export type PrefilledPurchase = {
    invoices: ExtractedInvoiceTO[];
    photo: Blob;
};
