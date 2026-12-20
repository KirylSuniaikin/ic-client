import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge, Box, IconButton, Typography } from "@mui/material";
import ShoppingCartIcon from "@mui/icons-material/ShoppingCart";
import CloseIcon from "@mui/icons-material/Close";
import { useSearchParams, useNavigate } from "react-router-dom";
import { useMenuData } from "../domains/menu/hooks/useMenuData";
import { useCart } from "../domains/cart/hooks/useCart";
import { useCheckout } from "../domains/order/hooks/useCheckout";
import { useApplePayCheckout } from "../domains/order/hooks/useApplePayCheckout";
import { useCardCheckout } from "../domains/order/hooks/useCardCheckout";
import { useCustomerAuthUi } from "../domains/customer-auth/context/CustomerAuthUiProvider";
import { useActiveOrderIsland } from "../domains/customer-auth/hooks/useActiveOrderIsland";
import { ActiveOrderIslandPill } from "../domains/customer-auth/components/ActiveOrderIslandPill";
import { InAppBrowserNotice } from "../domains/customer-auth/components/InAppBrowserNotice";
import { usePixelTracking } from "../domains/order/hooks/usePixelTracking";
import PizzaLoader from "../domains/order-status/components/animations/PizzaLoader";
import { MenuLoadErrorPage } from "../domains/menu/components/MenuLoadErrorPage";
import MenuSections from "../domains/menu/components/MenuSections";
import { FaqSection, FAQ_SECTION_VISIBLE } from "../shared/components/FaqSection";
import HomePageModals from "./HomePageModals";
import HeroSection from "./HeroSection";
import { useScrolledAboveViewport } from "../shared/hooks/useScrolledAboveViewport";
import { useTapGuard } from "../shared/hooks/useTapGuard";
import { useImagePreloader } from "../shared/hooks/useImagePreloader";
import { useStaleBundleReload } from "../shared/hooks/useStaleBundleReload";
import { buildMenuSections, groupAvailableItemsByName, collectPreloadUrls } from "../shared/utils/menuUtils";
import { isWithinWorkingHours } from "../domains/schedule/utils/isWithinWorkingHours";
import { TextButton } from "../shared/components/typography";
import { LtrBoundary } from "../shared/components/LtrBoundary";
import { ScrollHintArrow } from "../domains/kiosk/components/ScrollHintArrow";
import { useKioskCheckout } from "../domains/kiosk/hooks/useKioskCheckout";
import { resetKioskSession } from "../domains/kiosk/utils/resetKioskSession";
import { useTripleClick } from "../domains/kiosk/hooks/useTripleClick";
import { DEFAULT_PAYMENT_METHOD } from "../domains/order/types";
import type { UseCheckoutResult } from "../domains/order/hooks/useCheckout";
import { enI18n } from "../shared/i18n";
import { isKioskSearch } from "../shared/utils/kioskMode";
import { writeChosenBranch } from "../domains/branch/utils/customerBranch";
import { useBranchSwitch } from "../domains/branch/hooks/useBranchSwitch";
import type { Group, MenuItem } from "../domains/menu/types";
import type { GroupWithCategory } from "../domains/menu/components/MenuItemCardHorizontal";
import { SeoHead } from "../shared/components/SeoHead";
import { DEFAULT_LOCATION } from "../shared/utils/restaurantLocations";
import { buildRestaurantJsonLd, buildMenuJsonLd, buildFaqJsonLd } from "../shared/utils/structuredData";
import { MENU_PAGE_FAQ } from "../shared/utils/faq";
import type { IBranch } from "../domains/management/inventory/types";

interface HomePageProps {
    userParam: string | null;
    recommendedIds: string[];
    giftId: string | null;
}

const brandRed = "#E44B4C";

// How many menu photos the loader waits on. Covers the first row or two the customer lands on;
// everything further down loads lazily behind a skeleton, so blocking on it would only make the
// loader outstay its welcome.
const PRELOAD_IMAGE_COUNT = 6;

function HomePage({ userParam, recommendedIds, giftId }: HomePageProps): JSX.Element {
    const [searchParams, setSearchParams] = useSearchParams();
    const isAdmin = searchParams.get('isAdmin') === 'true';
    const isKiosk = isKioskSearch(searchParams);
    const adminBranchId = searchParams.get('branchId');
    const isEditMode = searchParams.get('isEditMode') === 'true';
    const navigate = useNavigate();
    // Anchor at the top of the menu list; the kiosk scroll-hint arrow smooth-scrolls to it.
    const menuTopRef = useRef<HTMLDivElement>(null);
    // Kiosk runs in one long-lived tab, so sessionStorage (per-session scroll hints) would persist
    // across customers. Clear it once on kiosk start so each customer gets a fresh session. Done in
    // render (before child effects read sessionStorage), guarded by a ref so it runs only once.
    const kioskSessionCleared = useRef(false);
    if (isKiosk && !kioskSessionCleared.current) {
        kioskSessionCleared.current = true;
        try { sessionStorage.clear(); } catch { /* storage unavailable (private mode) — ignore */ }
    }
    const { t, i18n } = useTranslation(["home", "common"]);
    // Admin mode is English-only (the render is wrapped in LtrBoundary), but HomePage's own
    // useTranslation runs outside that boundary — resolve top-level strings against the English
    // instance so they aren't localized to the customer's stored Arabic preference.
    const tr = isAdmin ? enI18n.t : t;

    const { isAnyCustomerAuthPopupOpen, setMenuLocalizationData, isReviewPromptOpen } = useCustomerAuthUi();
    const activeOrderIsland = useActiveOrderIsland();

    const menu = useMenuData({ userParam, recommendedIds, giftId, isKiosk, isEditMode, searchParams, setSearchParams, isAdmin, adminBranchId });

    // Task T6 §Part A "Menu-data availability": CustomerProfilePopup/CustomerOrderDetailPopup
    // mount at the app root (outside this tree) and need the same toppings/extras/recipe data
    // to localize description text — publish it into the shared UI context instead of a second
    // useMenuData() fetch. HomePage is the only place that opens those popups (CustomerIconButton
    // lives in HeroSection, rendered below).
    useEffect(() => {
        setMenuLocalizationData({ menuData: menu.menuData, toppings: menu.toppings, extraIngredients: menu.extraIngredients });
    }, [menu.menuData, menu.toppings, menu.extraIngredients, setMenuLocalizationData]);
    const cart = useCart(menu.menuData, isAdmin, menu.extraIngredients, menu.toppings);

    // `checkout` is created after `kiosk` (the kiosk hook supplies its handleCheckout hand-off), so
    // the session reset reaches it through a ref rather than a closure over an undeclared binding —
    // the same pattern completeVerifiedCheckoutRef already uses inside useCheckout.
    const checkoutRef = useRef<UseCheckoutResult | null>(null);

    const kiosk = useKioskCheckout({
        isKiosk,
        setCartItems: cart.setCartItems,
        setCartOpen: cart.setCartOpen,
        refreshMenu: menu.refreshMenu,
        onItemsUnavailable: (names, message) => {
            checkoutRef.current?.setUnavailableItems(names);
            checkoutRef.current?.setUnavailableMessage(message);
            checkoutRef.current?.setUnavailablePopupOpen(true);
        },
        onSessionEnd: () => {
            const checkoutApi = checkoutRef.current;
            if (!checkoutApi) return;
            resetKioskSession({
                cart,
                checkout: checkoutApi,
                i18n,
                defaultPaymentMethod: DEFAULT_PAYMENT_METHOD,
                defaultOrderType: "Pick Up",
            });
        },
    });

    const checkout = useCheckout({
        isAdmin, isKiosk, isEditMode, adminBranchId,
        menuData: menu.menuData, cartItems: cart.cartItems,
        setCartItems: cart.setCartItems, setCartOpen: cart.setCartOpen,
        refreshMenu: menu.refreshMenu, navigate,
        onKioskCheckout: isKiosk ? kiosk.startPhoneStep : null,
    });
    checkoutRef.current = checkout;

    // Card and Apple Pay are chosen on the payment page after the cart, so their eligibility is
    // fetched while either is open: a guest signs in with the cart already closed.
    const checkoutOpen = cart.cartOpen || checkout.paymentPageOpen;
    const applePay = useApplePayCheckout({
        isAdmin, isKiosk,
        cartOpen: checkoutOpen, cartItems: cart.cartItems, orderType: checkout.orderType,
        setCartItems: cart.setCartItems, setCartOpen: cart.setCartOpen,
        setPaymentMethod: checkout.setPaymentMethod, setOrderType: checkout.setOrderType,
        refreshMenu: menu.refreshMenu,
        setUnavailableItems: checkout.setUnavailableItems,
        setUnavailableMessage: checkout.setUnavailableMessage,
        setUnavailablePopupOpen: checkout.setUnavailablePopupOpen,
    });

    const cardPayment = useCardCheckout({
        isAdmin, isKiosk,
        cartOpen: checkoutOpen, cartItems: cart.cartItems, orderType: checkout.orderType,
        setCartItems: cart.setCartItems, setCartOpen: cart.setCartOpen,
        setPaymentMethod: checkout.setPaymentMethod, setOrderType: checkout.setOrderType,
        refreshMenu: menu.refreshMenu,
        setUnavailableItems: checkout.setUnavailableItems,
        setUnavailableMessage: checkout.setUnavailableMessage,
        setUnavailablePopupOpen: checkout.setUnavailablePopupOpen,
    });

    // Staff re-pairing: three taps on the top of the hero video reopens the branch picker. No PIN
    // by product decision — the gesture itself is the only gate.
    const handleRepairGesture = useTripleClick(() => {
        menu.setBranchSelector(true);
    });

    // Re-entry chip (task-spec.md §6.4): a voluntary mid-session branch switch, distinct from the
    // mandatory first-visit gate above — warns about cart-item loss instead of forcing a choice.
    // Lifted out of HomePageModals: see openOverlays below — the cart pill must know.
    const [keetaOpen, setKeetaOpen] = useState(false);
    const branchSwitch = useBranchSwitch({
        cartItems: cart.cartItems,
        setCartItems: cart.setCartItems,
        refreshMenu: menu.refreshMenu,
    });

    // Entry gate (task-spec.md §6.2 step 3): persist the choice, close the gate, then reload the
    // menu — the initial fetch ran against DEFAULT_BRANCH_ID before any choice existed, mirroring
    // KioskBranchSelector's onSelect sequence in HomePageModals.tsx.
    function handleCustomerBranchSelect(branch: IBranch): void {
        writeChosenBranch(branch);
        menu.setCustomerBranchGateOpen(false);
        menu.refreshMenu();
    }

    usePixelTracking();

    // The active-order pill is position:fixed, so it stays pinned over the menu as the customer
    // scrolls. Once they scroll past the hero into the menu (menuTop reaches the viewport top),
    // hide it so the menu gets the full screen; it reappears when scrolled back up.
    const heroScrolledAway = useScrolledAboveViewport(menuTopRef);

    // The cart pill floats over the scrolling menu, right where a thumb starts a scroll.
    const guardTap = useTapGuard();

    useEffect(() => {
        if (menu.pendingInitialItems.length > 0) cart.handleAddToCart(menu.pendingInitialItems, true);
    }, [menu.pendingInitialItems]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (menu.pendingUnavailableNames.length > 0) {
            checkout.setUnavailableItems(menu.pendingUnavailableNames);
            checkout.setUnavailablePopupOpen(true);
        }
    }, [menu.pendingUnavailableNames]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (cart.cartItems.length === 0) cart.setCartOpen(false);
    }, [cart.cartItems]); // eslint-disable-line react-hooks/exhaustive-deps

    // The payment page belongs to a cart being paid for: it goes once the cart is emptied (the
    // order went through) or opened again (Back, an item gone unavailable, a dismissed reminder).
    useEffect(() => {
        if (cart.cartItems.length === 0 || cart.cartOpen) checkout.setPaymentPageOpen(false);
    }, [cart.cartItems.length, cart.cartOpen]); // eslint-disable-line react-hooks/exhaustive-deps

    // Grouping is computed above the loader gate (not after it, where it is consumed) because the
    // preloader needs the photo URLs while the loader is still up. Both helpers are pure.
    const { availableGroups, sections, pizzas, brickPizzas, beverages, sauces } = useMemo(() => {
        // Runtime groups carry category and is_best_seller (groupAvailableItemsByName's MenuGroup).
        const available = groupAvailableItemsByName(menu.menuData, isAdmin) as Parameters<typeof buildMenuSections>[0];
        const inCategory = (category: string): typeof available => available.filter(group => group.category === category);
        return {
            availableGroups: available,
            sections: buildMenuSections(available, menu.categories),
            pizzas: inCategory("Pizzas"),
            brickPizzas: inCategory("Brick Pizzas"),
            beverages: inCategory("Beverages"),
            sauces: inCategory("Sauces"),
        };
    }, [menu.menuData, menu.categories, isAdmin]);

    // Menu photos are only requested once MenuSections mounts — which used to be the instant the
    // loader disappeared, so the customer watched the cards fill in one white box at a time. Warm
    // the first screenful while the loader is still animating and hold it until they are decoded.
    const preloadUrls = useMemo(() => collectPreloadUrls(sections, PRELOAD_IMAGE_COUNT), [sections]);
    const menuImagesReady = useImagePreloader(preloadUrls);

    // Rendered ahead of the loading/error early-returns below so a crawler (or react-snap at
    // build time) still gets a title/description/JSON-LD even if it catches the page before the
    // menu fetch resolves. The Menu JSON-LD is appended once menuData actually has items.
    //
    // Title/description lean on DEFAULT_LOCATION.tagline (Detroit & Brooklyn style, 48h
    // cold-fermented dough, San Marzano tomatoes) rather than competing head-on for generic
    // "best pizza Bahrain" -- competitors (Empire, Francesco's, Secco, Cico's) already own
    // NY-style/Neapolitan, and this is IC Pizza's real point of difference in that field.
    const seoHead = !isAdmin && (
        <>
            <SeoHead
                title={`${DEFAULT_LOCATION.name} — Detroit & Brooklyn Style Pizza | Order Online, Bahrain`}
                description={`${DEFAULT_LOCATION.tagline}. Order online for pickup or delivery in ${DEFAULT_LOCATION.addressLocality}, Bahrain. Call ${DEFAULT_LOCATION.telephone}.`}
                path="/menu"
                keywords={DEFAULT_LOCATION.keywords}
                jsonLd={[
                    buildRestaurantJsonLd(DEFAULT_LOCATION),
                    ...(menu.menuData.length > 0 ? [buildMenuJsonLd(menu.menuData, DEFAULT_LOCATION)] : []),
                    buildFaqJsonLd(MENU_PAGE_FAQ),
                ]}
            />
            {/* Visually hidden, not removed: HeroSection is a video/branch-picker with no heading
                text, so the page had no <h1> at all before this. Kept off-screen rather than
                shown so it doesn't touch the hero's visual design (see DESIGN.md) -- ask design
                before making it visible. */}
            <Typography
                component="h1"
                sx={{position: 'absolute', width: '1px', height: '1px', padding: 0, margin: '-1px', overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0}}
            >
                {DEFAULT_LOCATION.name} — Detroit & Brooklyn Style Pizza, Pickup &amp; Delivery in {DEFAULT_LOCATION.addressLocality}, Bahrain
            </Typography>
        </>
    );

    /**
     * Every popup, sheet and overlay this page can put on screen.
     *
     * The cart pill below is `position: fixed` at zIndex 9999 while MUI's Drawer sits at 1200, so
     * anything missing from this list gets the pill painted across it — usually straight over the
     * buttons at the bottom of a sheet. That is exactly how the branch-switch warning lost its
     * Confirm/Cancel, and why this is one list rather than a condition repeated per consumer.
     *
     * Transient toasts (ErrorSnackbar, the delivery notice) are deliberately absent: they sit at
     * the top, auto-dismiss, and hiding the pill for them would make it flicker.
     */
    const openOverlays: boolean[] = [
        cart.pizzaPopupOpen,
        cart.comboPopupOpen,
        cart.genericPopupOpen,
        cart.pizzaComboPopupOpen,
        cart.detroitComboPopupOpen,
        cart.baguettePizzaPopupOpen,
        cart.cartOpen,
        checkout.paymentPageOpen,
        cart.closedPopup,
        cart.upsellPopupOpen,
        checkout.phonePopupOpen,
        checkout.adminOrderDetailsPopUp,
        checkout.unavailablePopupOpen,
        checkout.isCrossSellOpen,
        checkout.pickUpReminder,
        checkout.showOrderConfirmed,
        // DeliveryCheckoutDrawer, plus the address picker and confirm sheet it opens.
        checkout.pendingDeliveryOrder !== null,
        keetaOpen,
        isAnyCustomerAuthPopupOpen,
        kiosk.isSheetOpen,
        menu.customerBranchGateOpen,
        Boolean(menu.branchSelector),
        branchSwitch.pickerOpen,
        branchSwitch.warningOpen,
    ];

    const noPopupOpen = !openOverlays.some(Boolean);

    // A reload drops the in-memory cart and aborts whatever payment step is in flight, so a newer
    // build is only picked up on a bare customer menu. Staff POS and the kiosk never reload on their
    // own. Beyond the overlay list: the payment drawers and Apple Pay stay busy while a charge is
    // pending, the BenefitPay QR opens only after the cart has already been emptied, and the review
    // ask is mounted at the app root. The full-page gateway redirects look safe from here; they
    // mark the page as leaving, which the hook honours.
    const staleBundleReloadSafe =
        !isAdmin && !isKiosk && noPopupOpen && !isReviewPromptOpen &&
        cart.cartItems.length === 0 &&
        !checkout.checkoutLoading &&
        checkout.walletSession === null &&
        !cardPayment.drawerOpen && !cardPayment.busy &&
        !applePay.busy && !applePay.reminderOpen;
    useStaleBundleReload(staleBundleReloadSafe);

    if (menu.loading || checkout.checkoutLoading || !menuImagesReady) return <>{seoHead}<PizzaLoader /></>;
    if (menu.error) {
        return (
            <>
                {seoHead}
                <MenuLoadErrorPage
                    title={tr("home:connectionError.title")}
                    message={tr("home:connectionError.message")}
                    reloadLabel={tr("home:connectionError.reload")}
                />
            </>
        );
    }

    localStorage.setItem("availableMenuGroups", JSON.stringify(availableGroups));

    function handleOpenCart(): void {
        if (!isWithinWorkingHours(menu.workingHours) && !isAdmin) cart.setClosedPopupOpen(true);
        else cart.setCartOpen(true);
    }

    function handleOpenPopup(item: Group | MenuItem): void {
        const menuItem = item as MenuItem;
        if (menuItem.category === "Pizzas") {
            cart.setPopupGroup(item); cart.setPizzaPopupOpen(true);
        } else if (menuItem.category === "Combo Deals") {
            if (menuItem.name === "Pizza Combo") {
                cart.setPopupGroup(menu.menuData.filter(m => m.name === menuItem.name && m.category === "Combo Deals"));
                cart.setPizzaComboPopupOpen(true);
            } else if (menuItem.name === "Detroit Combo") {
                cart.setPopupGroup(item); cart.setDetroitComboPopupOpen(true);
            }
        } else if (menuItem.category === "Baguette Pizzas") {
            cart.setPopupGroup(item); cart.setBaguettePizzaPopupOpen(true);
        } else {
            cart.setPopupGroup(item); cart.setGenericPopupOpen(true);
        }
    }

    // Kept as its own name because ScrollHintArrow reads it; the two are now exact complements.
    const anyPopupOpen = !noPopupOpen;

    // When a customer has an active order the homepage top area collapses to just the
    // Live-Activity card — the branch header + account/language cluster are hidden so the
    // card stands alone (like the iOS Dynamic Island reference).
    const hasActiveOrder = activeOrderIsland.isVisible && activeOrderIsland.activeOrder !== null;
    const showActiveOrderCard = noPopupOpen && hasActiveOrder;

    // Staff ordering (admin mode) is English-only and must not invert when an Arabic preference
    // is stored in localStorage; the customer-facing flow stays language-dependent (RTL for Arabic).
    const content = (
        <Box sx={{ backgroundColor: "#fbfaf6" }}>
            {seoHead}
            {showActiveOrderCard && !heroScrolledAway && activeOrderIsland.activeOrder && (
                <ActiveOrderIslandPill
                    branchName={activeOrderIsland.activeOrder.branchName}
                    orderNumber={activeOrderIsland.activeOrder.orderNumber}
                    status={activeOrderIsland.status}
                    orderType={activeOrderIsland.activeOrder.type}
                    timeLeft={activeOrderIsland.timeLeft}
                    arrivalTimeLeft={activeOrderIsland.arrivalTimeLeft}
                    rideProgress={activeOrderIsland.rideProgress}
                    riderSlots={activeOrderIsland.riderSlots}
                    onClick={activeOrderIsland.handleClick}
                />
            )}
            {/* Storefront only. Gated on the active order itself rather than on the card being
                shown: the card floats over this spot, and following its popup-driven toggling would
                shift the page under every sheet. */}
            {!isAdmin && !isKiosk && !hasActiveOrder && <InAppBrowserNotice />}
            {!isAdmin && <HeroSection isKiosk={isKiosk} branches={menu.availableBranches} workingHours={menu.workingHours} hideTopBar={showActiveOrderCard} onAdminGesture={handleRepairGesture} onBranchClick={branchSwitch.openPicker} />}
            <Box ref={menuTopRef} />
            <MenuSections
                sections={sections}
                handleOpenPopup={handleOpenPopup as (group: GroupWithCategory, item?: MenuItem) => void}
                handleRemoveItemFromCart={cart.handleRemoveItemFromCart}
                handleAddToCart={cart.handleAddToCart}
                handleChangeQuantity={cart.handleChangeQuantity}
                cartItems={cart.cartItems}
                isAdmin={isAdmin}
            />
            {!isAdmin && FAQ_SECTION_VISIBLE && <FaqSection items={MENU_PAGE_FAQ} />}
            {isAdmin && noPopupOpen && (
                <Box sx={{ position: 'fixed', top: 16, right: 16, zIndex: 10000 }}>
                    <IconButton onClick={() => { cart.setCartItems([]); navigate('/admin/'); }} sx={{ backgroundColor: "#ffffff", boxShadow: "0 2px 6px rgba(0,0,0,0.1)", "&:hover": { backgroundColor: "#f5f5f5" } }}>
                        <CloseIcon sx={{ fontSize: 28, color: brandRed }} />
                    </IconButton>
                </Box>
            )}
            <HomePageModals
                cart={cart} checkout={checkout} applePay={applePay} cardPayment={cardPayment} menuData={menu.menuData}
                toppings={menu.toppings} extraIngredients={menu.extraIngredients}
                availableBranches={menu.availableBranches}
                isSDoughAvailable={menu.isSDoughAvailable}
                phone={menu.phone} username={menu.username}
                branchSelector={menu.branchSelector} setBranchSelector={menu.setBranchSelector}
                kiosk={kiosk}
                refreshMenu={menu.refreshMenu}
                pizzas={pizzas} brickPizzas={brickPizzas}
                beverages={beverages} sauces={sauces}
                categories={menu.categories}
                isAdmin={isAdmin} isKiosk={isKiosk} adminBranchId={adminBranchId}
                workingHours={menu.workingHours}
                customerBranchGateOpen={menu.customerBranchGateOpen}
                onCustomerBranchSelect={handleCustomerBranchSelect}
                branchSwitch={branchSwitch}
                keetaOpen={keetaOpen}
                setKeetaOpen={setKeetaOpen}
            />
            {cart.cartItems.length > 0 && noPopupOpen && (
                <Box onClick={guardTap(handleOpenCart)} sx={{ position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)", width: "70vw", maxWidth: 400, zIndex: 9999, px: 3, py: 2, display: "flex", alignItems: "center", justifyContent: "space-between", borderRadius: 999, backdropFilter: "blur(8px)", backgroundColor: "rgba(255, 255, 255, 0.7)", boxShadow: "0px 4px 12px rgba(0, 0, 0, 0.1)", cursor: "pointer", "&:hover": { backgroundColor: "rgba(255, 255, 255, 0.8)" } }}>
                    {cart.totalPrice !== "0.00" && <Box sx={{ flexGrow: 1, textAlign: "center" }}><TextButton sx={{ fontWeight: 600, color: "#000", fontSize: "1.1rem" }}>{cart.totalPrice} {tr("common:currency")}</TextButton></Box>}
                    <Badge badgeContent={cart.cartItems.length} color="error" sx={{ "& .MuiBadge-badge": { fontSize: "12px", height: "22px", minWidth: "22px", backgroundColor: brandRed, color: "white", top: 2, right: 2 } }}>
                        <ShoppingCartIcon sx={{ color: brandRed, fontSize: 32 }} />
                    </Badge>
                </Box>
            )}
            {isKiosk && !anyPopupOpen && <ScrollHintArrow targetRef={menuTopRef} />}
        </Box>
    );

    return isAdmin ? <LtrBoundary>{content}</LtrBoundary> : content;
}

export default HomePage;
