import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Box } from "@mui/material";
import { useSearchParams } from "react-router-dom";
import { LoadingIndicator } from "../shared/components/LoadingIndicator";
import { useAuth } from "../domains/auth/context/AuthProvider";
import {StaffRoles, hasCityAccess, isManagerRole} from "../domains/auth/types";
import type { UseAdminOrdersResult } from "../domains/management/orders/hooks/useAdminOrders";
import { useAdminOrders } from "../domains/management/orders/hooks/useAdminOrders";
import { useKeetaOrderFeed } from "../domains/management/keeta/orders/hooks/useKeetaOrderFeed";
import { KeetaOrderFeedContext } from "../domains/management/keeta/orders/KeetaOrderFeedContext";
import { useDough } from "../domains/management/dough/hooks/useDough";
import { useDeleteOrder } from "../domains/management/orders/hooks/useDeleteOrder";
import { useOrderActions } from "../domains/management/orders/hooks/useOrderActions";
import { useAdminBranchInit } from "../domains/management/_shared/hooks/useBranchSelection";
import { ManagementBranchScopeProvider } from "../domains/management/_shared/context/ManagementBranchScope";
import { useWakeLock } from "../domains/management/_shared/hooks/useWakeLock";
import { useAlertAudio } from "../domains/management/_shared/hooks/useAlertAudio";
import type { AdminTabKey } from "../domains/management/_shared/hooks/useAdminUIState";
import { isAdminPageOpen, useAdminUIState } from "../domains/management/_shared/hooks/useAdminUIState";
import OrderCard from "../domains/management/orders/components/OrderCard";
import AdminTopbar from "../domains/management/orders/components/AdminTopbar";
import HistoryComponent from "../domains/management/orders/components/HistoryComponent";
import ConfigComponent from "../domains/management/config/components/ConfigComponent";
import StatisticsComponent from "../domains/management/statistics/components/StatisticsComponent";
import ShiftPopup from "../domains/management/shift/components/ShiftPopup";
import useClosingAlarm from "../domains/management/shift/hooks/useClosingAlarm";
import PaymentPopup from "../domains/management/orders/components/PaymentPopup";
import { OrderCreateDialog } from "../domains/management/orders/components/orderEdit/OrderCreateDialog";
import { AdminPageModals } from "../domains/management/orders/components/AdminPageModals";
import CashPopup from "../domains/management/shift/components/CashPopup";
import BluetoothPrinterService from "../services/BluetoothPrinterService";
import { DeleteOrderDialog } from "../domains/management/orders/components/DeleteOrderDialog";
import ErrorSnackbar from "../shared/components/ErrorSnackbar";
import DoughSection from "../domains/management/dough/components/DoughSection";
import TaskBoardScreen from "../domains/management/tasks/components/TaskBoardScreen";
import { ExternalOrderAlert } from "../domains/management/orders/components/ExternalOrderAlert";
import { EditedOrderAlert } from "../domains/management/orders/components/EditedOrderAlert";
import { KeetaOrderIntake } from "../domains/management/keeta/orders/intake/KeetaOrderIntake";
import { KeetaOutForDelivery } from "../domains/management/keeta/orders/board/KeetaOutForDelivery";
import { isKeetaReviewOn } from "../domains/management/keeta/keetaReview";
import { KeetaOrderNotices } from "../domains/management/keeta/notices/KeetaOrderNotices";
import { LtrBoundary } from "../shared/components/LtrBoundary";
import StationScreen from "../domains/management/stations/components/StationScreen";
import PersonalHome from "../domains/management/personal/components/PersonalHome";
import StationSelect from "../domains/management/stations/components/StationSelect";
import { useSelectedStation } from "../domains/management/stations/hooks/useSelectedStation";
import { getBranchInfo } from "../shared/api/management";
import { logger } from "../shared/utils/logger";
import { parseOptionalId } from "../domains/management/_shared/utils/adminDeepLink";
import { useAdminDeepLink } from "../domains/management/_shared/hooks/useAdminDeepLink";
import type { AdminDeepLink } from "../domains/management/_shared/utils/adminDeepLink";
import MySalarySlipsSheet from "../domains/management/personal/components/MySalarySlipsSheet";
import MyProfileDrawer from "../domains/management/discipline/components/MyProfileDrawer";
import TaskCardLink from "../domains/management/tasks/components/TaskCardLink";
import DisciplineReviewLink from "../domains/management/discipline/components/DisciplineReviewLink";

// The personal sheets a push link opens over the home, with the item it names.
type LinkedSheet = Extract<AdminDeepLink, { kind: 'salary-slips' | 'discipline' }>;

// task-spec.md Sub-task D3: `?taskCardId=&assigneeId=` from a Telegram-clicked deep link, parsed
// by parseOptionalId (shared with the `open=` links): a malformed or stale link falls back to the
// normal admin landing.

// MANAGER, SUPER_MANAGER and OWNER only watch the order board; the kitchen tablet owns printing and
// the new-order alarm. A module-level wrapper (not a conditional argument) keeps the call to
// useAdminOrders unconditional-looking and its signature untouched for the other roles.
type KeetaOrderCheck = ((orderId: string) => boolean) | undefined;
function useQuietAdminOrders(branchId: string | null, stopSound: () => void, enabled: boolean,
                             isKeetaOpenApiOrder: KeetaOrderCheck): UseAdminOrdersResult {
    return useAdminOrders(branchId, stopSound, enabled, false, isKeetaOpenApiOrder);
}
function useLoudAdminOrders(branchId: string | null, stopSound: () => void, enabled: boolean,
                            isKeetaOpenApiOrder: KeetaOrderCheck): UseAdminOrdersResult {
    return useAdminOrders(branchId, stopSound, enabled, true, isKeetaOpenApiOrder);
}

const SHIFT_STAGE_REFRESH_MS = 60_000;

// Only the city-level roles have two surfaces: the task board and the live order board.
function nextSurface(current: AdminTabKey): AdminTabKey {
    return current === 'board' ? 'orders' : 'board';
}

function AdminHomePage(): JSX.Element {
    const { username, fullName, branchId, userId, role, logout } = useAuth();
    const { availableBranches, selectedBranch, setSelectedBranch, branchError } = useAdminBranchInit(branchId, role);
    // New Order opens the quick popup on the board instead of the full menu page (/menu?isAdmin=true).
    const [newOrderOpen, setNewOrderOpen] = useState(false);
    const ui = useAdminUIState();
    // useAdminUIState returns a fresh object every render, so eslint's exhaustive-deps can't prove
    // `ui.setActiveAdminTab` is stable and asks for the whole `ui` object -- which WOULD refire this
    // effect on every unrelated ui change. Pull out just the setter: it's a useState setter under the
    // hood, so React guarantees this reference itself never changes across renders.
    const { setActiveAdminTab } = ui;
    const [searchParams, setSearchParams] = useSearchParams();
    const autoOpenCardId = parseOptionalId(searchParams.get("taskCardId"));
    const autoOpenAssigneeId = parseOptionalId(searchParams.get("assigneeId"));
    // One-shot: forces the board tab open for a deep link, without touching useAdminUIState's
    // own role-based default (which already gets a manager to 'board' with no link involved).
    const hasForcedBoardTabRef = useRef(false);
    useEffect(() => {
        if (hasForcedBoardTabRef.current) return;
        if (autoOpenCardId === undefined) return;
        hasForcedBoardTabRef.current = true;
        setActiveAdminTab('board');
    }, [autoOpenCardId, setActiveAdminTab]);
    // Threaded down to TaskBoardPanel (via TaskBoardScreen) so it can strip these params once the
    // deep-linked card has been opened -- this component owns the router search params, and
    // TaskBoardPanel has no router access of its own.
    const clearDeepLinkParams = useCallback((): void => {
        setSearchParams(prev => {
            const next = new URLSearchParams(prev);
            next.delete("taskCardId");
            next.delete("assigneeId");
            return next;
        }, { replace: true });
    }, [setSearchParams]);
    const selectedBranchIdStr = selectedBranch ? String(selectedBranch.id) : null;
    // Proxy breaks circular dep: useAdminOrders needs stopSound before useAlertAudio can provide it
    const audioStopRef = useRef<() => void>(() => {});
    const stopSoundProxy = (): void => audioStopRef.current();
    const isReviewer = role === StaffRoles.REVIEWER;
    // The kitchen tablet swaps the order-card grid for one station at a time; every other role
    // keeps today's board. useAdminOrders stays live either way (printing, alerts, payment).
    const isWorkstation = role === StaffRoles.WORKSTATION;
    // Unknown (undefined) counts as off: only an explicit true runs the station flow.
    const showStations = isWorkstation && selectedBranch?.stationsEnabled === true;
    const [station, setStation] = useSelectedStation();
    const isBoardEligible = hasCityAccess(role);
    // Whatever the tab says: a task link from Telegram must not take a MANAGER off their home.
    const showTeamPanel = role === StaffRoles.MANAGER;
    const showBoardPanel = isBoardEligible && ui.activeAdminTab === 'board';
    const orderDeskOnScreen = !isReviewer && !showBoardPanel && !showTeamPanel && !isAdminPageOpen(ui);
    // The kitchen tablet follows orders on every screen: it prints and rings. A personal account
    // follows them only while its order desk is on screen, so someone doing purchases or reports
    // is not interrupted, and with nothing subscribed the shared socket closes.
    // Flipping this tears the subscriptions down (`enabled` is in useAdminOrders' effect deps) and
    // flipping it back re-subscribes AND refetches, which matters because STOMP topics are not
    // durable — every frame published while the desk was away is gone for good.
    const ordersLive = isWorkstation || orderDeskOnScreen;
    // The Keeta Open-API orders follow the same rule. A REVIEWER may not read the list.
    const keetaFeed = useKeetaOrderFeed(ordersLive ? selectedBranchIdStr : null);
    const isQuietRole = isManagerRole(role);
    // Role is fixed for the life of the page, so this always resolves to the same hook.
    const useOrders = isQuietRole ? useQuietAdminOrders : useLoudAdminOrders;
    const { orders, setOrders, alertOrder, setAlertOrder, editedOrder, setEditedOrder, workloadLevel, setWorkloadLevel,
        cashStage, eventStage, doughStatus, setDoughStatus, doughAlertOpen, doughAlertMessage, clearDoughAlert, loading, refreshOrderParts, refreshBaseInfo,
    } = useOrders(selectedBranchIdStr, stopSoundProxy, ordersLive, keetaFeed.isOpenApiOrder);
    const { link: deepLink, pending: deepLinkPending, clear: clearDeepLink } = useAdminDeepLink();
    const [linkedSheet, setLinkedSheet] = useState<LinkedSheet | null>(null);
    const [reviewStaffId, setReviewStaffId] = useState<number | null>(null);
    const [shiftsOpenMonthOf, setShiftsOpenMonthOf] = useState<string | undefined>(undefined);
    // The shift sheet's checklist follows the branch's stage, so it opens only after the stage of
    // the branch the alert names has been read.
    const [shiftPopupBranchId, setShiftPopupBranchId] = useState<string | null>(null);
    const { setShiftPopupOpen, setShiftManagementPageOpen } = ui;
    const isPersonal = role !== null && role !== undefined && !isWorkstation;
    const hasOwnSlips = isPersonal && !isReviewer;
    // `open=` links from IC Crew push notifications. A target the role has no page for lands on the
    // home screen; either way the parameters are cleared so Back and reload do not reopen it.
    useEffect(() => {
        if (!deepLinkPending || availableBranches === null) return;
        const link = deepLink;
        const linkedBranch = link !== null && (link.kind === 'shift' || link.kind === 'shifts')
            ? availableBranches.find(b => String(b.id) === link.branchId) ?? null
            : null;
        if (link?.kind === 'salary-slips' && hasOwnSlips) {
            setLinkedSheet(link);
        } else if (link?.kind === 'discipline' && isPersonal) {
            setLinkedSheet(link);
        } else if (link?.kind === 'discipline-review' && isQuietRole && link.staffId !== undefined) {
            setReviewStaffId(link.staffId);
        } else if (link?.kind === 'shift' && isQuietRole && linkedBranch !== null) {
            setSelectedBranch(linkedBranch);
            setShiftPopupBranchId(String(linkedBranch.id));
        } else if (link?.kind === 'shifts' && isQuietRole && linkedBranch !== null) {
            setSelectedBranch(linkedBranch);
            setShiftsOpenMonthOf(link.date);
            setShiftManagementPageOpen(true);
        }
        clearDeepLink();
    }, [deepLink, deepLinkPending, clearDeepLink, availableBranches, hasOwnSlips, isPersonal, isQuietRole, setSelectedBranch, setShiftManagementPageOpen]);
    useEffect(() => {
        if (shiftPopupBranchId === null || selectedBranchIdStr !== shiftPopupBranchId) return;
        setShiftPopupBranchId(null);
        void Promise.resolve(refreshBaseInfo()).then(() => setShiftPopupOpen(true));
    }, [shiftPopupBranchId, selectedBranchIdStr, refreshBaseInfo, setShiftPopupOpen]);
    // The task board is for the city roles. A MANAGER, who can only be assigned cards, gets the one
    // card the link names; any other role just lands on the home.
    const [linkedTaskCardId, setLinkedTaskCardId] = useState<number | null>(null);
    useEffect(() => {
        if (autoOpenCardId === undefined || !role || isBoardEligible) return;
        if (role === StaffRoles.MANAGER) setLinkedTaskCardId(autoOpenCardId);
        clearDeepLinkParams();
    }, [autoOpenCardId, role, isBoardEligible, clearDeepLinkParams]);
    const closeLinkedTaskCard = useCallback((): void => setLinkedTaskCardId(null), []);
    const { stopSound } = useAlertAudio(alertOrder, editedOrder);
    audioStopRef.current = stopSound;
    const { deleteDialogOpen, orderToDelete, handleDeleteClick, confirmDelete, cancelDelete } = useDeleteOrder(id => setOrders(prev => prev.filter(o => o.id !== id)));
    // Major 4 fix: a REVIEWER has no business reading dough inventory (backend also denies it) --
    // pass useDough no branchId so its effect early-returns without ever calling the endpoint.
    const { doughLoading, onDoughInventoryChange, onDoughAvailabilityToggle } = useDough(isReviewer ? null : selectedBranchIdStr, doughStatus, setDoughStatus);
    const orderActions = useOrderActions({ setAlertOrder, setOrders });
    useWakeLock();
    useClosingAlarm(true);
    // Only the roles that print tickets need the printer link.
    useEffect(() => { if (isQuietRole) return; void (async (): Promise<void> => { await BluetoothPrinterService.init(); await BluetoothPrinterService.connect(); BluetoothPrinterService.startConnectionMonitor(); })(); }, [isQuietRole]);
    // Leaving the order desk silences it. Tearing down the subscriptions (ordersLive) stops NEW
    // alerts arriving, but an alert raised in the moment before the switch would otherwise keep
    // ringing and leave its popup sitting over the other screen — so the pending ones are cleared here.
    useEffect(() => {
        if (ordersLive) return;
        audioStopRef.current();
        setAlertOrder(null);
        setEditedOrder(null);
    }, [ordersLive, setAlertOrder, setEditedOrder]);
    // The menu's open/close buttons are there on every screen, but the shift stage arrives over the
    // order desk's subscriptions. While those are off (the manager's home, the task board, an open
    // page) it is re-read over REST.
    const readsShiftStage = (showTeamPanel || role === StaffRoles.SUPER_MANAGER) && !ordersLive;
    useEffect(() => {
        if (!readsShiftStage || selectedBranchIdStr === null) return undefined;
        const refresh = (): void => { void refreshBaseInfo(); };
        const onVisibilityChange = (): void => { if (document.visibilityState === 'visible') refresh(); };
        refresh();
        const timer = setInterval(refresh, SHIFT_STAGE_REFRESH_MS);
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisibilityChange);
        };
    }, [readsShiftStage, selectedBranchIdStr, refreshBaseInfo]);
    // Only blank the page for the very first load. Every switch back to the order desk re-enables
    // useAdminOrders and so re-raises `loading`; without the orders check that would flash a
    // full-screen spinner — tabs and all — on each tab change.
    // The manager's home shows no orders (it only reads the shift stage), so it never waits on them.
    if (loading && orders.length === 0 && !showTeamPanel) return <LoadingIndicator minHeight="100dvh" />;
    if (branchError) return <div>Error: {branchError}</div>;
    const sortedOrders = [...orders].sort((a, b) => new Date(a.order_created).getTime() - new Date(b.order_created).getTime());
    const branchForComponents = selectedBranch ? { ...selectedBranch, id: String(selectedBranch.id) } : null; // id: string for History/Config
    const doughSection = selectedBranch ? (
        <DoughSection branchId={String(selectedBranch.id)}
            inventory={doughStatus ?? { S: 0, M: 0, L: 0, Brick: 0 }}
            availability={doughStatus?.availability ?? { S: false, M: false, L: false, "Brick dough": false }}
            onInventoryChange={onDoughInventoryChange} onAvailabilityToggle={onDoughAvailabilityToggle} loading={doughLoading} card />
    ) : null;
    // Runs once per failed station call (never from an effect): the fresh flag decides board vs stations.
    const handleStationsForbidden = (): void => {
        if (!selectedBranch) return;
        void (async (): Promise<void> => {
            try {
                setSelectedBranch(await getBranchInfo(String(selectedBranch.id)));
            } catch (e) {
                logger.error("Branch refetch after a stations refusal failed:", e);
            }
        })();
    };
    const handlePaymentSuccess = (orderId: string): void => setOrders(prev => prev.map(o => o.id === orderId ? { ...o, isPaid: true } : o));
    return (
        <LtrBoundary>
        <ManagementBranchScopeProvider branches={availableBranches ?? []} homeBranch={selectedBranch}>
        <KeetaOrderFeedContext.Provider value={keetaFeed}>
        <div className="p-4 max-w-4xl mx-auto" translate="no">
            {ui.cashWarning && (
                <Box sx={{ position: 'fixed', top: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 2000, width: '90%', maxWidth: 480 }}>
                    <Alert severity="warning" variant="filled" onClose={() => ui.setCashWarning(null)}
                        sx={{ backgroundColor: "#fff3f3", color: "#B00020", fontWeight: 500, fontSize: "1rem" }}>
                        Cash mismatch!
                    </Alert>
                </Box>
            )}
            {newOrderOpen && selectedBranch && (
                <OrderCreateDialog branchId={String(selectedBranch.id)} onClose={() => setNewOrderOpen(false)} />
            )}
            <PaymentPopup open={ui.paymentDialogOpen} onClose={() => ui.setPaymentDialogOpen(false)} order={ui.selectedOrder} onPaymentSuccess={handlePaymentSuccess} />
            {(!ui.isHistoryOpen || isReviewer) && !ui.isConfigOpen && !ui.isStatisticsOpen && !ui.managementPageOpen && selectedBranch && (
                <AdminTopbar
                    onOpenHistory={() => ui.setIsHistoryOpen(true)} onOpenStatistics={() => ui.setIsStatisticsOpen(true)}
                    onOpenConfig={() => ui.setIsConfigOpen(true)} onGoToMenu={() => setNewOrderOpen(true)}
                    branchId={String(selectedBranch.id)} workloadLevel={workloadLevel} onWorkloadChange={setWorkloadLevel}
                    adminId={userId ?? 0} onPurchaseOpen={() => ui.setPurchasePopupOpen(true)} onManagementPageOpen={() => ui.setManagementPageOpen(true)}
                    cashStage={cashStage} onShiftManagementPageOpen={() => ui.setShiftManagementPageOpen(true)} shiftStage={eventStage}
                    onShiftStageClick={() => ui.setShiftPopupOpen(true)} onCashClick={() => ui.setCashPopupOpen(true)}
                    branches={availableBranches ?? undefined} onBranchChange={setSelectedBranch} selectedBranch={selectedBranch}
                    onBlacklistopen={() => ui.setBlacklistOpen(true)} onCashRegisterOpen={() => ui.setCashRegisterOpen(true)}
                    onAccountingOpen={() => ui.setAccountingOpen(true)} onAccountManagerOpen={() => ui.setAccountManagerOpen(true)}
                    onMenuEditorOpen={() => ui.setMenuEditorOpen(true)}
                    onAggregatorsOpen={() => ui.setAggregatorsOpen(true)}
                    onCourierDispatcherOpen={() => ui.setCourierDispatcherOpen(true)}
                    onWriteOffsOpen={() => ui.setWriteOffsOpen(true)}
                    activeTab={ui.activeAdminTab}
                    onSwitchSurface={() => ui.setActiveAdminTab(nextSurface(ui.activeAdminTab))}
                    role={role} logout={logout} userName={fullName ?? username ?? ""}
                    stationSelector={showStations ? <StationSelect value={station} onChange={setStation} /> : undefined}
                />
            )}
            {selectedBranch && (<>
                {eventStage && <ShiftPopup isOpen={ui.shiftPopupOpen} onClose={() => ui.setShiftPopupOpen(false)} stage={eventStage} branchId={String(selectedBranch.id)} onSubmitted={refreshBaseInfo} />}
                {cashStage && <CashPopup isOpen={ui.cashPopupOpen} onClose={() => ui.setCashPopupOpen(false)} stage={cashStage} branchId={String(selectedBranch.id)} onCashWarning={ui.setCashWarning} onSubmitted={refreshBaseInfo} />}
            </>)}
            {showStations && selectedBranch && !ui.isHistoryOpen && !ui.isConfigOpen && !ui.isStatisticsOpen && (
                <StationScreen
                    branchId={String(selectedBranch.id)}
                    station={station}
                    orders={sortedOrders}
                    doughSection={doughSection}
                    onPay={o => { ui.setSelectedOrder(o); ui.setPaymentDialogOpen(true); }}
                    onPickedUp={o => setOrders(prev => prev.filter(x => x.id !== o.id))}
                    onStationsForbidden={handleStationsForbidden}
                />
            )}
            {!ui.isHistoryOpen && !ui.isConfigOpen && !ui.isStatisticsOpen && !isReviewer && !showBoardPanel && !showTeamPanel && !showStations && (!isWorkstation || selectedBranch) && (
                <Box sx={{ p: 1, boxSizing: 'border-box', backgroundColor: "#fbfaf6", minHeight: '100vh', width: '100%',
                    display: 'grid', gridTemplateColumns: { xs: 'repeat(1, 1fr)', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)', lg: 'repeat(4, 1fr)' },
                    gap: 1, gridAutoRows: 'max-content' }}>
                    {doughSection}
                    {sortedOrders.map(order => <OrderCard key={order.id} order={order}
                        onReadyClick={o => setOrders(prev => prev.map(x => x.id === o.id ? { ...x, status: "Ready" } : x))}
                        onDeleteClick={() => handleDeleteClick(order)}
                        onPayClick={o => { ui.setSelectedOrder(o); ui.setPaymentDialogOpen(true); }}
                        onPickedUpClick={o => setOrders(prev => prev.filter(x => x.id !== o.id))}
                        onOvenClick={o => setOrders(prev => prev.map(x => x.id === o.id ? { ...x, status: "Oven" } : x))}
                        onPartHandOverConflict={id => { void refreshOrderParts(id); }} />)}
                    {isKeetaReviewOn() && selectedBranchIdStr && (
                        <KeetaOutForDelivery branchId={selectedBranchIdStr} onDeleteClick={handleDeleteClick} />
                    )}
                </Box>
            )}
            {!ui.isHistoryOpen && !ui.isConfigOpen && !ui.isStatisticsOpen && showTeamPanel && branchForComponents && (
                <PersonalHome branch={branchForComponents} role={role} userId={userId ?? null}
                    username={username ?? null} fullName={fullName ?? null} showTeam />
            )}
            {!ui.isHistoryOpen && !ui.isConfigOpen && !ui.isStatisticsOpen && !isReviewer && showBoardPanel && (
                <TaskBoardScreen
                    role={role}
                    autoOpenCardId={autoOpenCardId}
                    autoOpenAssigneeId={autoOpenAssigneeId}
                    onAutoOpenHandled={clearDeepLinkParams}
                />
            )}
            {(ui.isHistoryOpen || isReviewer) && branchForComponents && <HistoryComponent selectedBranch={branchForComponents} onClose={() => ui.setIsHistoryOpen(false)} />}
            {ui.isConfigOpen && branchForComponents && <ConfigComponent isOpen={ui.isConfigOpen} onClose={() => ui.setIsConfigOpen(false)} selectedBranch={branchForComponents} role={role} />}
            {ui.isStatisticsOpen && selectedBranch && <StatisticsComponent onClose={() => ui.setIsStatisticsOpen(false)} branchId={String(selectedBranch.id)} role={role} />}
            <AdminPageModals selectedBranch={selectedBranch} userId={userId ?? null} username={username ?? null}
                purchasePopupOpen={ui.purchasePopupOpen} onPurchaseClose={() => ui.setPurchasePopupOpen(false)}
                blacklistOpen={ui.blacklistOpen} onBlacklistClose={() => ui.setBlacklistOpen(false)}
                cashRegisterOpen={ui.cashRegisterOpen} onCashRegisterClose={() => ui.setCashRegisterOpen(false)}
                managementPageOpen={ui.managementPageOpen} onManagementPageClose={() => ui.setManagementPageOpen(false)}
                shiftManagementPageOpen={ui.shiftManagementPageOpen}
                onShiftManagementPageClose={() => { ui.setShiftManagementPageOpen(false); setShiftsOpenMonthOf(undefined); }}
                shiftsOpenMonthOf={shiftsOpenMonthOf}
                accountingOpen={ui.accountingOpen} onAccountingClose={() => ui.setAccountingOpen(false)}
                accountManagerOpen={ui.accountManagerOpen} onAccountManagerClose={() => ui.setAccountManagerOpen(false)} role={role}
                writeOffsOpen={ui.writeOffsOpen} onWriteOffsClose={() => ui.setWriteOffsOpen(false)}
                menuEditorOpen={ui.menuEditorOpen} onMenuEditorClose={() => ui.setMenuEditorOpen(false)}
                aggregatorsOpen={ui.aggregatorsOpen} onAggregatorsClose={() => ui.setAggregatorsOpen(false)}
                courierDispatcherOpen={ui.courierDispatcherOpen}
                onCourierDispatcherClose={() => ui.setCourierDispatcherOpen(false)} />
            {linkedSheet?.kind === 'salary-slips' && (
                <MySalarySlipsSheet open onClose={() => setLinkedSheet(null)} openMonth={linkedSheet.month} />
            )}
            {linkedSheet?.kind === 'discipline' && (
                <MyProfileDrawer open onClose={() => setLinkedSheet(null)} userName={fullName ?? username ?? ""} role={role}
                    focusViolationId={linkedSheet.violationId} />
            )}
            {linkedTaskCardId !== null && <TaskCardLink cardId={linkedTaskCardId} onClose={closeLinkedTaskCard} />}
            {reviewStaffId !== null && selectedBranchIdStr && (
                <DisciplineReviewLink staffId={reviewStaffId} role={role} branchId={selectedBranchIdStr}
                    onClose={() => setReviewStaffId(null)} />
            )}
            <ExternalOrderAlert alertOrder={alertOrder} onDismiss={() => { stopSound(); setAlertOrder(null); }} onStopSound={stopSound} {...orderActions} />
            {ordersLive && (<>
                <KeetaOrderIntake />
                <KeetaOrderNotices branchId={selectedBranchIdStr} />
            </>)}
            <EditedOrderAlert editedOrder={editedOrder} onClose={() => { stopSound(); setEditedOrder(null); }} />
            <DeleteOrderDialog open={deleteDialogOpen} order={orderToDelete} onConfirm={confirmDelete} onCancel={cancelDelete} />
            {/* Suppressed rather than cleared while the board is open: a dough shortage is still
                true when the manager comes back, so the warning is hidden, not thrown away. */}
            <ErrorSnackbar open={doughAlertOpen && !showBoardPanel} message={doughAlertMessage} severity="error" handleClose={clearDoughAlert} />
        </div>
        </KeetaOrderFeedContext.Provider>
        </ManagementBranchScopeProvider>
        </LtrBoundary>
    );
}

export default AdminHomePage;
