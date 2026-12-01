// Mirrors backend com.icpizza.backend.domain.writeoff.dto (Phase 1 §5.3). WriteOffTO deliberately
// carries no BD values: write-offs are recorded by every role from COOK up. Amounts reach MANAGER and
// above only as per-staff totals (WriteOffStaffGroupTO), and the owner in the Business Stats report.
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
export interface WriteOffPickerTO { items: WriteOffPickerItem[]; reasons: WriteOffReasonOption[] }

// POST /api/write-offs  → 200 WriteOffTO
export interface CreateWriteOffRequest {
    itemType: WriteOffItemType;
    itemId: number;
    quantity: number;             // > 0; ≤ 7 integer digits, ≤ 3 decimals
    reason: WriteOffReason;
    note: string | null;          // trimmed, ≤ 500, blank → null
    branchId: string | null;      // honoured server-side for SUPER_MANAGER/OWNER only
}

// GET /api/write-offs?page&size → 200 WriteOffPageTO ; DELETE /api/write-offs/{id} → 204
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
    inputerName: string | null;
    source: WriteOffSource;
    recordedAt: string;           // Bahrain wall-clock ISO local, e.g. "2026-12-01T13:05:00"
    createdAt: string;
    costMissingReason: WriteOffCostMissingReason | null;
    deletable: boolean;
}
export interface WriteOffPageTO { items: WriteOffTO[]; page: number; size: number; totalElements: number }

// GET /api/write-offs/by-staff?from&to&branchId → 200 WriteOffStaffViewTO (MANAGER and above; 403 below)
export interface WriteOffStaffGroupTO {
    staffId: number | null;       // null = unlinked imported inputer text, grouped by name
    name: string | null;
    entryCount: number;
    totalCost: number;            // BD, every costed entry; never null
    staffFoodCost: number;        // BD, STAFF_FOOD entries only; never null
    uncostedLines: number;        // in no total above
    entries: WriteOffTO[];        // newest first
}
export interface WriteOffStaffViewTO {
    from: string;                 // "YYYY-MM-DD", inclusive business days, echoed by the server
    to: string;
    staff: WriteOffStaffGroupTO[];
}
