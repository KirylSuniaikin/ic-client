import { useState } from 'react';
import type { Order } from '../../../order/types';
import {useAuth} from "../../../auth/context/AuthProvider";
import {isManagerRole, StaffRoles} from "../../../auth/types";

export type AdminTabKey = 'orders' | 'board' | 'team';

export type AdminUIState = {
    isHistoryOpen: boolean; setIsHistoryOpen: (v: boolean) => void;
    isConfigOpen: boolean; setIsConfigOpen: (v: boolean) => void;
    isStatisticsOpen: boolean; setIsStatisticsOpen: (v: boolean) => void;
    shiftPopupOpen: boolean; setShiftPopupOpen: (v: boolean) => void;
    cashPopupOpen: boolean; setCashPopupOpen: (v: boolean) => void;
    cashWarning: string | null; setCashWarning: (v: string | null) => void;
    paymentDialogOpen: boolean; setPaymentDialogOpen: (v: boolean) => void;
    selectedOrder: Order | null; setSelectedOrder: (v: Order | null) => void;
    purchasePopupOpen: boolean; setPurchasePopupOpen: (v: boolean) => void;
    managementPageOpen: boolean; setManagementPageOpen: (v: boolean) => void;
    shiftManagementPageOpen: boolean; setShiftManagementPageOpen: (v: boolean) => void;
    blacklistOpen: boolean; setBlacklistOpen: (v: boolean) => void;
    cashRegisterOpen: boolean; setCashRegisterOpen: (v: boolean) => void;
    accountingOpen: boolean; setAccountingOpen: (v: boolean) => void;
    /** Courier dispatcher panel (DELIVERY_SPEC.md §4). */
    courierDispatcherOpen: boolean; setCourierDispatcherOpen: (v: boolean) => void;
    accountManagerOpen: boolean; setAccountManagerOpen: (v: boolean) => void;
    writeOffsOpen: boolean; setWriteOffsOpen: (v: boolean) => void;
    menuEditorOpen: boolean; setMenuEditorOpen: (v: boolean) => void;
    aggregatorsOpen: boolean; setAggregatorsOpen: (v: boolean) => void;
    activeAdminTab: AdminTabKey; setActiveAdminTab: (v: AdminTabKey) => void;
};

// A MANAGER lands on the team screen; SUPER_MANAGER and OWNER on the task board; everyone else
// (workstation, cook, reviewer) on the order desk.
export function defaultAdminTab(role: StaffRoles | null): AdminTabKey {
    if (role === StaffRoles.MANAGER) return 'team';
    return isManagerRole(role) ? 'board' : 'orders';
}

/** True while a full page (history, purchases, statistics, ...) covers the admin home. */
export function isAdminPageOpen(ui: AdminUIState): boolean {
    return ui.isHistoryOpen || ui.isConfigOpen || ui.isStatisticsOpen || ui.purchasePopupOpen
        || ui.managementPageOpen || ui.shiftManagementPageOpen || ui.blacklistOpen || ui.cashRegisterOpen
        || ui.accountingOpen || ui.courierDispatcherOpen || ui.accountManagerOpen || ui.writeOffsOpen
        || ui.menuEditorOpen || ui.aggregatorsOpen;
}

export function useAdminUIState(): AdminUIState {
    const { role } = useAuth();
    const [isHistoryOpen, setIsHistoryOpen] = useState(false);
    const [isConfigOpen, setIsConfigOpen] = useState(false);
    const [isStatisticsOpen, setIsStatisticsOpen] = useState(false);
    const [shiftPopupOpen, setShiftPopupOpen] = useState(false);
    const [cashPopupOpen, setCashPopupOpen] = useState(false);
    const [cashWarning, setCashWarning] = useState<string | null>(null);
    const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
    const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
    const [purchasePopupOpen, setPurchasePopupOpen] = useState(false);
    const [managementPageOpen, setManagementPageOpen] = useState(false);
    const [shiftManagementPageOpen, setShiftManagementPageOpen] = useState(false);
    const [blacklistOpen, setBlacklistOpen] = useState(false);
    const [cashRegisterOpen, setCashRegisterOpen] = useState(false);
    const [accountingOpen, setAccountingOpen] = useState(false);
    const [courierDispatcherOpen, setCourierDispatcherOpen] = useState(false);
    const [accountManagerOpen, setAccountManagerOpen] = useState(false);
    const [writeOffsOpen, setWriteOffsOpen] = useState(false);
    const [menuEditorOpen, setMenuEditorOpen] = useState(false);
    const [aggregatorsOpen, setAggregatorsOpen] = useState(false);
    const [activeAdminTab, setActiveAdminTab] = useState<AdminTabKey>(() => defaultAdminTab(role));

    return {
        isHistoryOpen, setIsHistoryOpen,
        isConfigOpen, setIsConfigOpen,
        isStatisticsOpen, setIsStatisticsOpen,
        shiftPopupOpen, setShiftPopupOpen,
        cashPopupOpen, setCashPopupOpen,
        cashWarning, setCashWarning,
        paymentDialogOpen, setPaymentDialogOpen,
        selectedOrder, setSelectedOrder,
        purchasePopupOpen, setPurchasePopupOpen,
        managementPageOpen, setManagementPageOpen,
        shiftManagementPageOpen, setShiftManagementPageOpen,
        blacklistOpen, setBlacklistOpen,
        cashRegisterOpen, setCashRegisterOpen,
        accountingOpen, setAccountingOpen,
        courierDispatcherOpen, setCourierDispatcherOpen,
        accountManagerOpen, setAccountManagerOpen,
        writeOffsOpen, setWriteOffsOpen,
        menuEditorOpen, setMenuEditorOpen,
        aggregatorsOpen, setAggregatorsOpen,
        activeAdminTab, setActiveAdminTab,
    };
}
