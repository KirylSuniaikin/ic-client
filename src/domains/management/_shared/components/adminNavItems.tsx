import React from "react";
import AddIcon from "@mui/icons-material/Add";
import HistoryIcon from "@mui/icons-material/History";
import ScheduleIcon from "@mui/icons-material/Schedule";
import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";
import ShoppingCartOutlinedIcon from "@mui/icons-material/ShoppingCartOutlined";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import StackedLineChartIcon from "@mui/icons-material/StackedLineChart";
import SettingsIcon from "@mui/icons-material/Settings";
import PersonOffIcon from "@mui/icons-material/PersonOff";
import TwoWheelerOutlinedIcon from "@mui/icons-material/TwoWheelerOutlined";
import ManageAccountsOutlinedIcon from "@mui/icons-material/ManageAccountsOutlined";
import ViewKanbanOutlinedIcon from "@mui/icons-material/ViewKanbanOutlined";
import DashboardOutlinedIcon from "@mui/icons-material/DashboardOutlined";
import { StaffRoles, isManagerRole } from "../../../auth/types";
import type { StaffRoles as StaffRolesType } from "../../../auth/types";
import type { AdminTabKey } from "../hooks/useAdminUIState";

export type AdminNavItem = {
    label: string;
    icon: React.ReactElement;
    onClick: () => void;
};

export type AdminNavSection = {
    title: string;
    items: AdminNavItem[];
};

// Same handler set AdminTopbar already receives as props — nothing added or removed.
export type AdminNavHandlers = {
    onGoToMenu: () => void;
    onShiftManagementPageOpen: () => void;
    onOpenHistory: () => void;
    onOpenConfig: () => void;
    onOpenStatistics: () => void;
    onManagementPageOpen: () => void;
    onPurchaseOpen: () => void;
    onCashRegisterOpen: () => void;
    onAccountingOpen: () => void;
    /** Courier dispatcher panel (DELIVERY_SPEC.md §4). */
    onCourierDispatcherOpen: () => void;
    onBlacklistopen: () => void;
    onAccountManagerOpen: () => void;
    /** Flips between the order desk and the task board. */
    onSwitchSurface: () => void;
    logout: () => void;
};

type AdminNavCandidate = Omit<AdminNavItem, "onClick"> & { onClick: (() => void) | undefined };

// A shell that offers only some rows (e.g. the COOK page) supplies only those handlers.
export type AdminNavHandlersInput = Partial<AdminNavHandlers> & Pick<AdminNavHandlers, "logout">;

/**
 * Pure derivation of the admin nav sections for a given role. Replaces the flat
 * cookBaseItems/managerItems/cookItems/supervisorItems/reviewerItems/items ternary chain that
 * used to live inline in AdminTopbar.tsx — the membership per role is unchanged, only the
 * grouping into named sections and the shape of the result (sections, not one flat array) is
 * new. Logout is intentionally not part of any section — AdminNavDrawer pins it separately.
 */
export function buildAdminNavSections(
    role: StaffRolesType | null,
    handlers: AdminNavHandlersInput,
    activeTab: AdminTabKey = "orders"
): AdminNavSection[] {
    const isReviewer = role === StaffRoles.REVIEWER;
    const isCook = role === StaffRoles.COOK;
    const isWorkstation = role === StaffRoles.WORKSTATION;

    // Mirrors the former reviewerItems / cookItems / managerItems membership
    // (minus Logout, which is no longer part of the flat/sectioned item list).
    // A kitchen tablet (WORKSTATION) only runs the order desk; a COOK's personal account only
    // reaches its own shifts. Both sets match what the backend allowlists for the role.
    const visibleLabels: Set<string> = isReviewer
        ? new Set(["Order History"])
        : isWorkstation
            ? new Set(["New Order", "Order History"])
            : isCook
                ? new Set(["Shifts"])
                : new Set([
                    "New Order", "Shifts", "Order History", "Statistics", "Config",
                    "Inventory", "Purchase", "Cash Register", "Accounting", "Blacklist",
                    // Manager-and-up only, matching the backend gate on /api/staff/**. A COOK
                    // reaching it would only be 403'd.
                    "Account Manager",
                    // Manager-and-up, matching the backend gate on /api/management/delivery/**.
                    "Delivery",
                ]);

    // One toggle, not two rows: whichever surface you are NOT on is the one worth offering. The
    // board is manager-and-up only, which is the same gate AdminHomePage puts on rendering it --
    // below that the row would switch to a surface that never appears.
    const onSwitchSurface = handlers.onSwitchSurface;
    const surfaceToggle: AdminNavItem[] = isManagerRole(role) && onSwitchSurface
        ? [activeTab === "board"
            ? {label: "Order Board", icon: <DashboardOutlinedIcon fontSize="small"/>, onClick: onSwitchSurface}
            : {label: "Task Board", icon: <ViewKanbanOutlinedIcon fontSize="small"/>, onClick: onSwitchSurface}]
        : [];

    const operations: AdminNavCandidate[] = [
        {label: "New Order", icon: <AddIcon fontSize="small"/>, onClick: handlers.onGoToMenu},
        {label: "Order History", icon: <HistoryIcon fontSize="small"/>, onClick: handlers.onOpenHistory},
        {label: "Shifts", icon: <ScheduleIcon fontSize="small"/>, onClick: handlers.onShiftManagementPageOpen},
        // Operations, not Management: dispatching a rider is something a manager does DURING
        // service, alongside the order board -- not a setting they configure once.
        {label: "Delivery", icon: <TwoWheelerOutlinedIcon fontSize="small"/>, onClick: handlers.onCourierDispatcherOpen},
    ];

    const money: AdminNavCandidate[] = [
        {label: "Cash Register", icon: <ReceiptLongIcon fontSize="small"/>, onClick: handlers.onCashRegisterOpen},
        {label: "Purchase", icon: <ShoppingCartOutlinedIcon fontSize="small"/>, onClick: handlers.onPurchaseOpen},
        {label: "Accounting", icon: <AccountBalanceWalletOutlinedIcon fontSize="small"/>, onClick: handlers.onAccountingOpen},
    ];

    const management: AdminNavCandidate[] = [
        {label: "Inventory", icon: <Inventory2OutlinedIcon fontSize="small"/>, onClick: handlers.onManagementPageOpen},
        {label: "Statistics", icon: <StackedLineChartIcon fontSize="small"/>, onClick: handlers.onOpenStatistics},
        {label: "Config", icon: <SettingsIcon fontSize="small"/>, onClick: handlers.onOpenConfig},
        {label: "Blacklist", icon: <PersonOffIcon fontSize="small"/>, onClick: handlers.onBlacklistopen},
        {label: "Account Manager", icon: <ManageAccountsOutlinedIcon fontSize="small"/>, onClick: handlers.onAccountManagerOpen},
    ];

    // A row is built only if its label is allowed for the role AND its handler was supplied.
    const filterByRole = (items: AdminNavCandidate[]): AdminNavItem[] =>
        items.flatMap(({onClick, ...item}) =>
            visibleLabels.has(item.label) && onClick ? [{...item, onClick}] : []
        );

    return [
        // The surface toggle bypasses filterByRole: its own gate is isManagerRole, and it carries
        // no fixed label to allowlist -- the label is what changes.
        {title: "Operations", items: [...surfaceToggle, ...filterByRole(operations)]},
        {title: "Money", items: filterByRole(money)},
        {title: "Management", items: filterByRole(management)},
    ];
}
