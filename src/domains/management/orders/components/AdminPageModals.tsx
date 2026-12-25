import { Dialog } from '@mui/material';
import { ManagementTopBar } from '../../_shared/components/ManagementTopBar';
import { CourierDispatcherPanel } from '../../couriers/components/CourierDispatcherPanel';
import React from 'react';
import type { IBranch } from '../../inventory/types';
import { PurchasePopup } from '../../purchases/components/PurchasePopup';
import BlacklistHomepage from '../../blacklist/components/BlacklistHomepage';
import CashRegisterPopup from '../../cash-register/components/CashRegisterPopup';
import ManagementPage from '../../inventory/components/InventoryPage';
import { ShiftHomePage } from '../../shift/components/ShiftHomePage';
import { AccountingHomePage } from '../../accounting/components/AccountingHomePage';
import AccountManagerScreen from '../../staff/components/AccountManagerScreen';
import { WriteOffsScreen } from '../../writeoffs/components/WriteOffsScreen';
import { MenuEditorScreen } from '../../menu-editor/components/MenuEditorScreen';
import { AggregatorsScreen } from '../../aggregators/components/AggregatorsScreen';
import { StaffRoles, isManagerRole } from '../../../auth/types';
import { useModifierGroupsFeature } from '../../_shared/hooks/useModifierGroupsFeature';

type Props = {
    selectedBranch: IBranch | null;
    userId: number | null;
    username: string | null;
    purchasePopupOpen: boolean;
    onPurchaseClose: () => void;
    blacklistOpen: boolean;
    onBlacklistClose: () => void;
    cashRegisterOpen: boolean;
    onCashRegisterClose: () => void;
    managementPageOpen: boolean;
    onManagementPageClose: () => void;
    shiftManagementPageOpen: boolean;
    onShiftManagementPageClose: () => void;
    /** YYYY-MM-DD: the Shifts page opens that month's report (a "shifts missing" alert). */
    shiftsOpenMonthOf?: string;
    accountingOpen: boolean;
    onAccountingClose: () => void;
    courierDispatcherOpen: boolean;
    onCourierDispatcherClose: () => void;
    accountManagerOpen: boolean;
    onAccountManagerClose: () => void;
    writeOffsOpen: boolean;
    onWriteOffsClose: () => void;
    menuEditorOpen: boolean;
    onMenuEditorClose: () => void;
    aggregatorsOpen: boolean;
    onAggregatorsClose: () => void;
    role: StaffRoles | null;
};

export function AdminPageModals({
    selectedBranch,
    userId,
    username,
    purchasePopupOpen,
    onPurchaseClose,
    blacklistOpen,
    onBlacklistClose,
    cashRegisterOpen,
    onCashRegisterClose,
    managementPageOpen,
    onManagementPageClose,
    shiftManagementPageOpen,
    onShiftManagementPageClose,
    shiftsOpenMonthOf,
    accountingOpen,
    onAccountingClose,
    courierDispatcherOpen,
    onCourierDispatcherClose,
    accountManagerOpen,
    onAccountManagerClose,
    writeOffsOpen,
    onWriteOffsClose,
    menuEditorOpen,
    onMenuEditorClose,
    aggregatorsOpen,
    onAggregatorsClose,
    role,
}: Props): JSX.Element {
    const currentUser = { userName: username, id: userId };
    const isNonOwnerManager = isManagerRole(role) && role !== StaffRoles.OWNER;
    const modifierGroups = useModifierGroupsFeature(menuEditorOpen && isNonOwnerManager);
    const mayOpenMenu = role === StaffRoles.OWNER || (isNonOwnerManager && modifierGroups.enabled);

    return (
        <>
            {purchasePopupOpen && selectedBranch && (
                <PurchasePopup open={purchasePopupOpen} onClose={onPurchaseClose} adminId={userId ?? 0} branch={selectedBranch} role={role} />
            )}
            {blacklistOpen && (
                <BlacklistHomepage open={blacklistOpen} handleClose={onBlacklistClose} />
            )}
            {cashRegisterOpen && selectedBranch && (
                <CashRegisterPopup open={cashRegisterOpen} handleClose={onCashRegisterClose} branch={selectedBranch} />
            )}
            {managementPageOpen && selectedBranch && currentUser.id && (
                <ManagementPage isOpen={managementPageOpen} onClose={onManagementPageClose}
                    user={currentUser as { userName: string | null; id: number }} branch={selectedBranch} role={role}
                    canCreate={role !== StaffRoles.WORKSTATION} />
            )}
            {shiftManagementPageOpen && selectedBranch && (
                <ShiftHomePage open={shiftManagementPageOpen} onClose={onShiftManagementPageClose} branch={selectedBranch}
                    openMonthOf={shiftsOpenMonthOf} />
            )}
            {accountingOpen && selectedBranch && (
                <AccountingHomePage open={accountingOpen} onClose={onAccountingClose} branch={selectedBranch} role={role} />
            )}
            {accountManagerOpen && selectedBranch && (
                <AccountManagerScreen open={accountManagerOpen} onClose={onAccountManagerClose} role={role} branch={selectedBranch} />
            )}
            {writeOffsOpen && selectedBranch && (
                <WriteOffsScreen open={writeOffsOpen} onClose={onWriteOffsClose} branch={selectedBranch} role={role} />
            )}

            {/* The OWNER, plus managers while modifier groups are on: the open flag alone is not enough, so a
                stale one after a role change can never mount the screen. Only the OWNER gets the sections
                behind /api/admin/menu/**; a manager gets the Modifiers section alone. Its writes follow the
                branch scope the provider holds. */}
            {menuEditorOpen && mayOpenMenu && (
                <MenuEditorScreen open={menuEditorOpen} onClose={onMenuEditorClose} modifiersOnly={role !== StaffRoles.OWNER} />
            )}

            {/* OWNER only, like the /api/keeta/admin/** gate behind it: the flag alone is not enough,
                so a stale open flag after a role change can never mount the screen. Not
                branch-scoped -- a Keeta shop is mapped to a branch inside the screen. It holds
                Keeta's status, menu check/send and sync history. */}
            {aggregatorsOpen && role === StaffRoles.OWNER && (
                <AggregatorsScreen open={aggregatorsOpen} onClose={onAggregatorsClose} />
            )}

            {/* §4. Not branch-scoped like the others: the panel lists every courier across
                branches, and a manager triaging a stuck delivery needs to see all of them. */}
            {courierDispatcherOpen && (
                <Dialog
                    fullScreen
                    open={courierDispatcherOpen}
                    onClose={onCourierDispatcherClose}
                    PaperProps={{ sx: { backgroundColor: '#fbfaf6' } }}
                >
                    {/* The same bar every other management screen opens with, rather than a bare
                        DialogTitle — this panel used to be the one place that looked borrowed. */}
                    <ManagementTopBar title="Delivery" onBack={onCourierDispatcherClose} />
                    <CourierDispatcherPanel />
                </Dialog>
            )}
        </>
    );
}
