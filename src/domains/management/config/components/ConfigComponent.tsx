import { logger } from "../../../../shared/utils/logger";
import React, {useCallback, useEffect, useRef, useState} from "react";
import {Box, Typography, Switch, Button, Dialog, DialogTitle, DialogContent, DialogActions, Divider} from "@mui/material";
import {StompSubscription} from "@stomp/stompjs";
import { LoadingIndicator } from "../../../../shared/components/LoadingIndicator";
import {fetchBaseAppInfo, updateAvailability} from "../../../../shared/api/public";
import {ManagementTopBar} from "../../_shared/components/ManagementTopBar";
import {SectionTabs} from "../../_shared/components/SectionTabs";
import type { MenuItem } from "../../../menu/types";
import type { AvailabilityChange } from "../../../order/types";
import type {DoughInventory, DoughType} from "../../dough/types";
import {getDoughInventory} from "../../../../shared/api/management";
import DoughSection from "../../dough/components/DoughSection";
import {StaffRoles, hasCityAccess} from "../../../auth/types";
import ScheduleView from "./ScheduleView";
import DeliverySwitch from "./DeliverySwitch";
import DoughWidgetSwitch from "./DoughWidgetSwitch";
import StationsSwitch from "./StationsSwitch";
import SoundsSection from "./SoundsSection";
import DeliveryZonesSection from "./DeliveryZonesSection";
import BranchPhotosSection from "./BranchPhotosSection";
import PenaltiesView from "./PenaltiesView";
import PayrollView from "./PayrollView";
import {BranchSelectorComponent} from "../../_shared/components/BranchSelectorComponent";
import {useBranchScope} from "../../_shared/hooks/useBranchScope";
import type {IBranch} from "../../inventory/types";
import {useTranslation} from "react-i18next";
import {describeError} from "../../_shared/utils/requestText";
import {useModifierAvailability} from "../hooks/useModifierAvailability";
import type {ModifierNotice} from "../modifierAvailabilityTypes";
import {ModifiersAvailabilitySection, countModifierRows} from "./ModifiersAvailabilitySection";
import {useLegacyModifierAvailability} from "../hooks/useLegacyModifierAvailability";
import {LegacyModifiersAvailabilitySection, countLegacyModifierRows} from "./LegacyModifiersAvailabilitySection";
import {useModifierGroupsFeature} from "../../_shared/hooks/useModifierGroupsFeature";
import {FoldableCard} from "../../_shared/components/FoldableCard";
import {ModifierSaveNotices} from "./ModifierSaveNotices";
import {ConfirmSheet} from "../../_shared/components/ConfirmSheet";
import {useDryRunConfirm} from "../../menu-editor/hooks/useDryRunConfirm";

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

type ConfigTab = "Menu" | "Schedule" | "Delivery" | "Photos" | "Penalties" | "Payroll" | "Sounds";

function ConfigComponent({isOpen, onClose, selectedBranch, role}: ConfigComponentProps): JSX.Element {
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
    const loadSequence = useRef(0);
    const {t} = useTranslation("menuAdmin");
    // Modifier state lives here, not in its section: the whole screen is swapped for the loading indicator
    // on a branch switch, and staged modifier changes must survive that (the hook reloads its rows by branch id).
    // With modifier groups switched off the old hook serves instead; while the flag loads neither one asks for anything.
    const feature = useModifierGroupsFeature();
    const groupModifiers = useModifierAvailability(scopedBranch.id, feature.enabled);
    const legacyModifiers = useLegacyModifierAvailability(!feature.loading && !feature.enabled);
    const modifiers = feature.enabled ? groupModifiers : legacyModifiers;
    const saveConfirm = useDryRunConfirm<boolean>();
    const [isSaving, setIsSaving] = useState(false);
    const [saveNotices, setSaveNotices] = useState<ModifierNotice[]>([]);
    // No count until the lists have loaded, and none after a failed load: a false "(0)" would read as "nothing to switch".
    const modifierRowCount = !modifiers.loaded || modifiers.loadError !== null
        ? undefined
        : feature.enabled ? countModifierRows(groupModifiers) : countLegacyModifierRows(legacyModifiers);
    const isSaveDisabled = (changes.length === 0 && !inventoryDirty && !modifiers.dirty) || isSaving;
    const hasUnsavedChanges = changes.length > 0 || inventoryDirty || modifiers.dirty || zonesDirty;
    // "Schedule" and "Delivery" are only available to MANAGER and city-level roles. Delivery
    // shares the gate rather than having one of its own: every control on it calls
    // /api/management/delivery/**, which requires exactly those roles server-side, so a
    // separate rule here could only ever be wrong in one direction.
    // A WORKSTATION is a kitchen tablet fixed to its own branch: availability only, no tab strip
    // and no picker, whatever the branch scope would otherwise allow.
    const isWorkstation = role === StaffRoles.WORKSTATION;
    const showScheduleToggle =
        !isWorkstation && (role === StaffRoles.MANAGER || hasCityAccess(role));
    const [activeTab, setActiveTab] = useState<ConfigTab>("Menu");
    const [doughAvailability, setDoughAvailability] = useState<DoughAvailability>({
        S: true,
        M: true,
        L: true,
        "Brick dough": true
    });

    const loadMenu = useCallback(
        async (): Promise<void> => {
            const sequence = ++loadSequence.current;
            setIsLoading(true);
            try {
                // Read availability for the SAME branch we write to, so the switch states
                // reflect what saving will actually change.
                const [baseInfo, inventory] = await Promise.all([
                    fetchBaseAppInfo(null, scopedBranch.id),
                    getDoughInventory(scopedBranch.id),
                ]);
                // Only the latest load applies its answer: a slower answer for the branch the user has left
                // must not overwrite the one that came after it.
                if (sequence !== loadSequence.current) return;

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

            } catch (e) {
                logger.error("Error loading menu info", e);
            } finally {
                if (sequence === loadSequence.current) setIsLoading(false);
            }
        },
        [scopedBranch.id]
    );

    useEffect(() => {
        void loadMenu();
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
        setSaveNotices([]);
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
        setSaveNotices([]);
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

    const saveItems = async (): Promise<ModifierNotice | null> => {
        if (changes.length === 0 && !inventoryDirty) return null;
        try {
            // ConfigChange[] is passed as AvailabilityChange[] — the backend accepts both shapes
            // The types differ because the API was designed before this change tracking was introduced
            await updateAvailability(
                changes as unknown as AvailabilityChange[],
                scopedBranch.id,
                inventoryDirty ? inventoryBuffer : undefined
            );
        } catch (error) {
            return {
                id: "items",
                severity: "error",
                text: t("modifierAvailability.itemsSaveFailed", {error: describeError(error, t("common.requestFailed"))}),
            };
        }
        setOriginalGroups(groups);
        setOriginalDough(doughAvailability);
        setChanges([]);
        setInventoryDirty(false);
        return null;
    };

    // Items first, then the modifiers; the screen closes only when every step was clean. A failed item
    // save stops the modifiers so a half-applied Save is never reported as done.
    const saveAll = async (): Promise<boolean> => {
        const itemFailure = await saveItems();
        if (itemFailure !== null) {
            setSaveNotices([itemFailure]);
            return false;
        }
        const result = await modifiers.save();
        setSaveNotices(result.notices);
        if (result.ok) onClose();
        return result.ok;
    };

    // The dry run goes first and nothing, items included, is written until a warning is confirmed.
    const handleSave = async (): Promise<void> => {
        if (isSaving) return;
        setIsSaving(true);
        setSaveNotices([]);
        try {
            // The dry run exists only with modifier groups on.
            if (!feature.enabled) {
                await saveAll();
                return;
            }
            await saveConfirm.run(async () => ({warnings: await groupModifiers.preview()}), saveAll);
            // A failed preview or a refused confirm writes nothing; a failed commit has already reported itself.
        } finally {
            setIsSaving(false);
        }
    };

    useEffect(() => {
        if (saveConfirm.error === null) return;
        setSaveNotices([{
            id: "preview",
            severity: "error",
            text: t("modifierAvailability.previewFailed", {error: saveConfirm.error}),
        }]);
    }, [saveConfirm.error, t]);

    const handleToggleOption = (id: number): void => {
        setSaveNotices([]);
        groupModifiers.toggleOption(id);
    };

    const handleToggleExtra = (id: number): void => {
        setSaveNotices([]);
        legacyModifiers.toggleExtra(id);
    };

    const handleToggleDrizzle = (id: number): void => {
        setSaveNotices([]);
        legacyModifiers.toggleDrizzle(id);
    };

    const handleToggleKeetaOption = (id: number): void => {
        setSaveNotices([]);
        modifiers.toggleKeetaOption(id);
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
        setSaveNotices([]);
        modifiers.discard();
        // zonesDirty is not cleared here: DeliveryZonesSection abandons its draft and reloads on
        // the new branch id, and reports the resulting clean state itself. Clearing it here as
        // well would race that report and could leave the flag stuck.
        setPendingBranch(null);
    };

    const handleCancelBranchSwitch = (): void => setPendingBranch(null);

    // Held in a variable rather than duplicated into both branches below: the bar must survive the
    // loading state, because switching branch refetches, and replacing the whole screen would take
    // the back button and the branch selector away mid-switch — leaving no way to tell what the
    // page is doing, or to leave it.
    const topBar = (
        <ManagementTopBar
            title="Config"
            onBack={onClose}
            branchSelector={canSwitch && !isWorkstation && activeTab !== "Penalties" && activeTab !== "Payroll" && activeTab !== "Sounds" ? (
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

    return (
        <Box sx={{height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "#fbfaf6" }}>

            {topBar}

            {/* Everyone gets Menu and Sounds (a device setting); the rest is for MANAGER/city-level roles */}
            {(
                <Box sx={{
                    px: 2, pt: 1, pb: 1,
                    flexShrink: 0,
                    backgroundColor: "#fbfaf6",
                    overflowX: 'auto',
                    whiteSpace: 'nowrap'
                }}>
                    <SectionTabs<ConfigTab>
                        value={activeTab}
                        onChange={setActiveTab}
                        ariaLabel="Config sections"
                        options={[
                            { value: "Menu", label: "Menu" },
                            { value: "Schedule", label: "Schedule", visible: showScheduleToggle },
                            { value: "Delivery", label: "Delivery", visible: showScheduleToggle },
                            { value: "Photos", label: "Photos", visible: showScheduleToggle },
                            { value: "Penalties", label: "Penalties", visible: hasCityAccess(role) },
                            { value: "Payroll", label: "Payroll", visible: role === StaffRoles.OWNER },
                            { value: "Sounds", label: "Sounds" },
                        ]}
                    />
                </Box>
            )}

            {activeTab === "Sounds" ? (
                <Box
                    sx={{
                        flex: 1,
                        overflowY: "auto",
                        p: 2,
                        pb: 4,
                        "&::-webkit-scrollbar": { display: "none" }
                    }}
                >
                    <SoundsSection />
                </Box>
            ) : activeTab === "Payroll" ? (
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
                    <DoughWidgetSwitch
                        branchId={scopedBranch.id}
                        doughWidgetEnabled={scopedBranch.doughWidgetEnabled}
                    />
                    {hasCityAccess(role) && (
                        <StationsSwitch
                            branchId={scopedBranch.id}
                            stationsEnabled={scopedBranch.stationsEnabled}
                        />
                    )}
                    <DeliveryZonesSection
                        branchId={scopedBranch.id}
                        branchLatitude={scopedBranch.latitude}
                        branchLongitude={scopedBranch.longitude}
                        branchRadiusKm={scopedBranch.deliveryRadiusKm ?? null}
                        onDirtyChange={setZonesDirty}
                    />
                </Box>
            ) : activeTab === "Photos" ? (
                <Box
                    sx={{
                        flex: 1,
                        overflowY: "auto",
                        p: 2,
                        pb: 4,
                        "&::-webkit-scrollbar": { display: "none" }
                    }}
                >
                    {/* The photos customers see for this branch. Its own tab for the same reason
                        Delivery has one: it is not a question about hours or couriers. The roles
                        are the ones the tab strip is shown to, which is what the backend allows. */}
                    <BranchPhotosSection branchId={scopedBranch.id} />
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
                        <DoughSection
                            branchId={scopedBranch.id}
                            inventory={inventoryBuffer}
                            availability={doughAvailability}
                            onInventoryChange={handleInventoryChange}
                            onAvailabilityToggle={handleToggleDough}
                            loading={isLoading}
                        />

                        <Box sx={{ mt: 2 }}>
                            <FoldableCard title="Menu Availability" foldable defaultExpanded={false} count={groups.length} testId="config-items-fold">
                                {groups.map(group => (
                                    <Box key={group.name} sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #eee", py: 1 }}>
                                        <Typography variant="body1" sx={{ fontWeight: 500 }}>{group.name}</Typography>
                                        <Switch checked={group.enabled} onChange={() => handleToggleGroup(group.name)} color="primary" />
                                    </Box>
                                ))}
                            </FoldableCard>
                        </Box>

                        <Box sx={{ mt: 2 }}>
                            <FoldableCard title={t("modifierAvailability.heading")} foldable defaultExpanded={false} count={modifierRowCount} testId="config-modifiers-fold">
                                {feature.loading ? (
                                    <LoadingIndicator testId="config-modifiers-loading" />
                                ) : feature.enabled ? (
                                    <ModifiersAvailabilitySection
                                        optionGroups={groupModifiers.optionGroups}
                                        keetaGroups={groupModifiers.keetaGroups}
                                        branchName={scopedBranch.branchName}
                                        allBranches={groupModifiers.allBranches}
                                        loadError={groupModifiers.loadError}
                                        disabled={isSaving}
                                        onAllBranchesChange={groupModifiers.setAllBranches}
                                        onToggleOption={handleToggleOption}
                                        onToggleKeetaOption={handleToggleKeetaOption}
                                    />
                                ) : (
                                    <LegacyModifiersAvailabilitySection
                                        extras={legacyModifiers.extras}
                                        drizzles={legacyModifiers.drizzles}
                                        keetaGroups={legacyModifiers.keetaGroups}
                                        loadError={legacyModifiers.loadError}
                                        disabled={isSaving}
                                        onToggleExtra={handleToggleExtra}
                                        onToggleDrizzle={handleToggleDrizzle}
                                        onToggleKeetaOption={handleToggleKeetaOption}
                                    />
                                )}
                            </FoldableCard>
                        </Box>
                    </Box>

                    <Box
                        sx={{
                            p: 2,
                            backgroundColor: "#fff",
                            borderTop: "1px solid #eee",
                        }}
                    >
                        <ModifierSaveNotices notices={saveNotices} />
                        <Button
                            onClick={() => void handleSave()}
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
                            Save
                        </Button>
                    </Box>
                </>
            )}

            <ConfirmSheet
                open={saveConfirm.open}
                title={t("modifierAvailability.confirmTitle")}
                message={saveConfirm.warnings.map(warning => warning.message).join(" ")}
                confirmLabel={t("modifierAvailability.confirmSave")}
                cancelLabel={t("modifierAvailability.confirmBack")}
                busy={saveConfirm.busy}
                error={null}
                onConfirm={saveConfirm.confirm}
                onCancel={saveConfirm.cancel}
                testId="config-modifier-confirm"
            />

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
        </Box>
    );
}

export default ConfigComponent;
