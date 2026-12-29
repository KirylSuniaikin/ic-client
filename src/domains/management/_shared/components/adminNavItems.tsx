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
import DeleteSweepRoundedIcon from "@mui/icons-material/DeleteSweepRounded";
import RestaurantMenuOutlinedIcon from "@mui/icons-material/RestaurantMenuOutlined";
import StorefrontOutlinedIcon from "@mui/icons-material/StorefrontOutlined";
import SchoolOutlinedIcon from "@mui/icons-material/SchoolOutlined";
import { StaffRoles, hasCityAccess, isManagerRole } from "../../../auth/types";
import type { StaffRoles as StaffRolesType } from "../../../auth/types";
import type { AdminTabKey } from "../hooks/useAdminUIState";
import { canOpenLearn } from "../../../learning/learnAccess";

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
    /** POS write-offs: items that left stock without being sold. */
    onWriteOffsOpen: () => void;
    /** The Menu screen: the owner's whole editor; recipes, prep products and, while switched on, modifiers for managers. */
    onMenuEditorOpen: () => void;
    /** The owner's Channels screen: Keeta's stores, hours, menu sync state, history and technical settings. */
    onAggregatorsOpen: () => void;
    /** Learn: the person's own lessons, team progress and the lesson editor. */
    onLearnOpen: () => void;
    /** Flips between the order desk and the task board. */
    onSwitchSurface: () => void;
    logout: () => void;
};

type AdminNavCandidate = Omit<AdminNavItem, "onClick"> & { onClick: (() => void) | undefined };

// A shell that offers only some rows (e.g. the COOK page) supplies only those handlers.
export type AdminNavHandlersInput = Partial<AdminNavHandlers> & Pick<AdminNavHandlers, "logout">;

/**
 * Pure derivation of the admin nav sections for a given role. Replaces the flat
 * cookBaseItems/managerItems/cookItems/reviewerItems/items ternary chain that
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
    const isOwner = role === StaffRoles.OWNER;

    // Membership follows the role matrix (KITCHEN_STATIONS_SPEC section 6). A kitchen tablet
    // (WORKSTATION) runs the order desk and its own item availability (Config), and edits its own
    // branch's existing inventory reports (Inventory, no new report); a COOK's
    // personal account only reaches its own shifts; managers and up never take orders (no New
    // Order) and Accounting is the owner's alone. All sets match what the backend allowlists.
    const managerLabels: string[] = [
        "Shifts", "Order History", "Statistics", "Config",
        "Inventory", "Spoilage", "Purchase", "Cash Register", "Blacklist",
        // Manager-and-up only, matching the backend gate on /api/staff/**.
        "Account Manager",
        // Manager-and-up, matching the backend gate on /api/management/delivery/**.
        "Delivery",
    ];
    const visibleLabels: Set<string> = isReviewer
        ? new Set(["Order History"])
        : isWorkstation
            ? new Set(["New Order", "Order History", "Config", "Inventory"])
            : isCook
                ? new Set(["Shifts", "Spoilage"])
                : new Set(isOwner ? [...managerLabels, "Accounting"] : managerLabels);
    // Write-offs are for COOK and above (DECISIONS Q1), and the backend 403s a null role on
    // /api/write-offs/** -- a null role otherwise falls through to the manager set above.
    if (role === null) visibleLabels.delete("Spoilage");

    // One toggle, not two rows: whichever surface you are NOT on is the one worth offering.
    // City-level roles only: a MANAGER has neither the task board nor the order board.
    const onSwitchSurface = handlers.onSwitchSurface;
    const surfaceToggle: AdminNavItem[] = [];
    if (onSwitchSurface && hasCityAccess(role)) {
        if (activeTab === "board") {
            surfaceToggle.push({label: "Order Board", icon: <DashboardOutlinedIcon fontSize="small"/>, onClick: onSwitchSurface});
        } else {
            surfaceToggle.push({label: "Task Board", icon: <ViewKanbanOutlinedIcon fontSize="small"/>, onClick: onSwitchSurface});
        }
    }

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
        {label: "Spoilage", icon: <DeleteSweepRoundedIcon fontSize="small"/>, onClick: handlers.onWriteOffsOpen},
        {label: "Statistics", icon: <StackedLineChartIcon fontSize="small"/>, onClick: handlers.onOpenStatistics},
        {label: "Config", icon: <SettingsIcon fontSize="small"/>, onClick: handlers.onOpenConfig},
        {label: "Blacklist", icon: <PersonOffIcon fontSize="small"/>, onClick: handlers.onBlacklistopen},
        {label: "Account Manager", icon: <ManageAccountsOutlinedIcon fontSize="small"/>, onClick: handlers.onAccountManagerOpen},
    ];

    // Menu follows the gate on /api/recipes/** (managers and up). Channels is OWNER only, mirroring the
    // backend gate on /api/keeta/admin/**. Both bypass filterByRole, whose fallback set also covers a null role.
    // Like every other row, a row whose handler was not supplied is not built.
    const menuCandidates: AdminNavCandidate[] = [
        ...(isManagerRole(role)
            ? [{label: "Menu", icon: <RestaurantMenuOutlinedIcon fontSize="small"/>, onClick: handlers.onMenuEditorOpen}]
            : []),
        ...(isOwner
            ? [{label: "Channels", icon: <StorefrontOutlinedIcon fontSize="small"/>, onClick: handlers.onAggregatorsOpen}]
            : []),
    ];
    const menuRows: AdminNavItem[] = menuCandidates.flatMap(({onClick, ...item}) => onClick ? [{...item, onClick}] : []);

    // Learn is for people with their own account (learnAccess.canOpenLearn). Of the roles this drawer serves those
    // are the managers and up: the kitchen tablet and the reviewer have no lessons of their own.
    const onLearnOpen = handlers.onLearnOpen;
    const learnRows: AdminNavItem[] = onLearnOpen && canOpenLearn(role)
        ? [{label: "Learn", icon: <SchoolOutlinedIcon fontSize="small"/>, onClick: onLearnOpen}]
        : [];

    // A row is built only if its label is allowed for the role AND its handler was supplied.
    const filterByRole = (items: AdminNavCandidate[]): AdminNavItem[] =>
        items.flatMap(({onClick, ...item}) =>
            visibleLabels.has(item.label) && onClick ? [{...item, onClick}] : []
        );

    return [
        // The surface toggle bypasses filterByRole: its own gate is hasCityAccess, and it carries
        // no fixed label to allowlist -- the label is what changes.
        {title: "Operations", items: [...surfaceToggle, ...filterByRole(operations)]},
        {title: "Money", items: filterByRole(money)},
        {title: "Management", items: [...filterByRole(management), ...menuRows, ...learnRows]},
    ];
}
