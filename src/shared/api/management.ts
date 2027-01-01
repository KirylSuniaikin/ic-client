import { authFetch, BASE_URL, DEFAULT_RETRY_DELAYS_MS } from './client';
import { isCrewShell } from '../platform/crewShell';
import { openFileInCrewShell } from '../platform/saveFile';
import { CLIENT_PLATFORM_HEADER, CLIENT_PLATFORM_WEB } from './clientPlatform';
import type {
    CreateProductRequest,
    IBranch,
    IManagementResponse,
    IUser,
    ProductTO,
    ReportTO,
    UpdateProductSettingsRequest
} from '../../domains/management/inventory/types';
import { DuplicateProductNameError } from '../../domains/management/inventory/types';
import type { DoughAvailabilityFlags, DoughInventory, DoughStatus } from '../../domains/management/dough/types';
import type { GeneratePrepPlanRequest, PrepPlanResponse } from '../../domains/management/prep-plan/types';
import type {
    BasePurchaseResponse,
    CreatePurchasePayload,
    CreateVendorRequest,
    DuplicateInvoiceQuery,
    DuplicateInvoiceTO,
    EditPurchasePayload,
    ExtractInvoicesResponse,
    InvoiceImageMetaTO,
    LineAliasRequest,
    PurchaseTO,
    SavePurchaseResponse,
    SetPurchaseInvoicePaidPayload,
    UnpaidInvoicesResponse,
    VendorTO
} from '../../domains/management/purchases/types';
import { DuplicateVendorNameError, ReceiptAiUnavailableError, ReceiptUnreadableError } from '../../domains/management/purchases/types';
import type { ConsumptionReportTO, SpendHistoryTO, VendorSpendTO } from '../../domains/management/consumption/types';
import type { BranchMonthsResponse, BusinessStatsResponse, CategoryClassification, ChannelOverridePatch, ChannelPerformanceMonth, ComponentCost, MenuCostCardsResponse, NoticeDismissal, UpdateCategoryClassification, UpdateComponentCost } from '../../domains/management/statistics/types';
import { ChannelRowConflictError } from '../../domains/management/statistics/types';
import type { BusinessExportSection, ReportExportType } from '../../domains/management/statistics/types';
import { reportExportFallbackFilename } from '../../domains/management/statistics/reportExport';
import type {
    BaseShiftResponse,
    CreateShiftReportTO,
    EditShiftReportTO,
    MonthlyShiftReport,
    MyShiftReportSummaryTO,
    MyShiftReportTO,
    SaveMyShiftsRequest,
    ShiftDateRange,
    ShiftReportTO,
    SalarySlipForm,
    StaffOption
} from '../../domains/management/shift/types';
import type { CourierProductivity, DashboardQuery, DashboardResponse, DeliveryAvailabilityStats, DoughUsageTO, DeliveryEstimateAccuracy, DeliveryHourBucket, DeliveryQualityStats, DeliverySkipReasonStats, DeliveryZoneCellMeters, DeliveryZoneStats, LostDemandStats, LostDemandZoneStats, TimeToCourierStats, VatStatePayload } from '../../domains/management/statistics/types';
import type { DeliveryZone, SaveDeliveryZone } from '../../domains/management/config/types';
import type { BlackListCstmr } from '../../domains/management/blacklist/types';
import type {
    BranchBalanceResponse,
    CashUpdateRequest,
    GetBranchEventsParams,
    GetBranchEventsResponse
} from '../../domains/management/cash-register/types';
import type { AuthRequest } from '../../domains/auth/types';
import type {
    AccountingCategoryTO,
    AccountingReportSummary,
    AccountingReportTO,
    AccountingType,
    CreateAccountingReportPayload,
    EntryImageMetaTO,
    UpdateAccountingReportPayload
} from '../../domains/management/accounting/types';
import type {
    BoardOwner,
    ChangeTaskCardPriorityPayload,
    CreateTaskCardPayload,
    EditTaskCardPayload,
    MoveTaskCardPayload,
    TaskCard,
    TaskCardAttachmentMeta,
    TaskCardImageMetaTO
} from '../../domains/management/tasks/types';
import type {
    CreateWorkstationRequest,
    CurrentStaffTO,
    HireStaffRequest,
    HiredStaffTO,
    CreatedWorkstationTO,
    WorkstationLoginCodeTO,
    StaffAdminTO,
    UpdateStaffDetailsRequest,
    UpdateStaffPayrollRequest
} from '../../domains/management/staff/types';
import type {
    CancelViolationRequest,
    CatalogCategoryTO,
    CatalogItemTO,
    CreateCatalogEntryRequest,
    DisciplinaryActionTO,
    DisciplineSettingsTO,
    DisputeRequest,
    ExplanationRequest,
    IssuePreviewTO,
    IssueViolationRequest,
    MyMonthHoursTO,
    RefusalActRequest,
    RejectDisputeRequest,
    RosterScoreTO,
    StaffDisciplineTO,
    UpdateCatalogEntryRequest,
    UpdateDisciplineSettingsRequest,
    ViolationPhotoMetaTO,
    ViolationTO
} from '../../domains/management/discipline/types';

import type {PayrollSettingsTO, UpdatePayrollSettingsRequest} from '../../domains/management/config/types';
import type {
    CreateWriteOffRequest,
    WriteOffEntriesQuery,
    WriteOffMonthsTO,
    WriteOffMySummaryTO,
    WriteOffReportCardTO,
    WriteOffReportEntriesTO,
    WriteOffReportRef,
    WriteOffPickerTO,
    WriteOffTO
} from '../../domains/management/writeoffs/types';

type VatStatsResponse = { totalOrders: number; totalRevenue: number; branchName: string };

type ListableReportType = 'INVENTORY' | 'PURCHASE' | 'SHIFT_REPORT';

type GetReportsParams<T extends ListableReportType> = {
    branchId: string;
    reportType: T;
    from?: string;
    to?: string;
};

export async function getReports(params: GetReportsParams<'INVENTORY'>): Promise<IManagementResponse[]>;
export async function getReports(params: GetReportsParams<'PURCHASE'>): Promise<BasePurchaseResponse[]>;
export async function getReports(params: GetReportsParams<'SHIFT_REPORT'>): Promise<BaseShiftResponse[]>;
export async function getReports(
    params: GetReportsParams<ListableReportType>
): Promise<IManagementResponse[] | BasePurchaseResponse[] | BaseShiftResponse[]> {
    const query = new URLSearchParams({ branchId: params.branchId, reportType: params.reportType });
    if (params.from !== undefined) query.set('from', params.from);
    if (params.to !== undefined) query.set('to', params.to);
    const res = await authFetch(BASE_URL + `/reports?${query}`, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

/**
 * Deletes a purchase, inventory, accounting or shift report with everything in it, for good.
 * OWNER only: the server answers 403 to anyone else and 404 for a report that is already gone.
 */
export async function deleteReport(reportId: number): Promise<void> {
    const res = await authFetch(BASE_URL + "/reports/" + reportId, { method: "DELETE" });
    if (!res.ok) throw await saveRequestError(res);
}

// Retries a transient network blip (see AuthFetchOptions.retryDelaysMs) — this endpoint loads on
// every admin page mount, often the first request of a session, so it hits the same cold-start/
// mobile-network window as fetchBaseAppInfo (public.ts). Idempotent GET, safe to retry.
const FETCH_BRANCHES_RETRY_DELAYS_MS = [500, 1500];

// includeInactive: staff still hire into, configure and report on a switched-off branch (the Saar
// test branch), which the storefront's own call to this endpoint no longer receives.
export async function fetchAllBranches(): Promise<IBranch[]> {
    const res = await authFetch(
        BASE_URL + '/branch/fetch_branches?includeInactive=true',
        { headers: { Accept: "application/json" } },
        { retryDelaysMs: FETCH_BRANCHES_RETRY_DELAYS_MS }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as IBranch[];
}

export async function fetchAccessibleBranches(includeInactive: boolean): Promise<IBranch[]> {
    const res = await authFetch(
        BASE_URL + `/branch/accessible_branches?includeInactive=${includeInactive}`,
        { headers: { Accept: "application/json" } },
        { retryDelaysMs: FETCH_BRANCHES_RETRY_DELAYS_MS }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as IBranch[];
}

export async function createReport(payload: {
    inventoryProducts: { storageQuantity: number; kitchenQuantity: number; finalPrice: number; id: number }[];
    finalPrice: number;
    /** Ignored by the server, which names every new report. */
    title?: string;
    type: string;
    userId: number;
    branchNo: number
}): Promise<IManagementResponse> {
    const res = await authFetch(BASE_URL + `/create_report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Response: ${res.text()}`);
    return await res.json() as IManagementResponse;
}

export async function editReport(payload: {
    inventoryProducts: { storageQuantity: number; kitchenQuantity: number; finalPrice: number; id: number }[];
    finalPrice: number;
    id: number;
    type: string;
    title: string;
    userId: number;
    branchNo: number
}): Promise<IManagementResponse> {
    const res = await authFetch(BASE_URL + `/report_edit`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Response:  ${res.text()}`);
    return await res.json() as IManagementResponse;
}

export async function getReport(reportId: number): Promise<ReportTO> {
    const res = await authFetch(BASE_URL + `/get_report?reportId=${reportId}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return (await res.json()) as ReportTO;
}

export async function getBranchInfo(branchId: string): Promise<IBranch> {
    const res = await authFetch(BASE_URL + `/branch/get_branch_info?branchId=${branchId}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

// Retries a transient network blip (see AuthFetchOptions.retryDelaysMs). Both endpoints below are
// on the app's cold-start path (loaded right after auth, before the admin can do anything useful),
// the same cold-start/mobile-network window fetchAllBranches and fetchBaseAppInfo (public.ts) are
// already retried for. Idempotent GETs, safe to retry.
const FETCH_PRODUCTS_RETRY_DELAYS_MS = [500, 1500];
const GET_USER_RETRY_DELAYS_MS = [500, 1500];

export async function fetchProducts(): Promise<ProductTO[]> {
    const res = await authFetch(
        BASE_URL + `/fetch_products`,
        { method: "GET", headers: { "Content-Type": "application/json" } },
        { retryDelaysMs: FETCH_PRODUCTS_RETRY_DELAYS_MS }
    );
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function getUser(userId: number): Promise<IUser> {
    const res = await authFetch(
        BASE_URL + `/get_user?userId=${userId}`,
        { method: "GET", headers: { "Content-Type": "application/json" } },
        { retryDelaysMs: GET_USER_RETRY_DELAYS_MS }
    );
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function fetchVendors(): Promise<VendorTO[]> {
    const res = await authFetch(BASE_URL + `/get_all_vendors`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

// Spring's default error body carries the ResponseStatusException reason as `message`
// (server.error.include-message: always). The product endpoints' 400s say WHICH field was refused,
// and that is worth showing in the form rather than a bare status code.
async function readServerErrorMessage(res: Response): Promise<string | null> {
    try {
        const body: unknown = await res.json();
        if (typeof body === "object" && body !== null && "message" in body) {
            const { message } = body;
            return typeof message === "string" && message.trim() !== "" ? message : null;
        }
        return null;
    } catch {
        // No body, or not JSON (a proxy's HTML page, an empty 403): the caller falls back to the
        // status code, which is the only thing left to report.
        return null;
    }
}

// A failed Business Stats save, worded for the person who pressed Enter. A 4xx reason is written for
// people (which field, what was wrong) and is shown as is; a 5xx message is an exception's own text,
// meaningless to staff, so it is replaced rather than shown.
async function saveRequestError(res: Response): Promise<Error> {
    if (res.status >= 500) return new Error("the server had a problem — try again in a minute");
    if (res.status === 403) return new Error("you don't have permission to change this");
    if (res.status === 404) return new Error("it no longer exists — reload the page");
    return new Error((await readServerErrorMessage(res)) ?? `the server refused it (error ${res.status})`);
}

async function productRequestError(res: Response): Promise<Error> {
    if (res.status === 409) return new DuplicateProductNameError();
    return new Error((await readServerErrorMessage(res)) ?? `HTTP ${res.status}`);
}

// MANAGER / SUPER_MANAGER / OWNER only server-side. Any 2xx is success (the created ProductTO).
export async function createProduct(request: CreateProductRequest): Promise<ProductTO> {
    const res = await authFetch(BASE_URL + `/products`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(request),
    });
    if (!res.ok) throw await productRequestError(res);
    return res.json();
}

// Sends the row's complete four-field state every time -- see UpdateProductSettingsRequest.
export async function updateProductSettings(
    id: number,
    request: UpdateProductSettingsRequest
): Promise<ProductTO> {
    const res = await authFetch(BASE_URL + `/products/${id}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(request),
    });
    if (!res.ok) throw await productRequestError(res);
    return res.json();
}

// MANAGER / SUPER_MANAGER / OWNER only server-side. The target is per kilogram / litre / piece, the
// basis products are priced in. Fails with saveRequestError's wording, which reads as the tail of a
// "Not saved: ..." line.
export async function updateProductTargetPrice(id: number, targetPrice: number): Promise<ProductTO> {
    const res = await authFetch(BASE_URL + `/products/${id}/target-price`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ targetPrice }),
    });
    if (!res.ok) throw await saveRequestError(res);
    return res.json();
}

// MANAGER / SUPER_MANAGER / OWNER only server-side. Answers 200 with the created VendorTO, its name
// stored cleaned (see cleanVendorName).
export async function createVendor(vendorName: string): Promise<VendorTO> {
    const res = await authFetch(BASE_URL + `/vendors`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ vendorName } satisfies CreateVendorRequest),
    });
    if (res.status === 409) throw new DuplicateVendorNameError();
    if (!res.ok) throw new Error((await readServerErrorMessage(res)) ?? `HTTP ${res.status}`);
    return res.json();
}

export async function createPurchaseReport(payload: CreatePurchasePayload): Promise<SavePurchaseResponse> {
    const res = await authFetch(BASE_URL + `/create_purchase_report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function getPurchaseReport(payload: { id: number }): Promise<PurchaseTO> {
    const res = await authFetch(BASE_URL + `/get_purchase_report?id=${payload.id}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function editPurchaseReport(payload: EditPurchasePayload): Promise<SavePurchaseResponse> {
    const res = await authFetch(BASE_URL + `/edit_purchase_report`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function uploadPurchaseInvoiceImage(invoiceId: number, file: Blob): Promise<InvoiceImageMetaTO> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await authFetch(
        BASE_URL + `/purchase_invoice_image?invoiceId=${invoiceId}`,
        {
            method: "POST",
            // No Content-Type header: the browser must generate the multipart/form-data boundary
            // itself from the FormData body. Setting "Content-Type": "application/json" (or any
            // fixed value) here strips that boundary and the backend fails with an opaque 500.
            body: formData,
        },
        // Safe to retry: the endpoint is an upsert keyed by invoice id.
        { retryDelaysMs: DEFAULT_RETRY_DELAYS_MS }
    );
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

/**
 * Sends the compressed receipt photo to the AI extractor. Not retried by authFetch (POST): the
 * caller owns "Try again" so it can reuse the same blob. 422 -> ReceiptUnreadableError, any 5xx or
 * network failure -> ReceiptAiUnavailableError.
 */
export async function extractPurchaseInvoices(file: Blob, signal?: AbortSignal): Promise<ExtractInvoicesResponse> {
    const formData = new FormData();
    formData.append("file", file, "receipt.jpg");
    let res: Response;
    try {
        res = await authFetch(BASE_URL + `/purchase_invoice_extract`, { method: "POST", body: formData, signal });
    } catch (e) {
        if (signal?.aborted || (e instanceof Error && e.name === "AbortError")) throw e;
        if (e instanceof Error && e.message === "Unauthorized") throw e;
        throw new ReceiptAiUnavailableError();
    }
    if (res.status === 422) throw new ReceiptUnreadableError(await readCodeMessage(res));
    if (res.status >= 500) throw new ReceiptAiUnavailableError(await readCodeMessage(res));
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

async function readCodeMessage(res: Response): Promise<string | undefined> {
    try {
        const body = await res.json();
        return typeof body?.message === "string" ? body.message : undefined;
    } catch {
        return undefined;
    }
}

/** Best-effort memory of receipt text -> product per vendor. Upsert; 204 on success. */
export async function saveLineAliases(aliases: LineAliasRequest[]): Promise<void> {
    const res = await authFetch(BASE_URL + `/purchase_line_aliases`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(aliases),
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
}

export async function fetchPurchaseInvoiceDuplicates(q: DuplicateInvoiceQuery): Promise<DuplicateInvoiceTO[]> {
    const params = new URLSearchParams({
        branchId: q.branchId,
        vendorName: q.vendorName,
        invoiceDate: q.invoiceDate,
        total: String(q.total),
    });
    const res = await authFetch(BASE_URL + `/purchase_invoice_duplicates?${params.toString()}`, { method: "GET" });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function fetchPurchaseInvoiceImage(invoiceId: number): Promise<Blob | null> {
    const res = await authFetch(BASE_URL + `/purchase_invoice_image?invoiceId=${invoiceId}`, {
        method: "GET",
    });
    if (res.status === 404) return null; // no photo yet — not an exception
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.blob();
}

export async function deletePurchaseInvoiceImage(invoiceId: number): Promise<void> {
    const res = await authFetch(BASE_URL + `/purchase_invoice_image?invoiceId=${invoiceId}`, {
        method: "DELETE",
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
}

export async function fetchUnpaidPurchaseInvoices(branchId: string): Promise<UnpaidInvoicesResponse> {
    const res = await authFetch(BASE_URL + `/unpaid_purchase_invoices?branchId=${branchId}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function setPurchaseInvoicePaid(payload: SetPurchaseInvoicePaidPayload): Promise<void> {
    const res = await authFetch(BASE_URL + `/purchase_invoice_paid`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
}

export async function fetchLatestConsumptionReport(branchId: string): Promise<ConsumptionReportTO> {
    const res = await authFetch(BASE_URL + `/get_consumption_report?branchId=${branchId}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function fetchSpendHistory(branchId: string, vendor: string, product: string): Promise<SpendHistoryTO> {
    const params = new URLSearchParams({ branchId, vendor, product, months: "6" });
    const res = await authFetch(BASE_URL + `/get_spend_history?${params.toString()}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function fetchVendorSpend(branchIds: string): Promise<VendorSpendTO> {
    const params = new URLSearchParams({ branchId: branchIds });
    const res = await authFetch(BASE_URL + `/get_vendor_spend?${params.toString()}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function createShiftReport(payload: CreateShiftReportTO): Promise<BaseShiftResponse> {
    const res = await authFetch(BASE_URL + `/create_shift_report`, {
        method: "POST",
        body: JSON.stringify(payload),
        headers: { "Content-Type": "application/json" }
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function editShiftReport(payload: EditShiftReportTO): Promise<BaseShiftResponse> {
    const res = await authFetch(BASE_URL + `/edit_shift_report`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function getShiftReport(payload: { id: number }): Promise<ShiftReportTO> {
    const res = await authFetch(BASE_URL + `/get_shift_report?id=${payload.id}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function getVatStats(payload: VatStatePayload): Promise<VatStatsResponse> {
    const params = new URLSearchParams({
        branchId: payload.branchId,
        fromDate: payload.fromDate,
        toDate: payload.toDate
    });

    const res = await authFetch(BASE_URL + `/branch/get_vat_stats?${params}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });

    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return await res.json();
}

export async function addToBlackList(payload: { telephoneNo: string }): Promise<Response> {
    return await authFetch(BASE_URL + `/blacklist/add`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
}

export async function deleteFromBlackList(payload: { telephoneNo: string }): Promise<Response> {
    return await authFetch(BASE_URL + `/blacklist/delete`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
}

export async function getAllBannedCstmrs(): Promise<BlackListCstmr[]> {
    const res = await authFetch(BASE_URL + `/blacklist/get_all`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });

    if (!res.ok) throw new Error(`Response: ${res.status}`);

    return res.json();
}

export async function cashUpdate(payload: CashUpdateRequest): Promise<Response> {
    return await authFetch(
        BASE_URL + `/branch/cash_update`,
        {
            method: "POST",
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload),
        },
        // Retry only when the backend can dedupe the replay by key.
        payload.idempotency_key ? { retryDelaysMs: DEFAULT_RETRY_DELAYS_MS } : undefined
    );
}

export async function getBranchBalance(branchId: string): Promise<BranchBalanceResponse> {
    const res = await authFetch(BASE_URL + `/branch/get_branch_balance?branchId=${branchId}`, {
        method: "GET",
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function getBranchEvents({ branchId, page, size }: GetBranchEventsParams): Promise<GetBranchEventsResponse> {
    const params = new URLSearchParams({ branchId, page: String(page) });
    if (size !== undefined) params.append("size", String(size));

    const res = await authFetch(`${BASE_URL}/branch/get_transactions?${params}`, {
        method: "GET",
        headers: { 'Content-Type': 'application/json' }
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

// Both shift endpoints fall back to their own default window when from/to are absent, and reject
// a lone one with 400 -- so the pair is sent together, and only when the user picked it.
function appendShiftDateRange(params: URLSearchParams, range: ShiftDateRange | undefined): void {
    if (range === undefined) return;
    params.append("from", range.from);
    params.append("to", range.to);
}

export async function getMonthlyShiftReport(
    branchId: string,
    yearMonth: string,
    range?: ShiftDateRange
): Promise<MonthlyShiftReport> {
    const params = new URLSearchParams({ branchId, yearMonth });
    appendShiftDateRange(params, range);
    const res = await authFetch(BASE_URL + `/shift_monthly_report?${params}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function getStaffByBranch(branchId: string): Promise<StaffOption[]> {
    const res = await authFetch(BASE_URL + `/staff_by_branch?branchId=${branchId}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

// Staff hiring (Task 2c). See domains/management/staff/types.ts for the request/response shapes.
export async function hireStaff(request: HireStaffRequest): Promise<HiredStaffTO> {
    const res = await authFetch(BASE_URL + `/staff`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function createWorkstation(request: CreateWorkstationRequest): Promise<CreatedWorkstationTO> {
    const res = await authFetch(BASE_URL + `/staff/workstations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function getStaffAdminList(branchId?: string): Promise<StaffAdminTO[]> {
    const query = branchId !== undefined ? `?branchId=${branchId}` : '';
    const res = await authFetch(BASE_URL + `/staff${query}`, {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

// Sends the plaintext once, to be hashed, and gets nothing back -- the endpoint answers 204, so
// there is no body the password could come back in. The caller generated it and already holds it.
export async function resetStaffPassword(id: number, password: string): Promise<void> {
    const res = await authFetch(BASE_URL + `/staff/${id}/password`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
}

// Same endpoint as resetStaffPassword, but for a WORKSTATION: no body goes up, and the server's
// freshly generated 6-digit login code comes back -- the only time it is ever sent.
export async function resetWorkstationLoginCode(id: number): Promise<WorkstationLoginCodeTO> {
    const res = await authFetch(BASE_URL + `/staff/${id}/password`, {
        method: "PUT",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

// Returns the updated row so the roster can reconcile in place; refetching would fight the
// screen's branch and filter state.
export async function setStaffEnabled(id: number, enabled: boolean): Promise<StaffAdminTO> {
    const res = await authFetch(BASE_URL + `/staff/${id}/enabled`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function setStaffBranch(id: number, branchId: string): Promise<StaffAdminTO> {
    const res = await authFetch(BASE_URL + `/staff/${id}/branch`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId }),
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

// OWNER-only; returns the updated row so callers (e.g. the Account Manager roster) can reconcile
// in place, matching setStaffEnabled/setStaffBranch.
export async function updateStaffPayroll(id: number, body: UpdateStaffPayrollRequest): Promise<StaffAdminTO> {
    const res = await authFetch(BASE_URL + `/staff/${id}/payroll`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

// Sparse patch: fullName/role are gated the same as setBranch/setEnabled, pricePerHour is
// OWNER-only. Returns the updated row so callers can reconcile in place, matching
// setStaffEnabled/setStaffBranch/updateStaffPayroll.
export async function updateStaffDetails(id: number, body: UpdateStaffDetailsRequest): Promise<StaffAdminTO> {
    const res = await authFetch(BASE_URL + `/staff/${id}/details`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

// The generated file name, so the caller can name the downloaded blob without re-deriving it
// client-side. `Content-Disposition` is only readable cross-origin because SecurityConfig
// explicitly exposes it (setExposedHeaders) -- fall back to a deterministic name if that header
// is ever missing (a same-origin deploy, or a CORS regression), so the download never saves
// under a junk/UUID name.
export type SalarySlipDownload = {
    blob: Blob;
    filename: string;
};

function parseContentDispositionFilename(contentDisposition: string | null): string | null {
    if (!contentDisposition) return null;
    const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(contentDisposition);
    if (utf8Match) return decodeURIComponent(utf8Match[1]);
    const quotedMatch = /filename="([^"]+)"/i.exec(contentDisposition);
    if (quotedMatch) return quotedMatch[1];
    return null;
}

export async function getSalarySlipPreview(
    staffId: number, yearMonth: string, range?: ShiftDateRange,
): Promise<SalarySlipForm> {
    const params = new URLSearchParams({yearMonth});
    appendShiftDateRange(params, range);
    const res = await authFetch(BASE_URL + `/staff/${staffId}/salary_slip/preview?${params}`, {
        method: "GET",
        headers: {Accept: "application/json"},
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

// POST, not GET: the slip is rendered from what the owner confirmed in the popup, not from the
// database alone. Nothing is persisted by this call.
export async function downloadSalarySlip(
    staffId: number, yearMonth: string, form: SalarySlipForm,
): Promise<SalarySlipDownload> {
    const params = new URLSearchParams({yearMonth});
    const res = await authFetch(BASE_URL + `/staff/${staffId}/salary_slip?${params}`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(form),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const filename = parseContentDispositionFilename(res.headers.get("Content-Disposition"))
        ?? `Salary_Slip_${yearMonth}.pdf`;
    return {blob, filename};
}

// The caller's OWN issued slips -- the backend takes the subject from the token, so no staff id is
// ever sent. issuedAt is an ISO instant.
export type MySalarySlipTO = {
    yearMonth: string;
    issuedAt: string;
};

export async function fetchMySalarySlips(): Promise<MySalarySlipTO[]> {
    const res = await authFetch(BASE_URL + `/staff/me/salary_slips`, {
        method: "GET",
        headers: {Accept: "application/json"},
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function downloadMySalarySlip(yearMonth: string): Promise<SalarySlipDownload> {
    const params = new URLSearchParams({yearMonth});
    const res = await authFetch(BASE_URL + `/staff/me/salary_slip?${params}`, {
        method: "GET",
        headers: {Accept: "application/pdf"},
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const filename = parseContentDispositionFilename(res.headers.get("Content-Disposition"))
        ?? `Salary_Slip_${yearMonth}.pdf`;
    return {blob, filename};
}

export type ReportExportDownload = SalarySlipDownload;

// One Excel workbook, one sheet per report asked for; the server names the file.
export async function downloadReportExport(
    branchId: string, month: string, reports: ReadonlyArray<ReportExportType>,
): Promise<ReportExportDownload> {
    const params = new URLSearchParams({branchId, month});
    reports.forEach((type) => params.append("reports", type));
    const res = await authFetch(BASE_URL + "/reports/export?" + params, {method: "GET"});
    if (!res.ok) throw new Error((await readServerErrorMessage(res)) ?? `HTTP ${res.status}`);
    const blob = await res.blob();
    const filename = parseContentDispositionFilename(res.headers.get("Content-Disposition"))
        ?? reportExportFallbackFilename(month, reports);
    return {blob, filename};
}

// OWNER-only .xlsx, one sheet per table of the Analytics tab; from/to are yyyy-MM. No sections = every sheet.
export async function downloadBusinessSheet(
    from: string, to: string, sections?: ReadonlyArray<BusinessExportSection>,
): Promise<ReportExportDownload> {
    const params = new URLSearchParams({from, to});
    sections?.forEach((section) => params.append("sections", section));
    const res = await authFetch(BASE_URL + "/business-stats/export?" + params, {method: "GET"});
    if (!res.ok) throw new Error((await readServerErrorMessage(res)) ?? `HTTP ${res.status}`);
    const blob = await res.blob();
    const filename = parseContentDispositionFilename(res.headers.get("Content-Disposition"))
        ?? `IC-Pizza-Analytics-${from}-${to}.xlsx`;
    return {blob, filename};
}

// The caller's own identity. The JWT carries a branchId claim, but it is frozen at login and a
// staff member can now be moved between branches -- so the claim is only a starting value and
// this is the truth.
//
// task-spec.md Extra defect 1: AuthProvider fires this on every mount purely to refresh those
// claims, and its own catch is meant to leave the staff member signed in on any failure -- but
// authFetch's global 401 handler used to already wipe the token and redirect before that catch
// ever ran, turning a stale/racy identity check into a tripwire. skipAuthRedirectOn401 opts this
// one call out; a genuinely revoked account still signs out on its next real (non-identity) call.
export async function getCurrentStaff(): Promise<CurrentStaffTO> {
    const res = await authFetch(
        BASE_URL + `/staff/me`,
        {
            method: "GET",
            headers: { Accept: "application/json" },
        },
        { skipAuthRedirectOn401: true }
    );
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

// GET /api/staff/telegram-bot-username -- same normal staff auth as the other /api/staff calls.
// Fetched once by AccountManagerScreen on mount (not per-row) so the connect link
// (https://t.me/{botUsername}?start={token}) can be built for every row without a fetch each --
// the token itself is minted per-row, on demand, by generateTelegramConnectToken below.
export type TelegramBotUsernameResponse = {
    botUsername: string;
};

export async function fetchTelegramBotUsername(): Promise<TelegramBotUsernameResponse> {
    const res = await authFetch(BASE_URL + `/staff/telegram-bot-username`, {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

// DELETE /api/staff/{id}/telegram -- unlinks the staff member's Telegram (and drops any unused
// connect token) so the same account can be connected to a different Telegram. Returns the
// refreshed row, like setStaffEnabled.
export async function disconnectStaffTelegram(id: number): Promise<StaffAdminTO> {
    const res = await authFetch(BASE_URL + `/staff/${id}/telegram`, {
        method: "DELETE",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

// POST /api/staff/{id}/salary_slip/telegram and POST /api/staff/salary_slip/telegram -- manual
// re-delivery of salary slips. Both answer synchronously with what Telegram said, one result per
// employee, so the UI can show a success/failure popup.
export type SalarySlipResendStatus = "SENT" | "FAILED" | "NOT_LINKED" | "SKIPPED";

export type SalarySlipResendResult = {
    staffId: number;
    employeeName: string;
    status: SalarySlipResendStatus;
    message: string;
};

export async function resendSalarySlip(staffId: number, yearMonth: string): Promise<SalarySlipResendResult> {
    const params = new URLSearchParams({ yearMonth });
    const res = await authFetch(BASE_URL + `/staff/${staffId}/salary_slip/telegram?${params}`, {
        method: "POST",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function resendSalarySlips(yearMonth: string, branchId?: string): Promise<SalarySlipResendResult[]> {
    const params = new URLSearchParams({ yearMonth });
    if (branchId) params.set("branchId", branchId);
    const res = await authFetch(BASE_URL + `/staff/salary_slip/telegram?${params}`, {
        method: "POST",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

// POST /api/staff/{id}/telegram-connect-token -- mints a single-use, expiring token for the
// "/start {token}" deep link, replacing the old client-built "/start {staffId}" link (a raw,
// guessable sequential id anyone could message the public bot with to hijack another staff
// member's notification channel). This is the only endpoint that ever returns the raw token.
export type TelegramConnectTokenResponse = {
    token: string;
};

export async function generateTelegramConnectToken(staffId: number): Promise<TelegramConnectTokenResponse> {
    const res = await authFetch(BASE_URL + `/staff/${staffId}/telegram-connect-token`, {
        method: "POST",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function initiateAuth(authRequest: AuthRequest): Promise<Response> {
    return await fetch(`${BASE_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", [CLIENT_PLATFORM_HEADER]: CLIENT_PLATFORM_WEB },
        body: JSON.stringify(authRequest),
    });
}

// POST /api/auth/staff/logout -- revokes one IC Crew refresh token and, when given, removes this
// phone's device token. Idempotent and needs no access token, so it still works when the session it
// ends has already expired.
export async function logoutStaffSession(refreshToken: string, deviceToken: string | null): Promise<void> {
    const body: { refreshToken: string; deviceToken?: string } = { refreshToken };
    if (deviceToken !== null) body.deviceToken = deviceToken;
    const res = await fetch(`${BASE_URL}/auth/staff/logout`, {
        method: "POST",
        headers: { "Content-Type": "application/json", [CLIENT_PLATFORM_HEADER]: CLIENT_PLATFORM_WEB },
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
}

export type StaffDevicePlatform = "android" | "ios";
export type StaffPushProvider = "fcm" | "apns";

export type StaffDeviceTokenRequest = {
    token: string;
    platform: StaffDevicePlatform;
    provider: StaffPushProvider;
    appVersion: string;
};

// PUT /api/staff/me/device-token -- an upsert keyed by the token, so a replay cannot double-apply
// and the retry opt-in is safe.
export async function registerStaffDeviceToken(request: StaffDeviceTokenRequest): Promise<void> {
    const res = await authFetch(BASE_URL + `/staff/me/device-token`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
    }, { retryDelaysMs: DEFAULT_RETRY_DELAYS_MS });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
}

// DELETE /api/staff/me/device-token -- run on sign-out, so this phone stops getting the person's alerts.
// No sign-out redirect on a 401: sign-out is already under way.
export async function unregisterStaffDeviceToken(token: string): Promise<void> {
    const res = await authFetch(BASE_URL + `/staff/me/device-token`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
    }, { skipAuthRedirectOn401: true });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
}

export async function getAccountingReports(branchId: string): Promise<AccountingReportSummary[]> {
    const params = new URLSearchParams({ branchId });
    const res = await authFetch(BASE_URL + `/accounting/reports?${params}`, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function getAccountingReport(id: number): Promise<AccountingReportTO> {
    const res = await authFetch(BASE_URL + `/accounting/reports/${id}`, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function createAccountingReport(payload: CreateAccountingReportPayload): Promise<AccountingReportTO> {
    const res = await authFetch(BASE_URL + `/accounting/reports`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function updateAccountingReport(id: number, payload: UpdateAccountingReportPayload): Promise<AccountingReportTO> {
    const res = await authFetch(BASE_URL + `/accounting/reports/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function uploadAccountingEntryImage(entryId: number, file: Blob): Promise<EntryImageMetaTO> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await authFetch(BASE_URL + `/accounting/entry_image?entryId=${entryId}`, {
        method: "POST",
        // No Content-Type header: the browser must generate the multipart/form-data boundary
        // itself from the FormData body. Setting a fixed value here strips that boundary and the
        // backend fails with an opaque 500.
        body: formData,
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function fetchAccountingEntryImage(entryId: number): Promise<Blob | null> {
    const res = await authFetch(BASE_URL + `/accounting/entry_image?entryId=${entryId}`, {
        method: "GET",
    });
    if (res.status === 404) return null; // no photo yet — not an exception
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.blob();
}

export async function deleteAccountingEntryImage(entryId: number): Promise<void> {
    const res = await authFetch(BASE_URL + `/accounting/entry_image?entryId=${entryId}`, {
        method: "DELETE",
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
}

export async function getAccountingCategories(branchId: string, type?: AccountingType): Promise<AccountingCategoryTO[]> {
    const params = new URLSearchParams({ branchId });
    if (type !== undefined) {
        params.append("type", type);
    }
    const res = await authFetch(BASE_URL + `/accounting/categories?${params}`, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function fetchCurrentPrepPlan(branchId: string): Promise<PrepPlanResponse | null> {
    const res = await authFetch(BASE_URL + `/prep-plan/current?branch_id=${branchId}`, {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (res.status === 204) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function generatePrepPlan(payload: GeneratePrepPlanRequest): Promise<PrepPlanResponse> {
    const res = await authFetch(BASE_URL + `/prep-plan/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

/**
 * How long delivery was unavailable per branch over a period, and why (Statistics ->
 * Performance). Branch ids are joined into the SINGLE `branchId` query param, the same
 * shape `fetchStatistics` uses — the backend param is a List<UUID> and Spring binds a
 * comma-joined value.
 */
export async function fetchDeliveryAvailabilityStats(
    startDate: string,
    finishDate: string,
    joinedBranchIds: string
): Promise<DeliveryAvailabilityStats> {
    const res = await authFetch(
        BASE_URL + `/management/delivery/availability-stats?start_date=${startDate}` +
        `&finish_date=${finishDate}&branchId=${joinedBranchIds}`,
        { method: "GET", headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

/**
 * Dough used per type per business day (Statistics -> Consumption). Its own endpoint so every
 * role that opens Statistics can read it: /api/get_statistics, which used to carry it as
 * `doughUsageTOS`, is MANAGER-and-up. The window is the trailing ten closed business days whatever
 * the dates sent; the dates are required by the endpoint for parity with get_statistics.
 */
export async function fetchDoughUsage(
    startDate: string,
    finishDate: string,
    joinedBranchIds: string
): Promise<DoughUsageTO[]> {
    const res = await authFetch(
        BASE_URL + `/stats/dough-usage?start_date=${startDate}` +
        `&finish_date=${finishDate}&branchId=${joinedBranchIds}`,
        { method: "GET", headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

/**
 * The Performance dashboard (Statistics -> Performance): headline metrics for the period and the
 * compare period, chain total and per branch. The compare dates are the ones the "Compare to"
 * control resolves to, the same pair get_statistics is sent.
 */
export async function fetchDashboardStats(
    query: DashboardQuery,
    joinedBranchIds: string
): Promise<DashboardResponse> {
    const res = await authFetch(
        BASE_URL + `/stats/dashboard?start_date=${query.startDate}&finish_date=${query.finishDate}` +
        `&branchId=${joinedBranchIds}` +
        `&compare_start_date=${query.compareStartDate}&compare_finish_date=${query.compareFinishDate}`,
        { method: "GET", headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`Failed to load the dashboard: HTTP ${res.status}`);
    return res.json();
}

/**
 * Delivered total AND delivered count per weekday/hour cell (Statistics -> Delivery).
 *
 * `from`/`to` rather than `start_date`/`finish_date`: this endpoint is named after the dispatcher
 * side of delivery, not after the statistics page's fetch shape. Branch ids are still the single
 * comma-joined `branchId` param every other multi-branch call on this page sends.
 */
export async function fetchDeliveryHourlyStats(
    from: string,
    to: string,
    joinedBranchIds: string
): Promise<DeliveryHourBucket[]> {
    const res = await authFetch(
        BASE_URL + `/management/delivery/stats/hourly?from=${from}&to=${to}&branchId=${joinedBranchIds}`,
        { method: "GET", headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

/**
 * Quoted versus actual delivery timings over a window, split KITCHEN / ROAD / TOTAL
 * (Statistics -> Delivery).
 *
 * **Sends no `branchId` at all, on purpose.** The parameter is optional on this endpoint and
 * omitting it reads the whole chain, which is the meaningful default here for two reasons the
 * backend states: the road half of every quote comes from one router and one speed constant
 * shared by every branch, so "is our drive estimate wrong" is a chain-wide question; and an
 * unscoped read is the only one that can see the pre-2025-10-11 orders whose `branch_id` is NULL,
 * which `branch_id IN (...)` can never match. The card says so in its header rather than letting a
 * manager assume the branch filter above it applied.
 */
export async function fetchDeliveryEstimateAccuracy(
    startDate: string,
    finishDate: string
): Promise<DeliveryEstimateAccuracy> {
    const res = await authFetch(
        BASE_URL + `/management/delivery/stats/estimate-accuracy?start_date=${startDate}` +
        `&finish_date=${finishDate}`,
        { method: "GET", headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

/**
 * How often the assignment engine passed a rider over, per reason, over a window
 * (Statistics -> Delivery).
 *
 * Chain-wide for the same reason as `fetchDeliveryEstimateAccuracy`: the staffing question is
 * chain-wide before it is per-branch, and an unscoped read is the only one that can see a skip
 * recorded against an order with no branch.
 */
export async function fetchDeliverySkipReasonStats(
    startDate: string,
    finishDate: string
): Promise<DeliverySkipReasonStats> {
    const res = await authFetch(
        BASE_URL + `/management/delivery/stats/skip-reasons?start_date=${startDate}` +
        `&finish_date=${finishDate}`,
        { method: "GET", headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

/**
 * Delivered in-house orders per hexagon of a fixed grid over Bahrain, with each cell's revenue,
 * timings and late share (Statistics -> Delivery).
 *
 * `joinedBranchIds` follows `fetchDeliveryEstimateAccuracy`'s rule rather than the hourly call's:
 * omitted (or empty) means the whole chain, so the map can be read against the estimate-accuracy
 * card beside it, which is fetched unscoped. An empty string is treated as omitted: an empty
 * selection has no branch to scope to, and a bare `branchId=` would leave its meaning to the
 * server's binder.
 */
export async function fetchDeliveryZoneStats(
    startDate: string,
    finishDate: string,
    cellMeters: DeliveryZoneCellMeters,
    joinedBranchIds?: string
): Promise<DeliveryZoneStats> {
    const branchParam = joinedBranchIds ? `&branchId=${joinedBranchIds}` : "";
    const res = await authFetch(
        BASE_URL + `/management/delivery/stats/zones?start_date=${startDate}` +
        `&finish_date=${finishDate}&cellMeters=${cellMeters}${branchParam}`,
        { method: "GET", headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

// ---------------------------------------------------------------------------------------------
// Delivery metrics (Statistics -> Delivery): time to a courier, quality, lost demand and courier
// productivity. Every one is read chain-wide — no `branchId` — for the reason
// `fetchDeliveryEstimateAccuracy` gives, so these cards reconcile with the ones beside them.
// ---------------------------------------------------------------------------------------------

async function fetchDeliveryWindowStats<T>(
    path: string,
    startDate: string,
    finishDate: string,
    extraQuery = ""
): Promise<T> {
    const res = await authFetch(
        BASE_URL + `/management/delivery/stats/${path}?start_date=${startDate}` +
        `&finish_date=${finishDate}${extraQuery}`,
        { method: "GET", headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

/** Ready -> assigned and first offer -> assigned, per delivered part (M1). */
export async function fetchTimeToCourierStats(
    startDate: string,
    finishDate: string
): Promise<TimeToCourierStats> {
    return fetchDeliveryWindowStats<TimeToCourierStats>("time-to-courier", startDate, finishDate);
}

/** Lateness against the promise, freshness, waits, cancellations and returns (M2 + M4). */
export async function fetchDeliveryQualityStats(
    startDate: string,
    finishDate: string
): Promise<DeliveryQualityStats> {
    return fetchDeliveryWindowStats<DeliveryQualityStats>("quality", startDate, finishDate);
}

/** Refused delivery checks, Keeta chosen instead, and abandoned unpaid delivery orders (M3). */
export async function fetchLostDemandStats(
    startDate: string,
    finishDate: string
): Promise<LostDemandStats> {
    return fetchDeliveryWindowStats<LostDemandStats>("lost-demand", startDate, finishDate);
}

/**
 * Where customers were turned away, on the same hexagon grid as `fetchDeliveryZoneStats` — a
 * separate list, because those cells mostly lie where nothing was delivered (M3 per hexagon).
 */
export async function fetchLostDemandZoneStats(
    startDate: string,
    finishDate: string,
    cellMeters: DeliveryZoneCellMeters
): Promise<LostDemandZoneStats> {
    return fetchDeliveryWindowStats<LostDemandZoneStats>(
        "lost-demand/zones", startDate, finishDate, `&cellMeters=${cellMeters}`
    );
}

/** On-shift time split and GPS km per courier (M5). Couriers have no branch, so there is no filter. */
export async function fetchCourierProductivity(
    startDate: string,
    finishDate: string
): Promise<CourierProductivity> {
    return fetchDeliveryWindowStats<CourierProductivity>("courier-productivity", startDate, finishDate);
}

// ---------------------------------------------------------------------------------------------
// Delivery zones (Config -> Schedule). A zone decides where the restaurant will deliver, and
// DeliveryZoneService fails CLOSED — a polygon it cannot parse covers nothing — so whoever can
// write one can also switch a branch's delivery off. Validate before calling any of these.
// ---------------------------------------------------------------------------------------------

/** One branch's zones, active and inactive alike: hiding an inactive one would make it unswitchable. */
export async function fetchDeliveryZones(branchId: string): Promise<DeliveryZone[]> {
    const res = await authFetch(
        BASE_URL + `/management/delivery/zones?branchId=${encodeURIComponent(branchId)}`,
        { method: "GET", headers: { Accept: "application/json" } }
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function createDeliveryZone(body: SaveDeliveryZone): Promise<DeliveryZone> {
    const res = await authFetch(BASE_URL + `/management/delivery/zones`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

/** Full replace, never a patch: half a ring is not a smaller area, it is a broken one. */
export async function updateDeliveryZone(zoneId: string, body: SaveDeliveryZone): Promise<DeliveryZone> {
    const res = await authFetch(BASE_URL + `/management/delivery/zones/${zoneId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function deleteDeliveryZone(zoneId: string): Promise<void> {
    const res = await authFetch(BASE_URL + `/management/delivery/zones/${zoneId}`, { method: "DELETE" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

export async function getDoughInventory(branchId: string): Promise<DoughStatus> {
    const res = await authFetch(BASE_URL + `/branches/${branchId}/dough-inventory`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function putDoughInventory(branchId: string, body: DoughInventory): Promise<DoughStatus> {
    const res = await authFetch(BASE_URL + `/branches/${branchId}/dough-inventory`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function putDoughAvailability(
    branchId: string,
    availability: DoughAvailabilityFlags,
): Promise<DoughStatus> {
    const res = await authFetch(BASE_URL + `/branches/${branchId}/dough-availability`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(availability),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

// ── Task board ─────────────────────────────────────────────────────────────────
// Types co-located in domains/management/tasks/types.ts per the domain-first pattern
// used by dough/types.ts, purchases/types.ts, shift/types.ts.

export async function fetchTaskBoard(assigneeId?: number): Promise<TaskCard[]> {
    const query = assigneeId !== undefined ? `?assigneeId=${assigneeId}` : '';
    const res = await authFetch(BASE_URL + '/tasks' + query, {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function createTaskCard(payload: CreateTaskCardPayload): Promise<TaskCard> {
    const res = await authFetch(BASE_URL + '/tasks', {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function editTaskCard(id: number, payload: EditTaskCardPayload): Promise<TaskCard> {
    const res = await authFetch(BASE_URL + '/tasks/' + id, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function changeTaskCardPriority(id: number, payload: ChangeTaskCardPriorityPayload): Promise<TaskCard> {
    const res = await authFetch(BASE_URL + '/tasks/' + id + '/priority', {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function deleteTaskCard(id: number): Promise<void> {
    const res = await authFetch(BASE_URL + '/tasks/' + id, {
        method: "DELETE",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

// The resolved TaskCard is intentionally not used to patch local state by callers — the move
// endpoint returns only the moved card, not its renumbered siblings, so it exists here purely
// to signal success/failure; the caller (useTaskBoard.moveCard) refetches the full board instead.
export async function moveTaskCard(id: number, payload: MoveTaskCardPayload): Promise<TaskCard> {
    const res = await authFetch(BASE_URL + '/tasks/' + id + '/move', {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function fetchBoardOwners(): Promise<BoardOwner[]> {
    const res = await authFetch(BASE_URL + '/board_owners', {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function uploadTaskCardImage(id: number, file: Blob): Promise<TaskCardImageMetaTO> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await authFetch(BASE_URL + `/tasks/${id}/image`, {
        method: "POST",
        // No Content-Type header: the browser must generate the multipart/form-data boundary
        // itself from the FormData body. Setting a fixed value here strips that boundary and the
        // backend fails with an opaque 500.
        body: formData,
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function fetchTaskCardImage(id: number): Promise<Blob | null> {
    const res = await authFetch(BASE_URL + `/tasks/${id}/image`, {
        method: "GET",
    });
    if (res.status === 404) return null; // no photo yet — not an exception
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.blob();
}

export async function deleteTaskCardImage(id: number): Promise<void> {
    const res = await authFetch(BASE_URL + `/tasks/${id}/image`, {
        method: "DELETE",
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
}

export async function uploadTaskCardAttachment(cardId: number, file: File): Promise<TaskCardAttachmentMeta> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await authFetch(BASE_URL + `/tasks/${cardId}/attachments`, {
        method: "POST",
        // No Content-Type header: same reasoning as uploadTaskCardImage above — the browser must
        // generate the multipart/form-data boundary itself from the FormData body.
        body: formData,
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function fetchTaskCardAttachments(cardId: number): Promise<TaskCardAttachmentMeta[]> {
    const res = await authFetch(BASE_URL + `/tasks/${cardId}/attachments`, {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

// Fetches the raw bytes and drives a browser download from them, rather than returning the blob
// for the caller to handle — every caller in this codebase wants the same "save this file" result,
// so the object-URL/temporary-<a>/revoke dance lives once here instead of once per call site.
export async function downloadTaskCardAttachment(cardId: number, attachmentId: number, filename: string): Promise<void> {
    const res = await authFetch(BASE_URL + `/tasks/${cardId}/attachments/${attachmentId}`, {
        method: "GET",
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    const blob = await res.blob();
    if (isCrewShell()) {
        await openFileInCrewShell(blob, filename);
        return;
    }
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
}

export async function deleteTaskCardAttachment(cardId: number, attachmentId: number): Promise<void> {
    const res = await authFetch(BASE_URL + `/tasks/${cardId}/attachments/${attachmentId}`, {
        method: "DELETE",
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
}

// ── Working Hours ─────────────────────────────────────────────────────────────
// Types co-located with their API handlers per architecture rules (§5.6).

export type TimeRange = [string, string]; // ["HH:mm", "HH:mm"]
export type DaySchedule = { isOpen: boolean; shifts: TimeRange[] };

export type WorkingHoursSchedule = Record<
    "Sunday" | "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday",
    DaySchedule
>;

export type WorkingHoursResponse = {
    branchId: string;
    schedule: WorkingHoursSchedule;
    updatedAt: string;
};

export type WorkingHoursRequest = {
    branchId: string;
    schedule: WorkingHoursSchedule;
};

export async function getWorkingHours(branchId: string): Promise<WorkingHoursResponse | null> {
    const res = await authFetch(BASE_URL + "/branch/working_hours?branchId=" + branchId, {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (res.status === 204) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function putWorkingHours(payload: WorkingHoursRequest): Promise<WorkingHoursResponse> {
    const res = await authFetch(BASE_URL + "/branch/working_hours", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

// --- Business Stats -----------------------------------------------------------------------
// Every path here is OWNER-only server-side; the UI gate mirrors it but does not replace it.

export async function getBusinessCategories(): Promise<CategoryClassification[]> {
    const res = await authFetch(BASE_URL + `/business-stats/categories`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });

    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return await res.json();
}

export async function updateCategoryClassification(
    id: number,
    payload: UpdateCategoryClassification
): Promise<CategoryClassification> {
    const res = await authFetch(BASE_URL + `/business-stats/categories/${id}/classification`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });

    if (!res.ok) throw await saveRequestError(res);
    return await res.json();
}

export async function getBusinessStats(from: string, to: string): Promise<BusinessStatsResponse> {
    const params = new URLSearchParams({ from, to });

    const res = await authFetch(BASE_URL + `/business-stats?${params}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });

    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return await res.json();
}

/** The Business overview: orders, revenue and spoilage per branch per month. OWNER only. */
export async function getBusinessBranchMonths(from: string, to: string): Promise<BranchMonthsResponse> {
    const params = new URLSearchParams({ from, to });

    const res = await authFetch(BASE_URL + `/business-stats/branches?${params}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });

    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return await res.json();
}

/** Every info notice an owner has hidden for all owners. OWNER only. */
export async function getNoticeDismissals(): Promise<NoticeDismissal[]> {
    const res = await authFetch(BASE_URL + `/business-stats/notice-dismissals`, {
        method: "GET",
        headers: { Accept: "application/json" }
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return await res.json();
}

/** Hides one notice for all owners until its number rises above `count`. */
export async function dismissNotice(key: string, count: number): Promise<void> {
    const res = await authFetch(BASE_URL + `/business-stats/notice-dismissals/${encodeURIComponent(key)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count }),
    });
    if (!res.ok) throw new Error((await readServerErrorMessage(res)) ?? `HTTP ${res.status}`);
}

/** Shows a hidden notice again, for all owners. */
export async function undismissNotice(key: string): Promise<void> {
    const res = await authFetch(BASE_URL + `/business-stats/notice-dismissals/${encodeURIComponent(key)}`, {
        method: "DELETE",
    });
    if (!res.ok) throw new Error((await readServerErrorMessage(res)) ?? `HTTP ${res.status}`);
}

// A 409 gets its own type so the caller can tell "your copy was stale, the latest is loaded" from
// a refused value; a 400 carries the server's reason (a negative fee, fractional orders).
async function channelOverrideError(res: Response): Promise<Error> {
    if (res.status === 409) return new ChannelRowConflictError();
    return saveRequestError(res);
}

// Answers with the whole month rather than the one row: the totals and the fee warning change with
// every edit, and the month carries the post-save versions the next edit has to send.
export async function patchChannelOverride(payload: ChannelOverridePatch): Promise<ChannelPerformanceMonth> {
    const res = await authFetch(BASE_URL + `/business-stats/channels`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload)
    });

    if (!res.ok) throw await channelOverrideError(res);
    return await res.json();
}

export async function getMenuCostCards(): Promise<MenuCostCardsResponse> {
    const res = await authFetch(BASE_URL + `/business-stats/cost-cards`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });

    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return await res.json();
}

export async function getComponentCosts(): Promise<ComponentCost[]> {
    const res = await authFetch(BASE_URL + `/business-stats/components`, {
        method: "GET",
        headers: { "Content-Type": "application/json" }
    });

    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return await res.json();
}

export async function updateComponentCost(
    id: number,
    payload: UpdateComponentCost
): Promise<ComponentCost> {
    const res = await authFetch(BASE_URL + `/business-stats/components/${id}/cost`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    });

    if (!res.ok) throw await saveRequestError(res);
    return await res.json();
}

export type DeliveryEnabledResponse = {
    branchId: string;
    deliveryEnabled: boolean;
};

/**
 * Per-branch delivery switch (gap G2 in DELIVERY_TODO.md).
 *
 * Distinct from `Branch.isActive`, which closes the branch entirely: this turns delivery off for
 * one kitchen while it keeps taking pickup orders — the availability gate reads it, so a customer
 * pinning an address near this branch is told delivery is unavailable rather than being routed to
 * a kitchen that cannot serve them.
 */
export async function putDeliveryEnabled(
    branchId: string,
    deliveryEnabled: boolean
): Promise<DeliveryEnabledResponse> {
    const res = await authFetch(BASE_URL + "/branch/update_delivery_enabled", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId, deliveryEnabled }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export type DoughWidgetEnabledResponse = {
    branchId: string;
    doughWidgetEnabled: boolean;
};

/**
 * Per-branch switch for the dough count shown on the Dough station of the kitchen tablets.
 */
export async function putDoughWidgetEnabled(
    branchId: string,
    doughWidgetEnabled: boolean
): Promise<DoughWidgetEnabledResponse> {
    const res = await authFetch(BASE_URL + "/branch/update_dough_widget_enabled", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId, doughWidgetEnabled }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export type StationsEnabledResponse = {
    branchId: string;
    stationsEnabled: boolean;
};

/**
 * Per-branch switch for the kitchen station screens on the kitchen tablets.
 */
export async function putStationsEnabled(
    branchId: string,
    stationsEnabled: boolean
): Promise<StationsEnabledResponse> {
    const res = await authFetch(BASE_URL + "/branch/update_stations_enabled", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId, stationsEnabled }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

// ---------------------------------------------------------------------------------------------
// Branch photos (/api/branches/{branchId}/photos): the pictures customers see for a branch. The
// files live in the media storage; the backend keeps their order. A 4xx reason is written for people
// and is shown as it is; a 5xx message is an exception's own text and is replaced.
// ---------------------------------------------------------------------------------------------

/** Mirrors BranchPhotoTO: `url` is the photo's address on the media CDN. */
export type BranchPhotoTO = {
    id: number;
    url: string;
};

async function branchPhotoRequestError(res: Response): Promise<Error> {
    if (res.status >= 500) return new Error("the server had a problem — try again in a minute");
    if (res.status === 403) return new Error("you don't have permission to change this branch's photos");
    return new Error((await readServerErrorMessage(res)) ?? `the server refused it (error ${res.status})`);
}

function branchPhotosUrl(branchId: string): string {
    return BASE_URL + `/branches/${encodeURIComponent(branchId)}/photos`;
}

export async function fetchBranchPhotos(branchId: string): Promise<BranchPhotoTO[]> {
    const res = await authFetch(branchPhotosUrl(branchId), {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw await branchPhotoRequestError(res);
    return res.json();
}

/** Adds the photo after the branch's last one. Not retried: a repeat would add it twice. */
export async function uploadBranchPhoto(branchId: string, file: Blob): Promise<BranchPhotoTO> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await authFetch(branchPhotosUrl(branchId), {
        method: "POST",
        // No Content-Type header: the browser must generate the multipart/form-data boundary
        // itself from the FormData body.
        body: formData,
    });
    if (!res.ok) throw await branchPhotoRequestError(res);
    return res.json();
}

export async function deleteBranchPhoto(branchId: string, photoId: number): Promise<void> {
    const res = await authFetch(branchPhotosUrl(branchId) + `/${photoId}`, { method: "DELETE" });
    if (!res.ok) throw await branchPhotoRequestError(res);
}

/** `photoIds` must list every photo of the branch once, in the order to show them. */
export async function reorderBranchPhotos(branchId: string, photoIds: number[]): Promise<BranchPhotoTO[]> {
    const res = await authFetch(branchPhotosUrl(branchId) + "/order", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ photoIds }),
    });
    if (!res.ok) throw await branchPhotoRequestError(res);
    return res.json();
}

// ---------------------------------------------------------------------------------------------
// Staff discipline (/api/discipline/**). Server 400/403/404/409 reasons are human text and are
// shown as they are; a 5xx message is an exception's own text and is replaced.
// ---------------------------------------------------------------------------------------------

export type PdfDownload = SalarySlipDownload;

async function disciplineRequestError(res: Response): Promise<Error> {
    if (res.status >= 500) return new Error("the server had a problem — try again in a minute");
    return new Error((await readServerErrorMessage(res)) ?? `the server refused it (error ${res.status})`);
}

async function disciplineGet<T>(path: string): Promise<T> {
    const res = await authFetch(BASE_URL + `/discipline${path}`, {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw await disciplineRequestError(res);
    return await res.json();
}

async function disciplineSend<T>(method: "POST" | "PUT", path: string, body?: unknown): Promise<T> {
    const res = await authFetch(BASE_URL + `/discipline${path}`, {
        method,
        headers: body === undefined
            ? { Accept: "application/json" }
            : { "Content-Type": "application/json", Accept: "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw await disciplineRequestError(res);
    return await res.json();
}

async function disciplinePdf(path: string, fallbackFilename: string): Promise<PdfDownload> {
    const res = await authFetch(BASE_URL + `/discipline${path}`, {
        method: "GET",
        headers: { Accept: "application/pdf" },
    });
    if (!res.ok) throw await disciplineRequestError(res);
    const blob = await res.blob();
    const filename = parseContentDispositionFilename(res.headers.get("Content-Disposition")) ?? fallbackFilename;
    return { blob, filename };
}

export async function fetchDisciplineCatalog(): Promise<CatalogCategoryTO[]> {
    return disciplineGet("/catalog");
}

export async function fetchRosterScores(branchId: string): Promise<RosterScoreTO[]> {
    return disciplineGet(`/roster-scores?${new URLSearchParams({ branchId })}`);
}

export async function fetchStaffDiscipline(staffId: number): Promise<StaffDisciplineTO> {
    return disciplineGet(`/staff/${staffId}`);
}

export async function fetchMyDiscipline(): Promise<StaffDisciplineTO> {
    return disciplineGet("/me");
}

export async function fetchMyMonthHours(): Promise<MyMonthHoursTO> {
    return disciplineGet("/me/hours-this-month");
}

// COOK-only own-rows shift endpoints.
export async function getMyShiftReports(): Promise<MyShiftReportSummaryTO[]> {
    const res = await authFetch(BASE_URL + `/shifts/me/reports`, {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function ensureMyCurrentShiftReport(): Promise<MyShiftReportTO> {
    const res = await authFetch(BASE_URL + `/shifts/me/reports/current`, {
        method: "POST",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function getMyShiftReport(id: number): Promise<MyShiftReportTO> {
    const res = await authFetch(BASE_URL + `/shifts/me/reports/${id}`, {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function saveMyShiftReport(id: number, payload: SaveMyShiftsRequest): Promise<MyShiftReportTO> {
    const res = await authFetch(BASE_URL + `/shifts/me/reports/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Response: ${res.status}`);
    return res.json();
}

export async function previewViolation(staffId: number, request: IssueViolationRequest): Promise<IssuePreviewTO> {
    return disciplineSend("POST", `/staff/${staffId}/violations/preview`, request);
}

export async function issueViolation(staffId: number, request: IssueViolationRequest): Promise<ViolationTO> {
    return disciplineSend("POST", `/staff/${staffId}/violations`, request);
}

export async function uploadViolationPhoto(violationId: number, file: Blob): Promise<ViolationPhotoMetaTO> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await authFetch(BASE_URL + `/discipline/violations/${violationId}/photo`, {
        method: "POST",
        // No Content-Type header: the browser must generate the multipart boundary itself.
        body: formData,
    });
    if (!res.ok) throw await disciplineRequestError(res);
    return await res.json();
}

export async function fetchViolationPhoto(violationId: number): Promise<Blob | null> {
    const res = await authFetch(BASE_URL + `/discipline/violations/${violationId}/photo`, { method: "GET" });
    if (res.status === 404) return null; // no photo yet — not an exception
    if (!res.ok) throw await disciplineRequestError(res);
    return res.blob();
}

export async function submitExplanation(violationId: number, request: ExplanationRequest): Promise<ViolationTO> {
    return disciplineSend("POST", `/me/violations/${violationId}/explanation`, request);
}

export async function disputeViolation(violationId: number, request: DisputeRequest): Promise<ViolationTO> {
    return disciplineSend("POST", `/me/violations/${violationId}/dispute`, request);
}

export async function confirmViolation(violationId: number): Promise<ViolationTO> {
    return disciplineSend("POST", `/violations/${violationId}/confirm`);
}

export async function cancelViolation(violationId: number, request: CancelViolationRequest): Promise<ViolationTO> {
    return disciplineSend("POST", `/violations/${violationId}/cancel`, request);
}

export async function rejectDispute(violationId: number, request: RejectDisputeRequest): Promise<ViolationTO> {
    return disciplineSend("POST", `/violations/${violationId}/dispute/reject`, request);
}

export async function downloadDisciplinaryDocument(actionId: number): Promise<PdfDownload> {
    return disciplinePdf(`/actions/${actionId}/document`, `Disciplinary_Document_${actionId}.pdf`);
}

export async function markActionSigned(actionId: number): Promise<DisciplinaryActionTO> {
    return disciplineSend("POST", `/actions/${actionId}/sign`);
}

export async function recordRefusal(actionId: number, request: RefusalActRequest): Promise<DisciplinaryActionTO> {
    return disciplineSend("POST", `/actions/${actionId}/refusal`, request);
}

export async function downloadRefusalAct(actionId: number): Promise<PdfDownload> {
    return disciplinePdf(`/actions/${actionId}/refusal-act`, `Refusal_Act_${actionId}.pdf`);
}

export async function createCatalogEntry(request: CreateCatalogEntryRequest): Promise<CatalogItemTO> {
    return disciplineSend("POST", "/catalog/entries", request);
}

export async function updateCatalogEntry(id: number, request: UpdateCatalogEntryRequest): Promise<CatalogItemTO> {
    return disciplineSend("PUT", `/catalog/entries/${id}`, request);
}

export async function fetchDisciplineSettings(): Promise<DisciplineSettingsTO> {
    return disciplineGet("/settings");
}

export async function updateDisciplineSettings(request: UpdateDisciplineSettingsRequest): Promise<DisciplineSettingsTO> {
    return disciplineSend("PUT", "/settings", request);
}

export async function fetchPayrollSettings(): Promise<PayrollSettingsTO> {
    const res = await authFetch(BASE_URL + "/payroll/settings", {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw await disciplineRequestError(res);
    return await res.json();
}

// ── Write-offs ─────────────────────────────────────────────────────────────────
// Types co-located in domains/management/writeoffs/types.ts per the domain-first pattern.

export async function fetchWriteOffPicker(): Promise<WriteOffPickerTO> {
    const res = await authFetch(BASE_URL + "/write-offs/picker", {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function fetchMyWriteOffSummary(): Promise<WriteOffMySummaryTO> {
    const res = await authFetch(BASE_URL + "/write-offs/me/summary", {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function fetchWriteOffMonths(branchId: string): Promise<WriteOffMonthsTO> {
    const params = new URLSearchParams({ branchId });
    const res = await authFetch(BASE_URL + "/write-offs/months?" + params.toString(), {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function createWriteOffReport(branchId: string): Promise<WriteOffReportCardTO> {
    const res = await authFetch(BASE_URL + "/write-offs/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ branchId }),
    });
    if (!res.ok) throw await saveRequestError(res);
    return res.json();
}

/** An OWNER may delete any report; MANAGER only an empty one (409 for one that holds entries). */
export async function deleteWriteOffReport(reportId: number): Promise<void> {
    const res = await authFetch(BASE_URL + "/write-offs/reports/" + reportId, { method: "DELETE" });
    if (!res.ok) throw await saveRequestError(res);
}

export async function fetchWriteOffReportEntries(
    branchId: string, report: WriteOffReportRef, query: WriteOffEntriesQuery,
): Promise<WriteOffReportEntriesTO> {
    const params = new URLSearchParams({
        // A report id already names its branch.
        ...(typeof report === "number" ? { reportId: String(report) } : { branchId, month: report }),
        page: String(query.page),
        size: String(query.size),
    });
    if (query.sort !== null) {
        params.set("sort", query.sort.column);
        params.set("dir", query.sort.dir);
    }
    // Repeated, never comma-joined: a typed name may hold a comma.
    query.inputers.forEach(key => params.append("inputers", key));
    query.reasons.forEach(reason => params.append("reasons", reason));
    if (query.item.trim() !== "") params.set("item", query.item.trim());
    const res = await authFetch(BASE_URL + "/write-offs/report/entries?" + params.toString(), {
        method: "GET",
        headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

// No retry options: there is no idempotency key, so a retried POST could record the write-off twice.
export async function createWriteOff(request: CreateWriteOffRequest): Promise<WriteOffTO> {
    const res = await authFetch(BASE_URL + "/write-offs", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(request),
    });
    if (!res.ok) throw await saveRequestError(res);
    return res.json();
}

export async function deleteWriteOff(id: number): Promise<void> {
    const res = await authFetch(BASE_URL + "/write-offs/" + id, {
        method: "DELETE",
    });
    if (!res.ok) throw await saveRequestError(res);
}

export async function updatePayrollSettings(request: UpdatePayrollSettingsRequest): Promise<PayrollSettingsTO> {
    const res = await authFetch(BASE_URL + "/payroll/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(request),
    });
    if (!res.ok) throw await disciplineRequestError(res);
    return await res.json();
}
