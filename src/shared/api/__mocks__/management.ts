import type { PayrollSettingsTO, UpdatePayrollSettingsRequest } from '../../../domains/management/config/types';
import type { SalarySlipForm } from '../../../domains/management/shift/types';
import { jest } from "@jest/globals";
import type {
    CreateProductRequest,
    IBranch,
    IManagementResponse,
    IUser,
    ProductTO,
    ReportTO,
    UpdateProductSettingsRequest
} from "../../../domains/management/inventory/types";
import type { ConsumptionReportTO, SpendHistoryTO, VendorSpendTO } from "../../../domains/management/consumption/types";
import type { BlackListCstmr } from "../../../domains/management/blacklist/types";
import type {
    BasePurchaseResponse,
    CreatePurchasePayload,
    EditPurchasePayload,
    InvoiceImageMetaTO,
    PurchaseTO,
    SavePurchaseResponse,
    DuplicateInvoiceQuery,
    DuplicateInvoiceTO,
    ExtractInvoicesResponse,
    LineAliasRequest,
    SetPurchaseInvoicePaidPayload,
    UnpaidInvoicesResponse,
    VendorTO
} from "../../../domains/management/purchases/types";
import type {
    WorkingHoursResponse, WorkingHoursRequest, SalarySlipDownload, MySalarySlipTO, DeliveryEnabledResponse, DoughWidgetEnabledResponse, StationsEnabledResponse, PdfDownload, ReportExportDownload, BranchPhotoTO
} from '../management';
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
} from '../../../domains/management/discipline/types';
import type { AuthRequest } from '../../../domains/auth/types';
import type { GeneratePrepPlanRequest, PrepPlanResponse } from '../../../domains/management/prep-plan/types';
import type { VatStatePayload, DashboardQuery, DashboardResponse, BranchMonthsResponse, BusinessStatsResponse, CategoryClassification, ChannelOverridePatch, ChannelPerformanceMonth, ComponentCost, MenuCostCardsResponse, NoticeDismissal, UpdateCategoryClassification, UpdateComponentCost, DeliveryAvailabilityStats, DeliveryEstimateAccuracy, DeliveryHourBucket, DeliverySkipReasonStats, DoughUsageTO, DeliveryZoneCellMeters, DeliveryZoneStats, CourierProductivity, DeliveryQualityStats, LostDemandStats, LostDemandZoneStats, TimeToCourierStats, ReportExportType, BusinessExportSection } from '../../../domains/management/statistics/types';
import type { DeliveryZone, SaveDeliveryZone } from '../../../domains/management/config/types';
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
    StaffOption
} from '../../../domains/management/shift/types';
import type { GetBranchEventsParams, GetBranchEventsResponse } from '../../../domains/management/cash-register/types';
import type { DoughStatus, DoughAvailabilityFlags } from '../../../domains/management/dough/types';
import type {
    BoardOwner,
    ChangeTaskCardPriorityPayload,
    CreateTaskCardPayload,
    EditTaskCardPayload,
    MoveTaskCardPayload,
    TaskCard,
    TaskCardAttachmentMeta,
    TaskCardImageMetaTO
} from '../../../domains/management/tasks/types';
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
} from '../../../domains/management/staff/types';
import type { TelegramBotUsernameResponse, TelegramConnectTokenResponse } from '../management';
import type {
    AccountingCategoryTO,
    AccountingReportSummary,
    AccountingReportTO,
    AccountingType,
    CreateAccountingReportPayload,
    EntryImageMetaTO,
    UpdateAccountingReportPayload
} from '../../../domains/management/accounting/types';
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
} from '../../../domains/management/writeoffs/types';

// Manual mock for shared/api/management.ts.
// jest.fn() is at module level here — no jest.mock() factory restrictions apply.

// Staff login (AuthPage).
export const initiateAuth = jest.fn<Promise<Response>, [AuthRequest]>();

export const fetchAllBranches = jest.fn<Promise<IBranch[]>, []>();
export const fetchAccessibleBranches = jest.fn<Promise<IBranch[]>, [boolean]>();
export const getBranchInfo = jest.fn<Promise<IBranch>, [string]>();

export const getAllBannedCstmrs = jest.fn<Promise<BlackListCstmr[]>, []>();

export const getWorkingHours = jest.fn<Promise<WorkingHoursResponse | null>, [string]>();
export const putWorkingHours = jest.fn<Promise<WorkingHoursResponse>, [WorkingHoursRequest]>();
export const putDeliveryEnabled = jest.fn<Promise<DeliveryEnabledResponse>, [string, boolean]>();
export const putDoughWidgetEnabled = jest.fn<Promise<DoughWidgetEnabledResponse>, [string, boolean]>();
export const putStationsEnabled = jest.fn<Promise<StationsEnabledResponse>, [string, boolean]>();

// Branch photos (Config -> Photos tab).
export const fetchBranchPhotos = jest.fn<Promise<BranchPhotoTO[]>, [string]>();
export const uploadBranchPhoto = jest.fn<Promise<BranchPhotoTO>, [string, Blob]>();
export const deleteBranchPhoto = jest.fn<Promise<void>, [string, number]>();
export const reorderBranchPhotos = jest.fn<Promise<BranchPhotoTO[]>, [string, number[]]>();

// Purchase/Inventory popups (Phase 2 — decimal-placeholder component tests).
export const fetchProducts = jest.fn<Promise<ProductTO[]>, []>();
export const fetchVendors = jest.fn<Promise<VendorTO[]>, []>();
// "Add" from the purchase invoice's vendor dropdown.
export const createVendor = jest.fn<Promise<VendorTO>, [string]>();
// Product catalog (Statistics -> Pricing table, and "Add" from the purchase product dropdown).
export const createProduct = jest.fn<Promise<ProductTO>, [CreateProductRequest]>();
export const updateProductSettings = jest.fn<Promise<ProductTO>, [number, UpdateProductSettingsRequest]>();
export const updateProductTargetPrice = jest.fn<Promise<ProductTO>, [number, number]>();
export const getUser = jest.fn<Promise<IUser>, [number]>();
export const createPurchaseReport = jest.fn<Promise<SavePurchaseResponse>, [CreatePurchasePayload]>();
export const editPurchaseReport = jest.fn<Promise<SavePurchaseResponse>, [EditPurchasePayload]>();
export const getPurchaseReport = jest.fn<Promise<PurchaseTO>, [{ id: number }]>();
// The real getReports is overloaded per report type; the mock returns the widest of those unions
// and callers narrow at the assertion site.
export const getReports = jest.fn<
    Promise<BasePurchaseResponse[] | IManagementResponse[]>,
    [{ branchId: string; reportType: string; from?: string; to?: string }]
>();
export const createReport = jest.fn<Promise<IManagementResponse>, [Record<string, unknown>]>();
export const editReport = jest.fn<Promise<IManagementResponse>, [Record<string, unknown>]>();
export const getReport = jest.fn<Promise<ReportTO>, [number]>();

export const uploadPurchaseInvoiceImage = jest.fn<Promise<InvoiceImageMetaTO>, [number, Blob]>();
export const fetchPurchaseInvoiceImage = jest.fn<Promise<Blob | null>, [number]>();
export const deletePurchaseInvoiceImage = jest.fn<Promise<void>, [number]>();
export const fetchUnpaidPurchaseInvoices = jest.fn<Promise<UnpaidInvoicesResponse>, [string]>();
export const extractPurchaseInvoices = jest.fn<Promise<ExtractInvoicesResponse>, [Blob, AbortSignal?]>();
export const saveLineAliases = jest.fn<Promise<void>, [LineAliasRequest[]]>();
export const fetchPurchaseInvoiceDuplicates = jest.fn<Promise<DuplicateInvoiceTO[]>, [DuplicateInvoiceQuery]>();
export const setPurchaseInvoicePaid = jest.fn<Promise<void>, [SetPurchaseInvoicePaidPayload]>();

// Cash register transaction history (paged).
export const getBranchEvents = jest.fn<Promise<GetBranchEventsResponse>, [GetBranchEventsParams]>();

// Task board (ST4).
export const fetchTaskBoard = jest.fn<Promise<TaskCard[]>, [number?]>();
export const createTaskCard = jest.fn<Promise<TaskCard>, [CreateTaskCardPayload]>();
export const editTaskCard = jest.fn<Promise<TaskCard>, [number, EditTaskCardPayload]>();
export const changeTaskCardPriority = jest.fn<Promise<TaskCard>, [number, ChangeTaskCardPriorityPayload]>();
export const deleteTaskCard = jest.fn<Promise<void>, [number]>();
export const moveTaskCard = jest.fn<Promise<TaskCard>, [number, MoveTaskCardPayload]>();

// Board owners sidebar (ST6).
export const fetchBoardOwners = jest.fn<Promise<BoardOwner[]>, []>();

// Task card photos.
export const uploadTaskCardImage = jest.fn<Promise<TaskCardImageMetaTO>, [number, Blob]>();
export const fetchTaskCardImage = jest.fn<Promise<Blob | null>, [number]>();
export const deleteTaskCardImage = jest.fn<Promise<void>, [number]>();

// Task card attachments.
export const uploadTaskCardAttachment = jest.fn<Promise<TaskCardAttachmentMeta>, [number, File]>();
export const fetchTaskCardAttachments = jest.fn<Promise<TaskCardAttachmentMeta[]>, [number]>();
export const downloadTaskCardAttachment = jest.fn<Promise<void>, [number, number, string]>();
export const deleteTaskCardAttachment = jest.fn<Promise<void>, [number, number]>();

// Accounting reports.
export const getAccountingReports = jest.fn<Promise<AccountingReportSummary[]>, [string]>();
export const deleteReport = jest.fn<Promise<void>, [number]>();
export const getAccountingReport = jest.fn<Promise<AccountingReportTO>, [number]>();
export const createAccountingReport = jest.fn<Promise<AccountingReportTO>, [CreateAccountingReportPayload]>();
export const updateAccountingReport = jest.fn<Promise<AccountingReportTO>, [number, UpdateAccountingReportPayload]>();
export const getAccountingCategories = jest.fn<Promise<AccountingCategoryTO[]>, [string, (AccountingType | undefined)?]>();

// Accounting entry photos.
export const uploadAccountingEntryImage = jest.fn<Promise<EntryImageMetaTO>, [number, Blob]>();
export const fetchAccountingEntryImage = jest.fn<Promise<Blob | null>, [number]>();
export const deleteAccountingEntryImage = jest.fn<Promise<void>, [number]>();

// Consumption report (Statistics -> Consumption tab).
export const fetchLatestConsumptionReport = jest.fn<Promise<ConsumptionReportTO>, [string]>();
export const fetchSpendHistory = jest.fn<Promise<SpendHistoryTO>, [string, string, string]>();
export const fetchVendorSpend = jest.fn<Promise<VendorSpendTO>, [string]>();

// Prep plan (Statistics -> Consumption tab; MULTIBRANCH_SPEC.md Part 4).
export const fetchCurrentPrepPlan = jest.fn<Promise<PrepPlanResponse | null>, [string]>();
export const generatePrepPlan = jest.fn<Promise<PrepPlanResponse>, [GeneratePrepPlanRequest]>();

// VAT report (Statistics -> Reports tab).
type VatStatsResponse = { totalOrders: number; totalRevenue: number; branchName: string };
export const getVatStats = jest.fn<Promise<VatStatsResponse>, [VatStatePayload]>();

// Monthly shift report (Statistics -> Shifts tab).
export const getMonthlyShiftReport = jest.fn<Promise<MonthlyShiftReport>, [string, string, ShiftDateRange?]>();

// Shift report table (Shifts -> report popup).
export const getStaffByBranch = jest.fn<Promise<StaffOption[]>, [string]>();
export const getShiftReport = jest.fn<Promise<ShiftReportTO>, [{ id: number }]>();
export const createShiftReport = jest.fn<Promise<BaseShiftResponse>, [CreateShiftReportTO]>();
export const editShiftReport = jest.fn<Promise<BaseShiftResponse>, [EditShiftReportTO]>();

// Dough inventory (Config -> Menu tab).
export const getDoughInventory = jest.fn<Promise<DoughStatus>, [string]>();
export const putDoughInventory = jest.fn<Promise<DoughStatus>, [string, DoughStatus]>();
export const putDoughAvailability = jest.fn<Promise<DoughStatus>, [string, DoughAvailabilityFlags]>();

// Staff hiring (Task 2c).
export const createWorkstation = jest.fn<Promise<CreatedWorkstationTO>, [CreateWorkstationRequest]>();
export const hireStaff = jest.fn<Promise<HiredStaffTO>, [HireStaffRequest]>();
export const getStaffAdminList = jest.fn<Promise<StaffAdminTO[]>, [string?]>();
export const resetStaffPassword = jest.fn<Promise<void>, [number, string]>();
export const resetWorkstationLoginCode = jest.fn<Promise<WorkstationLoginCodeTO>, [number]>();
export const setStaffEnabled = jest.fn<Promise<StaffAdminTO>, [number, boolean]>();
export const setStaffBranch = jest.fn<Promise<StaffAdminTO>, [number, string]>();
export const getCurrentStaff = jest.fn<Promise<CurrentStaffTO>, []>();
export const fetchTelegramBotUsername = jest.fn<Promise<TelegramBotUsernameResponse>, []>();
export const disconnectStaffTelegram = jest.fn<Promise<StaffAdminTO>, [number]>();
export const resendSalarySlip = jest.fn();
export const resendSalarySlips = jest.fn();
export const generateTelegramConnectToken = jest.fn<Promise<TelegramConnectTokenResponse>, [number]>();

// Salary slip PDF (Phase F6/F7/F8).
export const updateStaffPayroll = jest.fn<Promise<StaffAdminTO>, [number, UpdateStaffPayrollRequest]>();
export const updateStaffDetails = jest.fn<Promise<StaffAdminTO>, [number, UpdateStaffDetailsRequest]>();
export const getSalarySlipPreview = jest.fn<Promise<SalarySlipForm>, [number, string, ShiftDateRange?]>();
export const downloadSalarySlip = jest.fn<Promise<SalarySlipDownload>, [number, string, SalarySlipForm]>();
export const fetchMySalarySlips = jest.fn<Promise<MySalarySlipTO[]>, []>();
export const downloadMySalarySlip = jest.fn<Promise<SalarySlipDownload>, [string]>();
export const downloadBusinessSheet = jest.fn<Promise<ReportExportDownload>, [string, string, ReadonlyArray<BusinessExportSection>?]>();
export const downloadReportExport = jest.fn<Promise<ReportExportDownload>, [string, string, ReadonlyArray<ReportExportType>]>();

// Business Stats (Statistics -> Business tab).
export const getBusinessCategories = jest.fn<Promise<CategoryClassification[]>, []>();
export const updateCategoryClassification =
    jest.fn<Promise<CategoryClassification>, [number, UpdateCategoryClassification]>();
export const getBusinessStats = jest.fn<Promise<BusinessStatsResponse>, [string, string]>();
export const getBusinessBranchMonths = jest.fn<Promise<BranchMonthsResponse>, [string, string]>();
export const getNoticeDismissals = jest.fn<Promise<NoticeDismissal[]>, []>();
export const dismissNotice = jest.fn<Promise<void>, [string, number]>();
export const undismissNotice = jest.fn<Promise<void>, [string]>();
export const patchChannelOverride =
    jest.fn<Promise<ChannelPerformanceMonth>, [ChannelOverridePatch]>();
export const getMenuCostCards = jest.fn<Promise<MenuCostCardsResponse>, []>();
export const getComponentCosts = jest.fn<Promise<ComponentCost[]>, []>();
export const updateComponentCost = jest.fn<Promise<ComponentCost>, [number, UpdateComponentCost]>();

// Dough usage (Statistics -> Consumption).
export const fetchDoughUsage =
    jest.fn<Promise<DoughUsageTO[]>, [string, string, string]>();

// Performance dashboard (Statistics -> Performance).
export const fetchDashboardStats =
    jest.fn<Promise<DashboardResponse>, [DashboardQuery, string]>();

// Delivery availability (Statistics -> Performance).
export const fetchDeliveryAvailabilityStats =
    jest.fn<Promise<DeliveryAvailabilityStats>, [string, string, string]>();

// Delivered by weekday/hour (Statistics -> Delivery).
export const fetchDeliveryHourlyStats =
    jest.fn<Promise<DeliveryHourBucket[]>, [string, string, string]>();

// Estimate accuracy + skip reasons (Statistics -> Delivery). Chain-wide: no branch argument,
// because the endpoints take an optional branchId and these two read the whole chain.
export const fetchDeliveryEstimateAccuracy =
    jest.fn<Promise<DeliveryEstimateAccuracy>, [string, string]>();
export const fetchDeliverySkipReasonStats =
    jest.fn<Promise<DeliverySkipReasonStats>, [string, string]>();

// Delivered orders per hexagon (Statistics -> Delivery). The branch argument is optional, as on
// the endpoint: omitted reads the whole chain.
export const fetchDeliveryZoneStats =
    jest.fn<Promise<DeliveryZoneStats>, [string, string, DeliveryZoneCellMeters, string?]>();

// Delivery metrics M1–M5 (Statistics -> Delivery). Chain-wide: no branch argument.
export const fetchTimeToCourierStats = jest.fn<Promise<TimeToCourierStats>, [string, string]>();
export const fetchDeliveryQualityStats = jest.fn<Promise<DeliveryQualityStats>, [string, string]>();
export const fetchLostDemandStats = jest.fn<Promise<LostDemandStats>, [string, string]>();
export const fetchLostDemandZoneStats =
    jest.fn<Promise<LostDemandZoneStats>, [string, string, DeliveryZoneCellMeters]>();
export const fetchCourierProductivity = jest.fn<Promise<CourierProductivity>, [string, string]>();

// Delivery zones (Config -> Schedule).
export const fetchDeliveryZones = jest.fn<Promise<DeliveryZone[]>, [string]>();
export const createDeliveryZone = jest.fn<Promise<DeliveryZone>, [SaveDeliveryZone]>();
export const updateDeliveryZone = jest.fn<Promise<DeliveryZone>, [string, SaveDeliveryZone]>();
export const deleteDeliveryZone = jest.fn<Promise<void>, [string]>();

// Staff discipline.
export const fetchDisciplineCatalog = jest.fn<Promise<CatalogCategoryTO[]>, []>();
export const fetchRosterScores = jest.fn<Promise<RosterScoreTO[]>, [string]>();
export const fetchStaffDiscipline = jest.fn<Promise<StaffDisciplineTO>, [number]>();
export const fetchMyDiscipline = jest.fn<Promise<StaffDisciplineTO>, []>();
export const fetchMyMonthHours = jest.fn<Promise<MyMonthHoursTO>, []>();
export const getMyShiftReports = jest.fn<Promise<MyShiftReportSummaryTO[]>, []>();
export const ensureMyCurrentShiftReport = jest.fn<Promise<MyShiftReportTO>, []>();
export const getMyShiftReport = jest.fn<Promise<MyShiftReportTO>, [number]>();
export const saveMyShiftReport = jest.fn<Promise<MyShiftReportTO>, [number, SaveMyShiftsRequest]>();
export const previewViolation = jest.fn<Promise<IssuePreviewTO>, [number, IssueViolationRequest]>();
export const issueViolation = jest.fn<Promise<ViolationTO>, [number, IssueViolationRequest]>();
export const uploadViolationPhoto = jest.fn<Promise<ViolationPhotoMetaTO>, [number, Blob]>();
export const fetchViolationPhoto = jest.fn<Promise<Blob | null>, [number]>();
export const submitExplanation = jest.fn<Promise<ViolationTO>, [number, ExplanationRequest]>();
export const disputeViolation = jest.fn<Promise<ViolationTO>, [number, DisputeRequest]>();
export const confirmViolation = jest.fn<Promise<ViolationTO>, [number]>();
export const cancelViolation = jest.fn<Promise<ViolationTO>, [number, CancelViolationRequest]>();
export const rejectDispute = jest.fn<Promise<ViolationTO>, [number, RejectDisputeRequest]>();
export const downloadDisciplinaryDocument = jest.fn<Promise<PdfDownload>, [number]>();
export const markActionSigned = jest.fn<Promise<DisciplinaryActionTO>, [number]>();
export const recordRefusal = jest.fn<Promise<DisciplinaryActionTO>, [number, RefusalActRequest]>();
export const downloadRefusalAct = jest.fn<Promise<PdfDownload>, [number]>();
export const createCatalogEntry = jest.fn<Promise<CatalogItemTO>, [CreateCatalogEntryRequest]>();
export const updateCatalogEntry = jest.fn<Promise<CatalogItemTO>, [number, UpdateCatalogEntryRequest]>();
export const fetchDisciplineSettings = jest.fn<Promise<DisciplineSettingsTO>, []>();
export const updateDisciplineSettings =
    jest.fn<Promise<DisciplineSettingsTO>, [UpdateDisciplineSettingsRequest]>();
export const fetchPayrollSettings = jest.fn<Promise<PayrollSettingsTO>, []>();
export const updatePayrollSettings = jest.fn<Promise<PayrollSettingsTO>, [UpdatePayrollSettingsRequest]>();

// Write-offs (POS -> Write-offs screen).
export const fetchWriteOffPicker = jest.fn<Promise<WriteOffPickerTO>, []>();
export const fetchMyWriteOffSummary = jest.fn<Promise<WriteOffMySummaryTO>, []>();
export const fetchWriteOffMonths = jest.fn<Promise<WriteOffMonthsTO>, [string]>();
export const fetchWriteOffReportEntries =
    jest.fn<Promise<WriteOffReportEntriesTO>, [string, WriteOffReportRef, WriteOffEntriesQuery]>();
export const deleteWriteOffReport = jest.fn<Promise<void>, [number]>();
export const createWriteOffReport = jest.fn<Promise<WriteOffReportCardTO>, [string]>();
export const createWriteOff = jest.fn<Promise<WriteOffTO>, [CreateWriteOffRequest]>();
export const deleteWriteOff = jest.fn<Promise<void>, [number]>();
