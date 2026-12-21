import { logger } from "../../../../shared/utils/logger";
import {
    Box,
    ButtonBase,
    FormControl,
    IconButton,
    InputLabel,
    MenuItem,
    Select,
    SelectChangeEvent,
    Typography,
    useMediaQuery,
    useTheme,
} from "@mui/material";
import {useState} from "react";
import type {ReactNode} from "react";
import MenuIcon from "@mui/icons-material/Menu";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import {updateWorkload} from "../../../../shared/api/public";
import MyProfileDrawer from "../../discipline/components/MyProfileDrawer";
import {BranchSelectorComponent} from "../../_shared/components/BranchSelectorComponent";
import AdminNavDrawer from "../../_shared/components/AdminNavDrawer";
import {ADMIN_TOPBAR_CONTROL_FONT_WEIGHT, ADMIN_TOPBAR_CONTROL_RADIUS} from "../../_shared/components/adminStyles";
import {KeetaStorePills, canSeeKeetaStorePill} from "../../keeta/store/KeetaStorePills";
import {StaffRoles, hasCityAccess} from "../../../auth/types";
import type { StaffRoles as StaffRolesType } from '../../../auth/types';
import type { WorkloadLevel } from '../../../order/types';
import type { IBranch } from '../../inventory/types';
import type { AdminTabKey } from '../../_shared/hooks/useAdminUIState';

interface AdminTopbarProps {
    onOpenHistory: () => void;
    onOpenStatistics: () => void;
    onOpenConfig: () => void;
    onGoToMenu: () => void;
    branchId: string;
    workloadLevel: WorkloadLevel | null;
    onWorkloadChange?: (level: WorkloadLevel) => void;
    adminId: number;
    onPurchaseOpen: () => void;
    onManagementPageOpen: () => void;
    cashStage: string;
    onShiftManagementPageOpen: () => void;
    shiftStage: string;
    // stage is optional because ShiftButton calls onClick() with no args;
    // mobile code calls it with a stage arg — using optional to satisfy both usages
    onCashClick: (stage?: string) => void;
    onShiftStageClick: (stage?: string) => void;
    branches?: IBranch[];
    onBranchChange: (selectedBranch: IBranch) => void;
    selectedBranch: IBranch | null;
    onBlacklistopen: () => void;
    onCashRegisterOpen: () => void;
    onAccountingOpen: () => void;
    onAccountManagerOpen: () => void;
    onWriteOffsOpen: () => void;
    onMenuEditorOpen: () => void;
    onAggregatorsOpen: () => void;
    /** Courier dispatcher panel (DELIVERY_SPEC.md §4). */
    onCourierDispatcherOpen: () => void;
    activeTab: AdminTabKey;
    onSwitchSurface: () => void;
    role: StaffRolesType | null;
    logout: () => void;
    userName: string;
    /** Workstation only: the station dropdown. Rendered when supplied, absent for every other role. */
    stationSelector?: ReactNode;
}

export default function AdminTopbar({
                                        onOpenHistory,
                                        onOpenStatistics,
                                        onOpenConfig,
                                        onGoToMenu,
                                        branchId,
                                        workloadLevel,
                                        onWorkloadChange,
                                        adminId,
                                        onPurchaseOpen,
                                        onManagementPageOpen,
                                        cashStage,
                                        onShiftManagementPageOpen,
                                        shiftStage,
                                        onCashClick,
                                        onShiftStageClick,
                                        branches = [],
                                        onBranchChange,
                                        selectedBranch,
                                        onBlacklistopen,
                                        onCashRegisterOpen,
                                        onAccountingOpen,
                                        onAccountManagerOpen,
                                        onWriteOffsOpen,
                                        onMenuEditorOpen,
                                        onAggregatorsOpen,
                                        onCourierDispatcherOpen,
                                        activeTab,
                                        onSwitchSurface,
                                        role,
                                        logout,
                                        userName,
                                        stationSelector
                                    }: AdminTopbarProps): JSX.Element {
    const [navOpen, setNavOpen] = useState<boolean>(false);
    const [profileOpen, setProfileOpen] = useState<boolean>(false);
    const theme = useTheme();
    const isMdUp = useMediaQuery(theme.breakpoints.up("md"));
    // Null on a phone or for a role that may not read the shop list: no pill, no list call, no subscription.
    const keetaBranchId = isMdUp && canSeeKeetaStorePill(role) ? branchId : null;

    const colorRed = '#E44B4C';

    const getCashStage = (stage: string): string => {
        switch (stage) {
            case "OPEN_SHIFT_CASH_CHECK":
                return "Open Cash";
            case "CLOSE_SHIFT_CASH_CHECK":
                return "Close Cash";
            default:
                return "Error cash";
        }
    }

    const getShiftStage = (stage: string): string => {
        switch (stage) {
            case "OPEN_SHIFT_EVENT":
                return "Open Shift";
            case "CLOSE_SHIFT_EVENT":
                return "Close Shift";
            default:
                return "Error";
        }
    }

    const isReviewer = role === StaffRoles.REVIEWER;
    // A workstation is a shared kitchen tablet, not a person: no profile, no work summary.
    const isWorkstation = role === StaffRoles.WORKSTATION;
    // The board is a different surface with different controls: a branch switcher and a
    // workload dial belong to the order desk and do nothing for a task board.
    const onBoard = activeTab === 'board';

    const levels: WorkloadLevel[] = ["IDLE", "BUSY", "CROWDED", "RUSH", "HEAVY_RUSH", "SLAMMED", "OVERLOADED"];

    const getWorkloadData = (workload: WorkloadLevel): string => {
        switch (workload) {
            case "IDLE":
                return "+0"
            case "BUSY":
                return "+10"
            case "CROWDED":
                return "+20"
            case "RUSH":
                return "+30"
            case "HEAVY_RUSH":
                return "+40"
            case "SLAMMED":
                return "+50"
            case "OVERLOADED":
                return "+60"
            default:
                return ""
        }
    }

    async function handleChangeWorkloadLevel(event: SelectChangeEvent): Promise<void> {
        const newLevel = event.target.value as WorkloadLevel;
        onWorkloadChange?.(newLevel);
        try {
            await updateWorkload({branchId, newLevel});
        } catch (err) {
            logger.error("Failed to update workload:", err);
        }
    }

    return (
        <Box
            sx={{
                display: "flex",
                justifyContent: "flex-end",
                alignItems: "center",
                backgroundColor: "#fbfaf6",
                gap: 1,
                px: 1,
                py: 1,
                borderBottom: "1px solid #ddd",
                position: "sticky",
                top: 0,
                zIndex: 10
            }}
        >
            {/* Who is signed in. This lived in the old overflow dropdown's trigger and was lost
                when that became a nav drawer; the drawer still shows it, but only once opened. */}
            {!isWorkstation && (
            <>
            <ButtonBase
                aria-label="My profile"
                data-testid="admin-topbar-profile-button"
                onClick={() => setProfileOpen(true)}
                sx={{display: "flex", alignItems: "center", gap: 1, minWidth: 0, pl: 0.5, textAlign: "left"}}
            >
                <PersonOutlineIcon sx={{fontSize: "1.1rem", color: "#8a8f98"}}/>
                <Box sx={{minWidth: 0}}>
                    <Typography
                        noWrap
                        sx={{fontSize: "0.9rem", fontWeight: 600, color: "#1f2430", lineHeight: 1.2}}
                        data-testid="admin-topbar-user"
                    >
                        {userName}
                    </Typography>
                    {role && (
                        <Typography
                            noWrap
                            sx={{fontSize: "0.7rem", color: "#8a8f98", textTransform: "capitalize", lineHeight: 1.2}}
                        >
                            {role.replace(/_/g, " ").toLowerCase()}
                        </Typography>
                    )}
                </Box>
            </ButtonBase>
            <MyProfileDrawer
                open={profileOpen}
                onClose={() => setProfileOpen(false)}
                userName={userName}
                role={role}
            />
            </>
            )}
            {/* The tablet has no person to name, so the corner says which kind of account it is. */}
            {isWorkstation && (
                <Typography
                    noWrap
                    data-testid="admin-topbar-workstation"
                    sx={{fontSize: "0.9rem", fontWeight: 600, color: "#1f2430", lineHeight: 1.2, pl: 0.5, minWidth: 0}}
                >
                    Workstation
                </Typography>
            )}

            <Box sx={{flexGrow: 1}}/>

            <Box sx={{display: "flex", gap: 1, alignItems: "center"}}>

                {stationSelector}
                <KeetaStorePills branchId={keetaBranchId}/>

                {hasCityAccess(role) && !onBoard && (
                    <BranchSelectorComponent
                        branches={branches}
                        onBranchChange={onBranchChange}
                        selectedBranch={selectedBranch}
                    ></BranchSelectorComponent>
                )}

                {/* Workload, Cash and Shift all mutate branch state, and the backend 403s a
                    REVIEWER on every one of them. Hide rather than let them fail on click. */}
                {!isReviewer && !onBoard && (
                    <FormControl size="small" sx={{minWidth: 80, borderColor: colorRed}}>
                        <InputLabel>Workload</InputLabel>
                        <Select
                            value={workloadLevel ?? "IDLE"}
                            onChange={handleChangeWorkloadLevel}
                            label="Workload"
                            sx={{
                                borderRadius: ADMIN_TOPBAR_CONTROL_RADIUS,
                                border: colorRed,
                                fontWeight: ADMIN_TOPBAR_CONTROL_FONT_WEIGHT,
                                textTransform: "capitalize",
                            }}
                        >
                            {levels.map((lvl) => (
                                <MenuItem key={lvl} value={lvl}>
                                    {getWorkloadData(lvl)}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                )}

                <IconButton
                    onClick={() => setNavOpen(true)}
                    size="small"
                    sx={{
                        border: "1px solid #E44B4C",
                        borderRadius: "999px",
                        padding: "4px 10px",
                        color: colorRed,
                        height: "40px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        '&:hover': {
                            backgroundColor: "#fff5f5",
                            borderColor: colorRed,
                        }
                    }}
                >
                    <MenuIcon sx={{fontSize: "16px"}}/>
                </IconButton>

                <AdminNavDrawer
                    open={navOpen}
                    onClose={() => setNavOpen(false)}
                    role={role}
                    userName={userName}
                    cashStage={cashStage}
                    shiftStage={shiftStage}
                    onCashClick={onCashClick}
                    onShiftStageClick={onShiftStageClick}
                    getCashStage={getCashStage}
                    getShiftStage={getShiftStage}
                    activeTab={activeTab}
                    handlers={{
                        onGoToMenu,
                        onShiftManagementPageOpen,
                        onOpenHistory,
                        onOpenConfig,
                        onOpenStatistics,
                        onManagementPageOpen,
                        onPurchaseOpen,
                        onCashRegisterOpen,
                        onAccountingOpen,
                        onAccountManagerOpen,
                        onWriteOffsOpen,
                        onMenuEditorOpen,
                        onAggregatorsOpen,
                        onCourierDispatcherOpen,
                        onSwitchSurface,
                        onBlacklistopen,
                        logout,
                    }}
                />
            </Box>
        </Box>
    );
}
