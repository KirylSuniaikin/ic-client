import { logger } from "../../../../shared/utils/logger";
import React, {useCallback, useEffect, useRef, useState} from "react";
import {Alert, Box, Typography, Switch, Button, ToggleButton, ToggleButtonGroup, Dialog, DialogTitle, DialogContent, DialogActions, Divider} from "@mui/material";
import { useTranslation } from "react-i18next";
import { LoadingIndicator } from "../../../../shared/components/LoadingIndicator";
import {fetchBaseAppInfo, updateAvailability} from "../../../../shared/api/public";
import {ConfirmSheet} from "../../_shared/components/ConfirmSheet";
import {ManagementTopBar} from "../../_shared/components/ManagementTopBar";
import type { MenuItem } from "../../../menu/types";
import type { AvailabilityChange } from "../../../order/types";
import type {DoughInventory, DoughType} from "../../dough/types";
import {getDoughInventory} from "../../../../shared/api/management";
import DoughSection from "../../dough/components/DoughSection";
import {StaffRoles, hasCityAccess} from "../../../auth/types";
import { MenuEditorSections } from "../../menu-editor/components/MenuEditorSections";
import ScheduleView from "./ScheduleView";
import DeliverySwitch from "./DeliverySwitch";
import DeliveryZonesSection from "./DeliveryZonesSection";
import PenaltiesView from "./PenaltiesView";
import PayrollView from "./PayrollView";
import {BranchSelectorComponent} from "../../_shared/components/BranchSelectorComponent";
import {useBranchScope} from "../../_shared/hooks/useBranchScope";
import type {IBranch} from "../../inventory/types";

interface ConfigComponentProps {
    isOpen: boolean;
    onClose: () => void;
    selectedBranch: IBranch;
    role: StaffRoles | null;
}

// Internal representation of a pending change before it's sent to the API
type ConfigChange = {
    type: 'group' | 'dough';
    name: string;
    enabled: boolean;
};

type MenuGroup = {
    name: string;
    category: string;
    is_best_seller: boolean;
    items: MenuItem[];
    enabled: boolean;
};

type DoughAvailability = Record<string, boolean>;

type ConfigTab = "Menu" | "Schedule" | "Delivery" | "Penalties" | "Payroll";

function ConfigComponent({isOpen, onClose, selectedBranch, role}: ConfigComponentProps): JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const {branches, branch: scopedBranch, setBranch: setScopedBranch, canSwitch} = useBranchScope(selectedBranch);
    const [pendingBranch, setPendingBranch] = useState<IBranch | null>(null);
    const [isLoading, setIsLoading] = useState(false)
    const [groups, setGroups] = useState<MenuGroup[]>([]);
    const [originalGroups, setOriginalGroups] = useState<MenuGroup[]>([]);
    const [originalDough, setOriginalDough] = useState<DoughAvailability>({});
    const [changes, setChanges] = useState<ConfigChange[]>([]);
    const [inventoryBuffer, setInventoryBuffer] = useState<DoughInventory>({S: 0, M: 0, L: 0, Brick: 0});
    const [inventoryDirty, setInventoryDirty] = useState(false);
    // Owned by DeliveryZonesSection, reported up: the Save button below belongs to the Menu tab
    // and must stay disabled by zone work, but the branch-switch guard must NOT ignore it -- a
    // half-drawn polygon is the most expensive thing on this screen to lose.
    const [zonesDirty, setZonesDirty] = useState(false);
    // Raised when the menu changed while the owner holds unsaved availability or dough edits, which a reload
    // would discard: the owner decides when to refresh.
    const [menuStale, setMenuStale] = useState(false);
    const [refreshConfirmOpen, setRefreshConfirmOpen] = useState(false);
    const loadSequence = useRef(0);
    const isSaveDisabled = changes.length === 0 && !inventoryDirty;
    const hasUnsavedChanges = changes.length > 0 || inventoryDirty || zonesDirty;
    // Save is enabled exactly when the Menu tab holds edits.
    const hasMenuEdits = !isSaveDisabled;
    // A silent load answers long after the render that started it, when its own closure still says "no edits":
    // it asks this ref, kept current on every render, whether the owner has started editing in the meantime.
    const hasMenuEditsRef = useRef(hasMenuEdits);
    hasMenuEditsRef.current = hasMenuEdits;
    // "Schedule" and "Delivery" are only available to MANAGER and city-level roles. Delivery
    // shares the gate rather than having one of its own: every control on it calls
    // /api/management/delivery/**, which requires exactly those roles server-side, so a
    // separate rule here could only ever be wrong in one direction.
    const showScheduleToggle =
        role === StaffRoles.MANAGER || hasCityAccess(role);
    // The menu editor writes through /api/admin/menu, which only the OWNER may call. Every other role
    // keeps exactly the Menu tab it had, and nothing of the editor mounts for them.
    const isOwner = role === StaffRoles.OWNER;
    const [activeTab, setActiveTab] = useState<ConfigTab>("Menu");
    const [doughAvailability, setDoughAvailability] = useState<DoughAvailability>({
        S: true,
        M: true,
        L: true,
        "Brick dough": true
    });

    const loadMenu = useCallback(
        async (silent: boolean): Promise<void> => {
            const sequence = ++loadSequence.current;
            // A silent load leaves the screen as it is, so the owner's open sections stay mounted while it runs.
            if (!silent) setIsLoading(true);
            try {
                // Read availability for the SAME branch we write to, so the switch states
                // reflect what saving will actually change.
                const [baseInfo, inventory] = await Promise.all([
                    fetchBaseAppInfo(null, scopedBranch.id),
                    getDoughInventory(scopedBranch.id),
                ]);
                // Only the latest load applies its answer: a slower answer for the previous branch, or for an
                // earlier reload, must not overwrite the one that came after it.
                if (sequence !== loadSequence.current) return;
                // Applying the answer now would flip back the switches the owner touched and reset the dough counts
                // they typed, while Save still holds those edits. So a silent load leaves the screen alone and raises
                // the stale alert, whose Refresh asks before discarding anything.
                if (silent && hasMenuEditsRef.current) {
                    setMenuStale(true);
                    return;
                }

                function groupItemsByName(data: MenuItem[]): MenuGroup[] {
                    const map = new Map<string, MenuGroup>();

                    data.forEach(item => {
                        if (!map.has(item.name)) {
                            map.set(item.name, {
                                name: item.name,
                                category: item.category,
                                is_best_seller: item.is_best_seller,
                                items: [],
                                enabled: false
                            });
                        }
                        map.get(item.name)!.items.push(item);
                    });

                    const groups = Array.from(map.values()).filter(group => group.items.length > 0);

                    const categoryOrder = [
                        "Pizzas",
                        "Brick Pizzas",
                        "Combo Deals",
                        "Sides",
                        "Beverages",
                        "Sauces"
                    ];

                    groups.sort((a, b) => {
                        const indexA = categoryOrder.indexOf(a.category);
                        const indexB = categoryOrder.indexOf(b.category);
                        return (indexA === -1 ? 999 : indexA) - (indexB === -1 ? 999 : indexB);
                    });

                    return groups;
                }

                const grouped = groupItemsByName(baseInfo.menu);

                const sizesAvailable: DoughAvailability = {S: false, M: false, L: false, "Brick dough": false};
                const pizzaGroups = grouped.filter(g => g.category === "Pizzas");

                ["S", "M", "L"].forEach(size => {
                    const hasAvailable = pizzaGroups.some(group =>
                        group.items.some(item => item.size === size && item.available)
                    );
                    sizesAvailable[size] = hasAvailable;
                });

                const hasBrick = grouped
                    .filter(g => g.category === "Brick Pizzas")
                    .some(group => group.items.some(item => item.available));
                sizesAvailable["Brick dough"] = hasBrick;

                const initializedGroups = grouped.map(group => ({
                    ...group,
                    enabled: group.items.some(item => item.available)
                }));

                setGroups(initializedGroups);
                setOriginalGroups(initializedGroups);
                setDoughAvailability(sizesAvailable);
                setOriginalDough(sizesAvailable);
                setInventoryBuffer(inventory);
                setMenuStale(false);

            } catch (e) {
                logger.error("Error loading menu info", e);
            } finally {
                if (sequence === loadSequence.current) setIsLoading(false);
            }
        },
        [scopedBranch.id]
    );

    useEffect(() => {
        void loadMenu(false);
    }, [loadMenu]);

    // useEffect(() => {
    //     const branchId = selectedBranch.id;
    //     if (!branchId) return;
    //
    //     let sub: StompSubscription | undefined;
    //
    //     const doSubscribe = (): void => {
    //         sub = );
    //     };
    //
    //     // If the shared socket is already connected, subscribe directly to avoid overwriting
    //     // AdminHomePage's onConnect handler. Fall back to connectSocket for the disconnected case.
    //     if (socket.connected) {
    //         doSubscribe();
    //     } else {
    //         connectSocket(doSubscribe);
    //     }
    //
    //     return () => {
    //         sub?.unsubscribe();
    //     };
    // }, [selectedBranch.id]);

    const handleToggleGroup = (name: string): void => {
        setGroups(prevGroups => {
            const newGroups = prevGroups.map(group =>
                group.name === name ? {...group, enabled: !group.enabled} : group
            );

            const original = originalGroups.find(g => g.name === name);
            const updated = newGroups.find(g => g.name === name);

            setChanges(prev => {
                const filtered = prev.filter(c => !(c.type === 'group' && c.name === name));

                if (original && updated && original.enabled !== updated.enabled) {
                    return [...filtered, {type: 'group', name, enabled: updated.enabled}];
                }
                return filtered;
            });

            return newGroups;
        });
    };

    const handleToggleDough = (size: string): void => {
        setDoughAvailability(prev => {
            const newStatus = !prev[size];

            setChanges(prevChanges => {
                const filtered = prevChanges.filter(c => !(c.type === 'dough' && c.name === size));

                if (originalDough[size] !== newStatus) {
                    return [...filtered, {type: 'dough', name: size, enabled: newStatus}];
                }
                return filtered;
            });

            return {
                ...prev,
                [size]: newStatus
            };
        });
    };

    const handleInventoryChange = (type: DoughType, value: number): void => {
        setInventoryBuffer(prev => ({...prev, [type]: value}));
        setInventoryDirty(true);
    };

    const handleSave = (): void => {
        // ConfigChange[] is passed as AvailabilityChange[] — the backend accepts both shapes
        // The types differ because the API was designed before this change tracking was introduced
        updateAvailability(
            changes as unknown as AvailabilityChange[],
            scopedBranch.id,
            inventoryDirty ? inventoryBuffer : undefined
        ).then(() => {
            setOriginalGroups(groups);
            setOriginalDough(doughAvailability);
            setChanges([]);
            setInventoryDirty(false);
            onClose();
        });
    };

    // Discard-and-switch guard: pending menu/dough edits must never silently carry across
    // a branch switch or be saved against the wrong branch (MULTIBRANCH_SPEC.md Part 3).
    const handleBranchSelectorChange = (newBranch: IBranch): void => {
        if (hasUnsavedChanges) {
            setPendingBranch(newBranch);
            return;
        }
        setScopedBranch(newBranch);
    };

    const handleDiscardAndSwitchBranch = (): void => {
        if (pendingBranch === null) return;
        setScopedBranch(pendingBranch);
        setChanges([]);
        setInventoryDirty(false);
        // zonesDirty is not cleared here: DeliveryZonesSection abandons its draft and reloads on
        // the new branch id, and reports the resulting clean state itself. Clearing it here as
        // well would race that report and could leave the flag stuck.
        setPendingBranch(null);
    };

    const handleCancelBranchSwitch = (): void => setPendingBranch(null);

    // The editor has written to the menu. With nothing unsaved here the Menu tab follows it silently;
    // otherwise a reload would discard the owner's edits, so the owner is told instead.
    const handleMenuChanged = (): void => {
        if (hasMenuEdits) {
            setMenuStale(true);
            return;
        }
        void loadMenu(true);
    };

    const handleRefreshMenu = (): void => {
        if (hasMenuEdits) {
            setRefreshConfirmOpen(true);
            return;
        }
        void loadMenu(true);
    };

    const handleConfirmRefreshMenu = (): void => {
        setRefreshConfirmOpen(false);
        setChanges([]);
        setInventoryDirty(false);
        void loadMenu(true);
    };

    // Held in a variable rather than duplicated into both branches below: the bar must survive the
    // loading state, because switching branch refetches, and replacing the whole screen would take
    // the back button and the branch selector away mid-switch — leaving no way to tell what the
    // page is doing, or to leave it.
    const topBar = (
        <ManagementTopBar
            title="Config"
            onBack={onClose}
            branchSelector={canSwitch && activeTab !== "Penalties" && activeTab !== "Payroll" ? (
                <BranchSelectorComponent
                    branches={branches}
                    selectedBranch={scopedBranch}
                    onBranchChange={handleBranchSelectorChange}
                />
            ) : undefined}
        />
    );

    if (isLoading) {
        return (
            <Box sx={{height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "#fbfaf6" }}>
                {topBar}
                <LoadingIndicator minHeight="100%" />
            </Box>
        );
    }

    // Today's Menu tab body, held in one value so the OWNER's editor can fold it into its first card while
    // every other role renders it exactly as before.
    const availabilityBody = (
        <>
            <DoughSection
                branchId={scopedBranch.id}
                inventory={inventoryBuffer}
                availability={doughAvailability}
                onInventoryChange={handleInventoryChange}
                onAvailabilityToggle={handleToggleDough}
                loading={isLoading}
            />

            <Typography variant="h5" sx={{ mt: 2, mb: 2, fontWeight: "bold" }}>
                Menu Availability
            </Typography>
            {groups.map(group => (
                <Box key={group.name} sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #eee", py: 1 }}>
                    <Typography variant="body1" sx={{ fontWeight: 500 }}>{group.name}</Typography>
                    <Switch checked={group.enabled} onChange={() => handleToggleGroup(group.name)} color="primary" />
                </Box>
            ))}
        </>
    );

    return (
        <Box sx={{height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "#fbfaf6" }}>

            {topBar}

            {/* Toggle between Menu and Schedule tabs — only visible to MANAGER/city-level roles */}
            {showScheduleToggle && (
                <Box sx={{
                    px: 1, pt: 2, pb: 1,
                    flexShrink: 0,
                    backgroundColor: "#fbfaf6",
                    overflowX: 'auto',
                    whiteSpace: 'nowrap'
                }}>
                    <ToggleButtonGroup
                        exclusive
                        value={activeTab}
                        // MUI types ToggleButtonGroup's onChange value as `any`; the buttons only
                        // emit a ConfigTab, so we narrow it back at this boundary.
                        onChange={(_, v) => v && setActiveTab(v as ConfigTab)}
                        size="small"
                        sx={{
                            columnGap: 1,
                            '& .MuiToggleButtonGroup-grouped': {
                                border: '1px solid #e0e0e0',
                                borderRadius: 999,
                                margin: 0,
                                '&:not(:first-of-type)': {
                                    marginLeft: 0,
                                    borderLeft: '1px solid #e0e0e0',
                                },
                            },
                            '& .MuiToggleButton-root': {
                                textTransform: 'none',
                                px: 2,
                            },
                            '& .MuiToggleButton-root.Mui-selected': {
                                backgroundColor: '#E44B4C',
                                color: '#fff',
                                borderColor: '#E44B4C',
                                '&:hover': {backgroundColor: '#d23c3d', borderColor: '#d23c3d'},
                            },
                        }}
                    >
                        <ToggleButton value="Menu">Menu</ToggleButton>
                        <ToggleButton value="Schedule">Schedule</ToggleButton>
                        <ToggleButton value="Delivery">Delivery</ToggleButton>
                        {hasCityAccess(role) && <ToggleButton value="Penalties">Penalties</ToggleButton>}
                        {role === StaffRoles.OWNER && <ToggleButton value="Payroll">Payroll</ToggleButton>}
                    </ToggleButtonGroup>
                </Box>
            )}

            {activeTab === "Payroll" ? (
                <Box
                    sx={{
                        flex: 1,
                        overflowY: "auto",
                        p: 2,
                        pb: 4,
                        "&::-webkit-scrollbar": { display: "none" }
                    }}
                >
                    <PayrollView />
                </Box>
            ) : activeTab === "Delivery" ? (
                <Box
                    sx={{
                        flex: 1,
                        overflowY: "auto",
                        p: 2,
                        pb: 4,
                        "&::-webkit-scrollbar": { display: "none" }
                    }}
                >
                    {/* Its own tab, not a block under Schedule. The switch answers "is this
                        kitchen delivering today" and the zones answer "where to" -- neither is a
                        question about opening hours, and the coverage map was unfindable filed
                        under a word that means something else. */}
                    <DeliverySwitch
                        branchId={scopedBranch.id}
                        deliveryEnabled={scopedBranch.deliveryEnabled}
                    />
                    <DeliveryZonesSection
                        branchId={scopedBranch.id}
                        branchLatitude={scopedBranch.latitude}
                        branchLongitude={scopedBranch.longitude}
                        branchRadiusKm={scopedBranch.deliveryRadiusKm ?? null}
                        onDirtyChange={setZonesDirty}
                    />
                </Box>
            ) : activeTab === "Penalties" ? (
                <Box
                    sx={{
                        flex: 1,
                        overflowY: "auto",
                        p: 2,
                        pb: 4,
                        "&::-webkit-scrollbar": { display: "none" }
                    }}
                >
                    <PenaltiesView />
                </Box>
            ) : activeTab === "Schedule" ? (
                <Box
                    sx={{
                        flex: 1,
                        overflowY: "auto",
                        p: 2,
                        pb: 4,
                        "&::-webkit-scrollbar": { display: "none" }
                    }}
                >
                    <ScheduleView branchId={scopedBranch.id} />
                </Box>
            ) : (
                <>
                    <Box
                        sx={{
                            flex: 1,
                            overflowY: "auto",
                            p: 2,
                            pb: 4,
                            "&::-webkit-scrollbar": { display: "none" }
                        }}
                    >
                        {isOwner ? (
                            <>
                                {menuStale && (
                                    <Alert
                                        severity="info"
                                        sx={{ mb: 2 }}
                                        data-testid="menu-stale-alert"
                                        action={
                                            <Button color="inherit" size="small" onClick={handleRefreshMenu} data-testid="menu-stale-refresh">
                                                {t("availability.refresh")}
                                            </Button>
                                        }
                                    >
                                        {t("availability.stale")}
                                    </Alert>
                                )}
                                <MenuEditorSections availability={availabilityBody} onMenuChanged={handleMenuChanged} />
                            </>
                        ) : availabilityBody}
                    </Box>

                    <Box
                        sx={{
                            p: 2,
                            backgroundColor: "#fff",
                            borderTop: "1px solid #eee",
                        }}
                    >
                        <Button
                            onClick={handleSave}
                            variant="contained"
                            fullWidth
                            disabled={isSaveDisabled}
                            sx={{
                                backgroundColor: "#E44B4C",
                                borderRadius: "999px",
                                textTransform: "none",
                                fontWeight: "bold",
                                py: 1.25,
                                fontSize: "1rem",
                                '&:hover': {
                                    backgroundColor: '#c63b3c',
                                },
                            }}>
                            {isOwner ? t("availability.save") : "Save"}
                        </Button>
                    </Box>
                </>
            )}

            <Dialog
                open={pendingBranch !== null}
                onClose={handleCancelBranchSwitch}
                PaperProps={{
                    sx: {
                        borderRadius: "14px",
                        width: 270,
                        m: 2,
                    },
                }}
            >
                <DialogTitle sx={{
                    fontSize: "13px",
                    fontWeight: 600,
                    textAlign: "center",
                    pb: 0.5,
                    pt: 2.5,
                }}>
                    Discard changes?
                </DialogTitle>
                <DialogContent sx={{ textAlign: "center", pb: 1.5 }}>
                    <Typography fontSize="13px" color="text.secondary">
                        Switching branches will discard your unsaved menu, dough and delivery-zone
                        changes. Continue?
                    </Typography>
                </DialogContent>
                <Divider />
                <DialogActions sx={{ p: 0 }}>
                    <Button
                        fullWidth
                        onClick={handleCancelBranchSwitch}
                        sx={{
                            borderRadius: 0,
                            py: 1.4,
                            fontSize: "13px",
                            color: "text.secondary",
                            fontWeight: 400,
                            borderRight: "0.5px solid",
                            borderColor: "divider",
                        }}
                    >
                        Cancel
                    </Button>
                    <Button
                        fullWidth
                        onClick={handleDiscardAndSwitchBranch}
                        sx={{
                            borderRadius: 0,
                            py: 1.4,
                            fontSize: "13px",
                            color: "#E44B4C",
                            fontWeight: 600,
                        }}
                    >
                        Discard & Switch
                    </Button>
                </DialogActions>
            </Dialog>

            {isOwner && (
                <ConfirmSheet
                    open={refreshConfirmOpen}
                    title={t("availability.refreshTitle")}
                    message={t("availability.refreshMessage")}
                    confirmLabel={t("availability.refreshConfirm")}
                    cancelLabel={t("common.keepEditing")}
                    busy={false}
                    error={null}
                    onConfirm={handleConfirmRefreshMenu}
                    onCancel={() => setRefreshConfirmOpen(false)}
                    testId="menu-refresh-sheet"
                />
            )}
        </Box>
    );
}

export default ConfigComponent;
