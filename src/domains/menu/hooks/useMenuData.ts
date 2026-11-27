import { logger } from "../../../shared/utils/logger";
import { useState, useEffect, useRef, Dispatch, SetStateAction } from "react";
import { fetchBaseAppInfo, fetchPublicBranches } from "../../../shared/api/public";
import { DEFAULT_BRANCH_ID } from "../../../shared/api/client";
import { menuPhotoFor } from "../../../shared/utils/imageMap";
import type { MenuItem, ExtraIngr, Topping, CartItem, Customization, PublicMenuCategory } from "../types";
import { readSnapshotCategories } from "../../../shared/utils/menuUtils";
import {
    extrasFromCustomizations,
    parseExtrasNames,
    splitAdditionNames,
    splitNote,
    toppingsFromCustomizations,
} from "../utils/customizations";
import type { IBranch } from "../../management/inventory/types";
import type { WorkingHoursSchedule } from "../../../shared/api/management";
import type { BaseAppInfoResponse } from "../../order/types";
import { resolveKioskBranchId, readKioskBranch } from "../../kiosk/utils/kioskBranch";
import { clearChosenBranch, readChosenBranch } from "../../branch/utils/customerBranch";
import { BRANCH_ENTRY_GATE_ENABLED } from "../../branch/constants";

export interface UseMenuDataResult {
    menuData: MenuItem[];
    /** The snapshot's categories in the owner's order; null when the snapshot carries none. */
    categories: PublicMenuCategory[] | null;
    extraIngredients: ExtraIngr[];
    toppings: Topping[];
    isSDoughAvailable: boolean;
    loading: boolean;
    error: string | null;
    username: string;
    phone: string;
    availableBranches: IBranch[];
    branchSelector: boolean | null;
    setBranchSelector: Dispatch<SetStateAction<boolean | null>>;
    pendingInitialItems: CartItem[];
    pendingUnavailableNames: string[];
    refreshMenu: () => Promise<void>;
    workingHours: WorkingHoursSchedule | null;
    customerBranchGateOpen: boolean;
    setCustomerBranchGateOpen: Dispatch<SetStateAction<boolean>>;
}

interface UseMenuDataParams {
    userParam: string | null;
    recommendedIds: string[];
    giftId: string | null;
    isKiosk: boolean;
    isEditMode: boolean;
    searchParams: URLSearchParams;
    setSearchParams: (params: URLSearchParams, options?: { replace?: boolean }) => void;
    isAdmin: boolean;
    adminBranchId?: string | null;
}

function parseItemNote(rawDesc: string): string {
    // Delegate to the shared note-boundary heuristic (customizations.ts) so this stays in
    // lockstep with localizeDescription.ts, which needs the same boundary to leave the note
    // untouched during localization.
    return splitNote(rawDesc).noteText;
}

function parseExtraIngr(rawDesc: string): string[] {
    // Delegate to the shared additions parser (customizations.ts) so this stays in lockstep
    // with the grammar it emits — it already accepts both the new grouped `+(a, b)` and the
    // legacy `(+X +Y)` shape, and its regexes only ever match `+`-prefixed groups so `-(x)`
    // removal tokens can't be misread as extras.
    return parseExtrasNames(rawDesc);
}

/**
 * Rebuilds a line's extras/drizzle name lists in the shape the popups expect (plain names, one
 * list per catalog). Order responses carry no `toppings` field and pack both catalogs into a
 * single `+(a, b)` description group, so hydrating extras straight from that group dropped every
 * drizzle into the extras list — where it matched no extra-ingredient row and lost its price on
 * re-save. Prefer the structural customizations; fall back to splitting the description group.
 */
function hydrateAdditions(customizations: Customization[], rawDesc: string): { extras: string[]; toppings: string[] } {
    const structuralExtras = extrasFromCustomizations(customizations);
    const structuralToppings = toppingsFromCustomizations(customizations);
    if (structuralExtras.length > 0 || structuralToppings.length > 0) {
        return { extras: structuralExtras, toppings: structuralToppings };
    }
    return splitAdditionNames(parseExtraIngr(rawDesc));
}

function normalizeComboItem(ci: Partial<CartItem>): {
    id: number | undefined; name: string; category: string; size: string;
    quantity: number; isGarlicCrust: boolean; isThinDough: boolean;
    note: string; extraIngredients: string[]; description: string;
    customizations: Customization[];
} {
    return {
        id: ci?.id, name: ci?.name ?? "", category: ci?.category ?? "", size: ci?.size ?? "",
        quantity: ci?.quantity ?? 1, isGarlicCrust: !!ci?.isGarlicCrust, isThinDough: !!ci?.isThinDough,
        // Prefer the real note field the response now carries; fall back to parsing the legacy
        // `+<note>` tail out of description for pre-migration orders that never had it.
        note: ci?.note ?? parseItemNote(ci?.description ?? ""), extraIngredients: parseExtraIngr(ci?.description ?? ""),
        // Raw description + structural customizations pass through so combo popups can
        // re-hydrate removal state (legacy orders fall back to the `-(x)` tokens in description).
        description: ci?.description ?? "",
        customizations: ci?.customizations ?? [],
    };
}

export function useMenuData(params: UseMenuDataParams): UseMenuDataResult {
    const { userParam, recommendedIds, giftId, isKiosk, isEditMode, searchParams, setSearchParams, isAdmin, adminBranchId } = params;

    // Resolve which branch's availability to load: kiosk uses its selected branch, admin uses
    // the branch it is ordering for, edit mode inherits the order being edited's own branch
    // (forcing the picker there would let someone edit a branch-A order against branch-B's
    // catalogue), and every ordinary customer gets whatever they chose in the branch picker —
    // falling back to DEFAULT_BRANCH_ID only as a last resort (task-spec.md §6.1).
    function resolveBranchId(): string {
        if (isKiosk) return resolveKioskBranchId();
        if (isAdmin && adminBranchId) return adminBranchId;
        if (isEditMode) {
            const rawOrder = localStorage.getItem("orderToEdit");
            if (rawOrder) {
                try {
                    // JSON.parse returns unknown; shape validated by the `parsed?.branch_id` guard
                    // below, mirroring the defensive parsing of orderToEdit's `items` field further
                    // down in this same effect.
                    const parsed = JSON.parse(rawOrder) as { branch_id?: string };
                    if (parsed?.branch_id) return parsed.branch_id;
                } catch (e) {
                    logger.error("Error parsing orderToEdit for branch resolution:", e);
                }
            }
        } else {
            const chosenBranch = readChosenBranch();
            if (chosenBranch) return chosenBranch.id;
        }
        return DEFAULT_BRANCH_ID;
    }

    const [menuData, setMenuData] = useState<MenuItem[]>([]);
    const [categories, setCategories] = useState<PublicMenuCategory[] | null>(null);
    const [extraIngredients, setExtraIngredients] = useState<ExtraIngr[]>([]);
    const [toppings, setToppings] = useState<Topping[]>([]);
    const [isSDoughAvailable, setSDoughAvailable] = useState(false);
    const [workingHours, setWorkingHours] = useState<WorkingHoursSchedule | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [username, setUsername] = useState("");
    const [phone, setPhone] = useState("");
    const [availableBranches, setAvailableBranches] = useState<IBranch[]>([]);
    const [branchSelector, setBranchSelector] = useState<boolean | null>(null);
    const [pendingInitialItems, setPendingInitialItems] = useState<CartItem[]>([]);
    const [pendingUnavailableNames, setPendingUnavailableNames] = useState<string[]>([]);
    const [customerBranchGateOpen, setCustomerBranchGateOpen] = useState(false);
    // Guard against React 18 StrictMode invoking this effect twice in development,
    // which would inject the orderToEdit items into the cart more than once.
    const didInit = useRef(false);

    useEffect(() => {
        if (didInit.current) return;
        didInit.current = true;

        function applyBaseInfo(baseInfo: BaseAppInfoResponse): void {
            setMenuData(baseInfo.menu);
            setCategories(readSnapshotCategories(baseInfo.categories));
            setExtraIngredients(baseInfo.extraIngr);
            setToppings(baseInfo.toppings);
            setSDoughAvailable(baseInfo.isSDoughAvailable);
            setWorkingHours(baseInfo.workingHours ?? null);
        }

        async function load(): Promise<void> {
            try {
                setLoading(true);
                const loadedBranchId = resolveBranchId();
                let baseInfo = await fetchBaseAppInfo(userParam, loadedBranchId);
                applyBaseInfo(baseInfo);

                const branches = await fetchPublicBranches();
                setAvailableBranches(branches);

                // A branch can be switched off after a customer chose it (the Saar test branch,
                // 18 Oct 2026). Forget it, so their next order does not go to a shop nobody runs:
                // the entry gate below asks them to choose again, or, while the gate is switched
                // off, the default branch takes over.
                const storedBranch = readChosenBranch();
                if (storedBranch !== null && branches.length > 0 && !branches.some((b) => b.id === storedBranch.id)) {
                    clearChosenBranch();
                    // With the gate on, choosing a branch reloads the menu. With it off nobody is
                    // asked, so reload here, or the stock and working hours on screen stay the
                    // closed branch's while the header and checkout already say the default one.
                    const fallbackBranchId = resolveBranchId();
                    if (!BRANCH_ENTRY_GATE_ENABLED && fallbackBranchId !== loadedBranchId) {
                        baseInfo = await fetchBaseAppInfo(userParam, fallbackBranchId);
                        applyBaseInfo(baseInfo);
                    }
                }

                if (isKiosk && !readKioskBranch()) {
                    setBranchSelector(true);
                }

                // Entry gate (task-spec.md §6.2): an ordinary customer (not kiosk, not admin,
                // not editing an existing order) who has never chosen a branch must choose one
                // before reaching the menu. Switched off while there is only one branch to choose.
                if (BRANCH_ENTRY_GATE_ENABLED && !isKiosk && !isAdmin && !isEditMode && !readChosenBranch()) {
                    setCustomerBranchGateOpen(true);
                }

                let productsToAdd: MenuItem[] = [];
                let giftItem: MenuItem | null | undefined = null;

                if (recommendedIds && recommendedIds.length > 0) {
                    const targetIds = recommendedIds[0].split(",").map((id: string) => parseInt(id, 10));
                    productsToAdd = baseInfo.menu.filter((item: MenuItem) => targetIds.includes(item.id));
                }
                if (giftId) {
                    const targetGiftId = parseInt(giftId, 10);
                    giftItem = baseInfo.menu.find((item: MenuItem) => item.id === targetGiftId);
                }

                const availableItems = productsToAdd.filter(i => i.available);
                const unavItems = productsToAdd.filter(i => !i.available);
                let validGift: MenuItem | null = null;
                if (giftItem) {
                    if (!giftItem.available) unavItems.push(giftItem);
                    else validGift = giftItem;
                }

                const finalCartItems: CartItem[] = [];
                if (availableItems.length > 0) {
                    finalCartItems.push(...availableItems.map((item: MenuItem): CartItem => ({
                        id: item.id, name: item.name, size: item.size,
                        category: item.category, photo: item.photo, amount: item.price, quantity: 1,
                        isThinDough: false, isGarlicCrust: false, extraIngredients: [], toppings: [],
                        note: "", description: "", discountAmount: 0, comboItems: null,
                    })));
                }
                if (validGift) {
                    finalCartItems.push({
                        id: validGift.id, name: validGift.name, size: validGift.size,
                        category: validGift.category, photo: validGift.photo, amount: validGift.price,
                        quantity: 1, discountAmount: 100,
                        isThinDough: false, isGarlicCrust: false, extraIngredients: [], toppings: [],
                        note: "", description: "", comboItems: null,
                    });
                }
                if (finalCartItems.length > 0) setPendingInitialItems(finalCartItems);
                if (unavItems.length > 0) setPendingUnavailableNames(unavItems.map((i: MenuItem) => i.name));

                if (searchParams.has('recommended_items') || searchParams.has('gift')) {
                    searchParams.delete('recommended_items');
                    searchParams.delete('gift');
                    setSearchParams(searchParams, { replace: true });
                }

                if (baseInfo.userInfo?.name && baseInfo.userInfo.name !== "Unknown user") setUsername(baseInfo.userInfo.name);
                if (baseInfo.userInfo?.phone) setPhone(baseInfo.userInfo.phone);
            } catch (err) {
                setError(err instanceof Error ? err.message : String(err));
            } finally {
                setLoading(false);
            }
        }

        load();

        if (isEditMode) {
            const rawOrder = localStorage.getItem("orderToEdit");
            if (rawOrder) {
                try {
                    // JSON.parse returns unknown; shape validated by Array.isArray(parsed.items) below
                    const parsed = JSON.parse(rawOrder) as {
                        items: Array<{
                            id: number;
                            name: string;
                            size: string;
                            category: string;
                            isThinDough: boolean;
                            isGarlicCrust: boolean;
                            toppings: Topping[];
                            description: string;
                            note?: string;
                            quantity: number;
                            amount: number | string;
                            discountAmount?: number;
                            photo: string;
                            customizations?: Customization[];
                            comboItemTO?: Array<Partial<CartItem> & { description?: string }>;
                        }>;
                    };
                    if (Array.isArray(parsed.items)) {
                        const normalized = parsed.items.map(item => {
                            const additions = hydrateAdditions(item.customizations ?? [], item.description);
                            return {
                            ...item,
                            photo: menuPhotoFor(item.name, item.photo),
                            quantity: item.quantity || 1,
                            discountAmount: item.discountAmount ?? 0,
                            amount: parseFloat(String(item.amount)),
                            // Prefer the real note field the response now carries; fall back to
                            // parsing the legacy `+<note>` tail out of description for
                            // pre-migration orders that never had it.
                            note: item.note ?? parseItemNote(item.description),
                            extraIngredients: additions.extras,
                            // The order response carries no topping list of its own, so drizzles
                            // are recovered from the customizations (or the description group).
                            toppings: additions.toppings,
                            // Structural customizations pass through; legacy orders without them
                            // are re-hydrated by the popups from the `-(x)` description tokens.
                            customizations: item.customizations ?? [],
                            comboItems: Array.isArray(item.comboItemTO)
                                ? item.comboItemTO.map((ci: Partial<CartItem> & { description?: string }) => ({
                                    ...normalizeComboItem(ci),
                                    // ci comes from JSON.parse; photo is present at runtime but not in Partial<CartItem>
                                    photo: menuPhotoFor(ci.name, ci.photo),
                                }))
                                : [],
                            };
                        });
                        // safe because: normalized originates from JSON.parse of the orderToEdit localStorage payload,
                        // whose extraIngredients are raw strings rather than ExtraIngr[]; the cart consumes these by
                        // reference at runtime. JSON shape does not structurally overlap CartItem, so a checked double-cast is required.
                        setPendingInitialItems(prev => [...(normalized as unknown as CartItem[]), ...prev]);
                    }
                } catch (e) {
                    logger.error("Error parsing orderToEdit:", e);
                }
            }
        }
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    async function refreshMenu(): Promise<void> {
        const baseInfo = await fetchBaseAppInfo(null, resolveBranchId());
        setMenuData(baseInfo.menu);
        setCategories(readSnapshotCategories(baseInfo.categories));
    }

    return {
        menuData, categories, extraIngredients, toppings, isSDoughAvailable,
        loading, error, username, phone, availableBranches, branchSelector, setBranchSelector,
        pendingInitialItems, pendingUnavailableNames, refreshMenu, workingHours,
        customerBranchGateOpen, setCustomerBranchGateOpen,
    };
}
