// Mirrors backend com.icpizza.backend.domain.writeoff.dto (Phase 1 §5.3). WriteOffTO deliberately
// carries no BD values: write-offs are recorded by every role from COOK up. Amounts reach MANAGER and
// above as per-staff totals (WriteOffStaffGroupTO) and the month report's entryCosts, and the owner in
// the Business Stats report.
import type { MeasureUnit } from "../../../shared/utils/unitFormat";

export type WriteOffItemType = "MENU_ITEM" | "PRODUCT" | "COMPONENT";
export type WriteOffReason =
    | "SPOILAGE" | "CANCELLED_ORDER" | "TESTING" | "STAFF_FOOD" | "BUSINESS_EXPENSE"
    | "MARKETING" | "KITCHEN_MANUAL" | "PERSONAL_USE" | "FAMILY_USE" | "FRIENDS";
export type WriteOffReasonGroup = "WASTE" | "STAFF_MEALS" | "COMPS_MARKETING" | "OWNER_WITHDRAWAL_IN_KIND";
export type WriteOffSource = "MANUAL" | "IMPORT";
export type WriteOffCostMissingReason =
    | "MENU_ITEM_NO_RECIPE" | "MENU_ITEM_COST_INCOMPLETE" | "COMPONENT_COST_MISSING"
    | "PRODUCT_UNIT_MISSING" | "PRODUCT_PRICE_MISSING" | "QUANTITY_MISSING";

// GET /api/write-offs/picker
export interface WriteOffPickerItem {
    itemType: WriteOffItemType;
    itemId: number;
    displayName: string;
    category: string | null;      // menu items only
    unit: MeasureUnit | null;     // MENU_ITEM always "PIECES"; PRODUCT may be null
}
export interface WriteOffReasonOption { reason: WriteOffReason; label: string; group: WriteOffReasonGroup }
// Someone a MANAGER or above may record an entry for. `people` is null (or absent, from an older
// server) for everyone else: they always record for themselves.
export interface WriteOffPersonOption { staffId: number; name: string; branchName: string | null }
export interface WriteOffPickerTO {
    items: WriteOffPickerItem[];
    reasons: WriteOffReasonOption[];
    people?: WriteOffPersonOption[] | null;
}

// POST /api/write-offs  → 200 WriteOffTO
export interface CreateWriteOffRequest {
    itemType: WriteOffItemType;
    itemId: number;
    quantity: number;             // > 0; ≤ 7 integer digits, ≤ 3 decimals
    reason: WriteOffReason;
    note: string | null;          // trimmed, ≤ 500, blank → null
    branchId: string | null;      // honoured server-side for SUPER_MANAGER/OWNER only
    // Who it is for — MANAGER and above only; both null/absent = the caller. At most one is set:
    // forStaffId for a staff member, forName for a person with no account (e.g. an investor).
    forStaffId?: number | null;
    forName?: string | null;     // trimmed, ≤ 100
}

// DELETE /api/write-offs/{id} → 204
export interface WriteOffTO {
    id: number;
    itemType: WriteOffItemType;
    itemId: number | null;
    itemName: string;
    quantity: number | null;
    unit: MeasureUnit | null;
    reason: WriteOffReason;
    reasonLabel: string;
    reasonGroup: WriteOffReasonGroup;
    note: string | null;
    branchId: string;
    branchName: string | null;
    staffId: number | null;
    inputerName: string | null;     // who the entry is for
    recordedByName?: string | null; // who typed it in; null for imported rows
    source: WriteOffSource;
    recordedAt: string;           // Bahrain wall-clock ISO local, e.g. "2026-12-01T13:05:00"
    createdAt: string;
    costMissingReason: WriteOffCostMissingReason | null;
    deletable: boolean;
}
// GET /api/write-offs/months?branchId → months that have entries for the branch, plus always the
// current one; "YYYY-MM", newest first. `totals` is each month's spoilage at cost in BD, served to
// MANAGER and above only (null or absent for everyone else, and from a server that predates it).
export interface WriteOffMonthsTO {
    months: string[];
    totals?: Record<string, number> | null;
    /** Each month's report name (dec-26-bh-al-hidd), every role; absent from servers before it was added. */
    titles?: Record<string, string> | null;
}

// GET /api/write-offs/report/entries → one page of a branch's spoilage report for a business month,
// filtered and sorted on the server. The server decides what the caller sees: below MANAGER their own
// entries plus the kitchen's and no BD; MANAGER and above every entry with costs.
export type WriteOffEntriesSortColumn = "item" | "quantity" | "reason" | "inputer" | "date" | "cost";
export interface WriteOffEntriesQuery {
    page: number;                 // 0-based
    size: number;
    sort: { column: WriteOffEntriesSortColumn; dir: "asc" | "desc" } | null;   // null = newest first
    inputers: string[];           // "staff-<id>" | "name-<typed name>"; empty = everyone
    reasons: string[];            // WriteOffReason names; empty = every reason
    item: string;                 // case-insensitive substring of the item name; blank = any
}
export interface WriteOffFilterOptionTO { key: string; label: string }
export interface WriteOffReportEntriesTO {
    reportId: number | null;      // null when the month has no report yet (nothing recorded in it)
    month: string;                // "YYYY-MM"
    from: string;                 // "YYYY-MM-DD"
    to: string;
    showMoney: boolean;           // MANAGER and above
    entries: WriteOffTO[];        // this page, in the requested order
    entryCosts: Record<string, number>; // BD line cost by entry id, this page's costed entries; empty when showMoney is false
    page: number;
    size: number;
    totalElements: number;        // entries matching the filters, every page
    hasMore: boolean;
    totalCost: number | null;     // BD over every entry matching the filters; null when showMoney is false
    uncostedLines: number;        // entries matching the filters that are in no total
    inputerOptions: WriteOffFilterOptionTO[];  // the whole month, whatever the filters
    reasonOptions: WriteOffFilterOptionTO[];
    /** Server-built name, e.g. "dec-26-BH-HID" (spoilage has no name segment). Absent from an older backend. */
    title?: string | null;
}

// GET /api/write-offs/me/summary: the caller's own spoilage for the current business month
// (every reason, staff_id = caller, own branch). Mirrors BE WriteOffMySummaryTO.
export interface WriteOffMySummaryTO {
    month: string;          // "YYYY-MM", the 05:00-boundary business month
    entryCount: number;
    totalCost: number;      // BD; 0 when none
    uncostedLines: number;  // counted in entryCount, in no total
}
