import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React, { useState } from "react";
import { render, screen, fireEvent, waitFor, act, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { HistoryDateRange, Order } from "../../../order/types";
import { StaffRoles } from "../../../auth/types";
import type { AuthContextType } from "../../../auth/types";
import type { UseOrderHistoryResult } from "../hooks/useOrderHistory";
import type { IBranch } from "../../inventory/types";

// OrderCard opens the order-edit popup, which reaches the menu popups and PizzaLoader; lottie-web
// obtains a real 2D canvas context at import time, which jsdom does not provide.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));
// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/public.ts
jest.mock("../../../../shared/api/public");
// The hook owns all fetch/pagination/search logic; the component test controls it directly.
jest.mock("../hooks/useOrderHistory");
// OrderCard asks who is signed in (only a manager may cancel a Keeta order) and Keeta for that cancel.
jest.mock("../../../auth/context/AuthProvider");
jest.mock("../../../../shared/api/keetaOrders");

import * as publicApi from "../../../../shared/api/public";
import { cancelKeetaOrder, fetchKeetaOrder } from "../../../../shared/api/keetaOrders";
import { useAuth } from "../../../auth/context/AuthProvider";
import { useOrderHistory } from "../hooks/useOrderHistory";
import HistoryComponent from "./HistoryComponent";
import "../../../../shared/i18n";
import { emotionRulesFor } from "../../couriers/components/emotionRules.testutil";
import { KeetaOrderFeedContext } from "../../keeta/orders/KeetaOrderFeedContext";
import {
    makeKeetaActionResult,
    makeKeetaOrderFeed,
    makeKeetaOrderState,
} from "../../keeta/orders/keetaOrderFixtures.testutil";

// __mocks__/public.ts (owned by Phase 2) only exports what useAdminOrders/useOrderHistory
// tests need, so it has no deleteOrder/updateOrderStatus — OrderCard/useDeleteOrder reach
// for those at call time (not at import time), so patching them onto the already-mocked
// module object here is sufficient without touching that shared mock file.
const mockDeleteOrder = jest.fn<Promise<void>, [string]>();
const mockUpdateOrderStatus = jest.fn<Promise<void>, [unknown]>();
(publicApi as unknown as { deleteOrder: unknown }).deleteOrder = mockDeleteOrder;
(publicApi as unknown as { updateOrderStatus: unknown }).updateOrderStatus = mockUpdateOrderStatus;

const mockUseOrderHistory = jest.mocked(useOrderHistory);
const mockGetHistory = jest.mocked(publicApi.getHistory);
const mockUseAuth = jest.mocked(useAuth);
const mockCancelKeetaOrder = jest.mocked(cancelKeetaOrder);
const mockFetchKeetaOrder = jest.mocked(fetchKeetaOrder);
const mockGetOrderHistoryDetails = jest.mocked(publicApi.getOrderHistoryDetails);
// Cast: jest.requireActual returns unknown in this jest typing; the module shape is known.
const actualHistoryHook = jest.requireActual("../hooks/useOrderHistory") as typeof import("../hooks/useOrderHistory");

function makeOrder(id: string, orderNo: number): Order {
    return {
        id,
        order_no: orderNo,
        tel: "12345678",
        customer_name: "Test Customer",
        delivery_method: "Pick Up",
        payment_type: "Cash",
        address: "",
        notes: "",
        items: [],
        amount_paid: 10,
        order_type: "Pick Up",
        external_id: null,
        phone_number: "12345678",
        order_created: new Date().toISOString(),
        status: "Picked Up",
        isPaid: true,
        branch_id: "branch-1",
    };
}

// Stateful stand-in for the real hook: keeps `orders`/`searchInput`/`loading` in
// genuine React state so setOrders/setSearchInput calls made by the component are
// observable via re-render, exactly like the real hook would behave. Optionally
// exposes the `loading` setter through `loadingControl` so a test can flip it from
// true to false deterministically (reproducing the real hook's mount sequence)
// without relying on a real timer.
function makeMockHookImplementation(
    overrides: {
        initialOrders?: Order[];
        hasMore?: boolean;
        loading?: boolean;
        error?: string | null;
        loadMore?: () => void;
    } = {},
    loadingControl?: { current: ((loading: boolean) => void) | null }
): (branchId: string) => UseOrderHistoryResult {
    const loadMoreSpy = overrides.loadMore ?? jest.fn();

    return (): UseOrderHistoryResult => {
        const [orders, setOrders] = useState<Order[]>(overrides.initialOrders ?? []);
        const [searchInput, setSearchInput] = useState<string>("");
        const [dateRange, setDateRange] = useState<HistoryDateRange | null>(null);
        const [loading, setLoading] = useState<boolean>(overrides.loading ?? false);

        if (loadingControl) loadingControl.current = setLoading;

        return {
            orders,
            setOrders,
            loading,
            loadingMore: false,
            hasMore: overrides.hasMore ?? false,
            error: overrides.error ?? null,
            searchInput,
            setSearchInput,
            dateRange,
            setDateRange,
            loadMore: loadMoreSpy,
        };
    };
}

// Captures the callback passed to `new IntersectionObserver(cb)` so tests can fire
// it manually to simulate the sentinel scrolling into view.
let capturedObserverCallback: IntersectionObserverCallback | null = null;
let observeSpy: ReturnType<typeof jest.fn>;
let disconnectSpy: ReturnType<typeof jest.fn>;

class FakeIntersectionObserver implements IntersectionObserver {
    readonly root: Element | Document | null = null;
    readonly rootMargin: string = "";
    readonly thresholds: ReadonlyArray<number> = [];

    constructor(callback: IntersectionObserverCallback) {
        capturedObserverCallback = callback;
    }

    observe: (target: Element) => void = (...args) => observeSpy(...args);
    unobserve: (target: Element) => void = () => undefined;
    disconnect: () => void = (...args) => disconnectSpy(...args);
    takeRecords: () => IntersectionObserverEntry[] = () => [];
}

// No ManagementBranchScopeProvider is mounted here, so useBranchScope falls back to this
// prop unchanged (see MULTIBRANCH_SPEC.md Part 1) -- a full IBranch is needed since the
// component's prop type widened from a loose {id} shape to IBranch.
const testBranch: IBranch = {
    id: "branch-1",
    externalId: "ext-1",
    branchNo: 1,
    branchName: "Main",
    locale: "en",
    latitude: null,
    longitude: null,
};

// OrderCard calls useNavigate() unconditionally — wrap every render in a router.
function renderHistory(): ReturnType<typeof render> {
    return render(
        <MemoryRouter>
            <HistoryComponent onClose={onClose} selectedBranch={testBranch} />
        </MemoryRouter>
    );
}

const onClose = jest.fn<void, []>();

function authValue(role: StaffRoles | null): AuthContextType {
    return {
        branchId: "branch-1",
        username: "test-user",
        fullName: "Test User",
        userId: 1,
        role,
        logout: jest.fn(),
        login: jest.fn(),
        isAuthLoading: false,
    };
}

describe("HistoryComponent", () => {

    beforeEach(() => {
        jest.clearAllMocks();
        mockUseAuth.mockReturnValue(authValue(null));
        capturedObserverCallback = null;
        observeSpy = jest.fn();
        disconnectSpy = jest.fn();
        // IntersectionObserver is not implemented in jsdom — install the fake for every test.
        (global as unknown as { IntersectionObserver: typeof IntersectionObserver }).IntersectionObserver =
            FakeIntersectionObserver as unknown as typeof IntersectionObserver;
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    describe("search icon toggle", () => {
        it("does not render a search input before the icon is clicked", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation());

            renderHistory();

            expect(screen.queryByPlaceholderText(/search by order id/i)).toBeNull();
        });

        it("reveals a search text input when the search icon button is clicked", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation());

            renderHistory();

            fireEvent.click(screen.getByRole("button", { name: /search/i }));

            expect(screen.getByPlaceholderText(/search by order id/i)).toBeTruthy();
        });

        it("shows the search-format examples on hovering the info icon", async () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation());

            renderHistory();
            fireEvent.click(screen.getByRole("button", { name: /search/i }));
            fireEvent.mouseOver(screen.getByTestId("InfoOutlinedIcon"));

            const tooltip = await screen.findByRole("tooltip");

            expect(tooltip.textContent).toContain("97311111111");
            expect(tooltip.textContent).toContain("1234");
        });

        it("lists Keeta's 15 to 16 digit order id and the phone range that leaves room for it", async () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation());

            renderHistory();
            fireEvent.click(screen.getByRole("button", { name: /search/i }));
            fireEvent.mouseOver(screen.getByTestId("InfoOutlinedIcon"));

            const tooltip = await screen.findByRole("tooltip");

            expect(tooltip.textContent).toContain("15–16 digits — full Keeta/Jahez order id — e.g. 756823555555859");
            expect(tooltip.textContent).toContain("11–14 digits, or + and the number — telephone no");
            expect(tooltip.textContent).not.toContain("16 digits — full external id");
            expect(tooltip.textContent).not.toContain("11+ digits");
        });

        it("hides the search input again when the toggle is clicked a second time", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation());

            renderHistory();

            const toggle = screen.getByRole("button", { name: /search/i });
            fireEvent.click(toggle);
            expect(screen.getByPlaceholderText(/search by order id/i)).toBeTruthy();

            fireEvent.click(toggle);
            expect(screen.queryByPlaceholderText(/search by order id/i)).toBeNull();
        });

        it("forwards typed input to the hook's setSearchInput", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation());

            renderHistory();

            fireEvent.click(screen.getByRole("button", { name: /search/i }));
            const input = screen.getByPlaceholderText(/search by order id/i);
            fireEvent.change(input, { target: { value: "John" } });

            expect(screen.getByDisplayValue("John")).toBeTruthy();
        });
    });

    describe("date range calendar", () => {
        // 19 Oct 2026, so "Last 3 months" is 19 Jul -> 19 Oct.
        beforeEach(() => {
            jest.useFakeTimers();
            jest.setSystemTime(new Date(2026, 9, 19, 12, 0));
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        function openSearch(): void {
            fireEvent.click(screen.getByRole("button", { name: /search/i }));
        }

        function applyLastThreeMonths(): void {
            fireEvent.click(screen.getByRole("button", { name: /filter by date/i }));
            fireEvent.click(screen.getByRole("button", { name: "Last 3 months" }));
            fireEvent.click(screen.getByRole("button", { name: "Apply" }));
        }

        it("shows no calendar button while the search bar is closed", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation());

            renderHistory();

            expect(screen.queryByRole("button", { name: /filter by date/i })).toBeNull();
        });

        it("shows the calendar button once the search bar is open", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation());

            renderHistory();
            openSearch();

            expect(screen.getByRole("button", { name: /filter by date/i })).toBeTruthy();
        });

        it("opens the stats' range picker, fast picks included, from the calendar button", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation());

            renderHistory();
            openSearch();
            fireEvent.click(screen.getByRole("button", { name: /filter by date/i }));

            expect(screen.getByRole("button", { name: "Last 6 months" })).toBeTruthy();
            expect(screen.getByRole("button", { name: "Apply" })).toBeTruthy();
        });

        it("shows the applied range as a chip beside the search box", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation());

            renderHistory();
            openSearch();
            applyLastThreeMonths();

            expect(screen.getByTestId("history-date-range-chip").textContent).toBe("Jul 19, 2026 — Oct 19, 2026");
        });

        it("shows no range chip before a range is applied", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation());

            renderHistory();
            openSearch();

            expect(screen.queryByTestId("history-date-range-chip")).toBeNull();
        });

        it("clears the range when the chip's close icon is pressed", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation());

            renderHistory();
            openSearch();
            applyLastThreeMonths();
            fireEvent.click(screen.getByTestId("CloseRoundedIcon"));

            expect(screen.queryByTestId("history-date-range-chip")).toBeNull();
        });

        it("clears the range along with the search text when the search bar is closed", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation());

            renderHistory();
            openSearch();
            applyLastThreeMonths();
            openSearch();
            openSearch();

            expect(screen.queryByTestId("history-date-range-chip")).toBeNull();
        });

        it("refetches page 0 for the applied range, keeping the typed search", async () => {
            mockUseOrderHistory.mockImplementation(actualHistoryHook.useOrderHistory);
            mockGetHistory.mockResolvedValue({ orders: [], hasMore: false });

            renderHistory();
            openSearch();
            fireEvent.change(screen.getByPlaceholderText(/search by order id/i), { target: { value: "Ahmed" } });
            applyLastThreeMonths();
            await act(async () => { jest.advanceTimersByTime(300); });

            expect(mockGetHistory).toHaveBeenLastCalledWith(expect.objectContaining({
                page: 0,
                filter: { type: "customerName", value: "Ahmed" },
                dateRange: { startDate: "2026-07-19", finishDate: "2026-10-19" },
            }));
        });

        it("drops the range from the next fetch once the search bar is closed", async () => {
            mockUseOrderHistory.mockImplementation(actualHistoryHook.useOrderHistory);
            mockGetHistory.mockResolvedValue({ orders: [], hasMore: false });

            renderHistory();
            openSearch();
            applyLastThreeMonths();
            await act(async () => { jest.advanceTimersByTime(300); });
            openSearch();
            await act(async () => { jest.advanceTimersByTime(300); });

            expect(mockGetHistory).toHaveBeenLastCalledWith(expect.objectContaining({
                page: 0,
                filter: { type: "none" },
                dateRange: null,
            }));
        });
    });

    describe("infinite scroll sentinel", () => {
        it("attaches the observer after the real loading=true -> false mount sequence", () => {
            const loadingControl: { current: ((loading: boolean) => void) | null } = { current: null };
            mockUseOrderHistory.mockImplementation(
                makeMockHookImplementation(
                    { initialOrders: [makeOrder("1", 11111111)], hasMore: true, loading: true },
                    loadingControl
                )
            );

            renderHistory();

            // On the first commit `loading` is true (as in the real hook). The sentinel is
            // mounted — only the list is swapped for the spinner — but the observer effect
            // early-returns while loading, so nothing is observed yet.
            expect(observeSpy).not.toHaveBeenCalled();

            // Simulate the initial page-0 fetch resolving: `loading` flips to false,
            // the sentinel mounts, and the observer must (re-)attach to it.
            act(() => { loadingControl.current?.(false); });

            expect(observeSpy).toHaveBeenCalledTimes(1);
        });

        it("observes the sentinel element via IntersectionObserver", () => {
            mockUseOrderHistory.mockImplementation(
                makeMockHookImplementation({ initialOrders: [makeOrder("1", 11111111)], hasMore: true })
            );

            renderHistory();

            expect(observeSpy).toHaveBeenCalledTimes(1);
        });

        it("calls loadMore when the sentinel becomes intersecting", () => {
            const loadMore = jest.fn<void, []>();
            mockUseOrderHistory.mockImplementation(
                makeMockHookImplementation({ initialOrders: [makeOrder("1", 11111111)], hasMore: true, loadMore })
            );

            renderHistory();

            expect(capturedObserverCallback).not.toBeNull();
            capturedObserverCallback!(
                [{ isIntersecting: true } as IntersectionObserverEntry],
                {} as IntersectionObserver
            );

            expect(loadMore).toHaveBeenCalledTimes(1);
        });

        // Owner, 19 Oct 2026: loading the next page threw the list back to its first orders. The old
        // Masonry layout showed the appended cards first in the flex order for a frame, and Chrome's
        // scroll anchoring followed the shuffle; with anchoring off the list stays where it was scrolled.
        it("keeps the list where it was scrolled when a page is appended", () => {
            mockUseOrderHistory.mockImplementation(
                makeMockHookImplementation({ initialOrders: [makeOrder("1", 11111111)], hasMore: true })
            );

            renderHistory();

            expect(emotionRulesFor(screen.getByTestId("history-scroll-list"))).toContain("overflow-anchor:none");
        });

        it("does not call loadMore when the sentinel is not intersecting", () => {
            const loadMore = jest.fn<void, []>();
            mockUseOrderHistory.mockImplementation(
                makeMockHookImplementation({ initialOrders: [makeOrder("1", 11111111)], hasMore: true, loadMore })
            );

            renderHistory();

            capturedObserverCallback!(
                [{ isIntersecting: false } as IntersectionObserverEntry],
                {} as IntersectionObserver
            );

            expect(loadMore).not.toHaveBeenCalled();
        });
    });

    describe("order grid", () => {
        // Owner, 24 Oct 2026: Masonry packed the tickets into columns, so they did not read in order.
        // They now sit in rows, and each row starts under the tallest ticket of the row above.
        it("lays the tickets out in rows, newest first, left to right", () => {
            mockUseOrderHistory.mockImplementation(
                makeMockHookImplementation({
                    initialOrders: [
                        { ...makeOrder("1", 1001), order_created: "2026-10-24T08:00:00Z" },
                        { ...makeOrder("2", 1002), order_created: "2026-10-24T10:00:00Z" },
                        { ...makeOrder("3", 1003), order_created: "2026-10-24T09:00:00Z" },
                    ],
                })
            );

            renderHistory();

            const grid = screen.getByTestId("history-order-grid");
            const rules = emotionRulesFor(grid);
            expect(rules).toContain("display:grid");
            expect(rules).toContain("grid-template-columns:repeat(4, minmax(0, 1fr))");
            // 8px between tickets both ways, as under Masonry, not the card's own 16px bottom margin.
            expect(rules).toContain("gap:8px");
            expect(rules).toMatch(/(\.css-[\w-]+)\1 ?> ?\* ?\{margin:0px;/);
            expect(Array.from(grid.children).map(card => within(card as HTMLElement).queryByText(/#100\d/)?.textContent?.trim()))
                .toEqual(["#1002", "#1003", "#1001"]);
        });
    });

    describe("history card", () => {
        const historyOrder: Order = {
            ...makeOrder("10004523", 5859),
            order_created: "2026-12-29T19:42:36",
            order_created_at: "2026-12-29T19:42:36",
            order_created_formatted: "2026-12-29 19:42",
        };

        it("shows the full date and time, to the second, under the order number", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation({ initialOrders: [historyOrder] }));

            renderHistory();

            expect(screen.getByTestId("order-history-created").textContent).toBe("29 Dec 2026, 19:42:36");
        });

        it("falls back to the card's own created time for a row without the new field", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation({
                initialOrders: [{ ...historyOrder, order_created_at: undefined, order_created: "2026-12-29T19:42" }],
            }));

            renderHistory();

            expect(screen.getByTestId("order-history-created").textContent).toBe("29 Dec 2026, 19:42:00");
        });

        it("no longer prints the Time, Date and Payment type lines", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation({ initialOrders: [historyOrder] }));

            renderHistory();

            expect(screen.queryByText("Time:")).toBeNull();
            expect(screen.queryByText("Date:")).toBeNull();
            expect(screen.queryByText(/2026-12-29 19:42/)).toBeNull();
            expect(screen.queryByText("Payment type:")).toBeNull();
        });

        it("keeps what the board card shows: number, customer, total, print and delete", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation({ initialOrders: [historyOrder] }));

            renderHistory();

            expect(screen.getByText("#5859")).toBeTruthy();
            expect(screen.getByText("Customer Info:")).toBeTruthy();
            expect(screen.getByText("10")).toBeTruthy();
            expect(screen.getByTestId("PrintIcon")).toBeTruthy();
            expect(screen.getByTestId("DeleteIcon")).toBeTruthy();
        });

        it("shows no Keeta status and loads no Keeta fees for a Keeta card in the list", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation({
                initialOrders: [{ ...historyOrder, order_type: "Keeta", external_id: "756823555555859" }],
            }));

            renderHistory();

            expect(screen.queryByTestId("keeta-order-status")).toBeNull();
            expect(mockFetchKeetaOrder).not.toHaveBeenCalled();
            expect(mockGetOrderHistoryDetails).not.toHaveBeenCalled();
        });

        it("opens the info window from the info button and only then loads fees and versions", async () => {
            mockGetOrderHistoryDetails.mockResolvedValue({ courier_name: null, delivery_address: null, versions: [] });
            mockFetchKeetaOrder.mockResolvedValue(makeKeetaOrderState({ fees: null }));
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation({
                initialOrders: [{ ...historyOrder, order_type: "Keeta", external_id: "756823555555859" }],
            }));
            renderHistory();
            expect(screen.queryByTestId("order-info-sheet")).toBeNull();

            fireEvent.click(screen.getByLabelText("Order info"));

            expect(await screen.findByText("Order #5859")).toBeTruthy();
            expect(await screen.findByTestId("order-version-created-only")).toBeTruthy();
            expect(mockGetOrderHistoryDetails).toHaveBeenCalledWith("10004523");
            expect(mockFetchKeetaOrder).toHaveBeenCalledWith(10004523);
            expect(within(screen.getByTestId("order-info-sheet")).getByText("Payment type")).toBeTruthy();
        });

        it("gives every card in the list its own info button", () => {
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation({
                initialOrders: [makeOrder("1", 1001), makeOrder("2", 1002)],
            }));

            renderHistory();

            expect(screen.getAllByLabelText("Order info")).toHaveLength(2);
        });
    });

    describe("delete order flow (regression — useDeleteOrder/OrderCard untouched)", () => {
        it("removes the order from the rendered list after confirming delete", async () => {
            mockUseOrderHistory.mockImplementation(
                makeMockHookImplementation({
                    initialOrders: [makeOrder("1", 11111111), makeOrder("2", 22222222)],
                })
            );
            mockDeleteOrder.mockResolvedValue(undefined);

            renderHistory();

            expect(screen.getByText(/11111111/)).toBeTruthy();
            expect(screen.getByText(/22222222/)).toBeTruthy();

            // Each OrderCard renders one DeleteIcon IconButton; the first one belongs
            // to order #11111111 (cards render in newest-first sorted order, and both
            // fixtures share the same order_created instant here so DOM order matches
            // insertion order).
            const deleteButtons = screen.getAllByRole("button").filter(btn =>
                btn.querySelector('[data-testid="DeleteIcon"]')
            );
            expect(deleteButtons.length).toBeGreaterThan(0);

            fireEvent.click(deleteButtons[0]);

            const confirmButton = await screen.findByRole("button", { name: /^delete$/i });
            fireEvent.click(confirmButton);

            await waitFor(() => expect(mockDeleteOrder).toHaveBeenCalledTimes(1));
            await waitFor(() => expect(screen.queryByText(/11111111/)).toBeNull());
            expect(screen.getByText(/22222222/)).toBeTruthy();
        });
    });

    // The history has no /order-cancelled frame to take a card off its list, so a card whose cancel Keeta took
    // reports it, and the list drops it.
    describe("Keeta Open-API orders", () => {
        // Keeta's id ends in 0101, which is the number the card shows.
        const keetaOrder: Order = {
            ...makeOrder("42", 42424242),
            order_type: "Keeta",
            external_id: "756823555550101",
            status: "Picked Up",
        };

        function renderWithKeetaFeed(orders: Order[]): void {
            const feed = makeKeetaOrderFeed({
                newOrders: [makeKeetaOrderState({ orderId: 42, state: "PICKED_UP", lines: null })],
            });
            mockUseOrderHistory.mockImplementation(makeMockHookImplementation({ initialOrders: orders }));
            render(
                <MemoryRouter>
                    <KeetaOrderFeedContext.Provider value={feed}>
                        <HistoryComponent onClose={onClose} selectedBranch={testBranch} />
                    </KeetaOrderFeedContext.Provider>
                </MemoryRouter>
            );
        }

        function trashOfCard(header: string): HTMLElement {
            const card = screen.getByText(header).closest(".MuiCard-root");
            if (!(card instanceof HTMLElement)) throw new Error(`no card is headed ${header}`);
            const button = within(card).getByTestId("DeleteIcon").closest("button");
            if (!(button instanceof HTMLElement)) throw new Error(`the card headed ${header} has no trash button`);
            return button;
        }

        function cancelWithReason(): void {
            fireEvent.click(screen.getByLabelText("Out of ingredients"));
            fireEvent.click(screen.getByTestId("keeta-cancel-sheet-confirm"));
        }

        it("drops a card from the list once Keeta has taken its cancel, and keeps the others", async () => {
            mockUseAuth.mockReturnValue(authValue(StaffRoles.MANAGER));
            mockCancelKeetaOrder.mockResolvedValue(makeKeetaActionResult({
                outcome: "DONE",
                action: "CANCEL",
                state: makeKeetaOrderState({ state: "CANCELLED", orderId: null, lines: null }),
            }));
            renderWithKeetaFeed([keetaOrder, makeOrder("2", 22222222)]);

            fireEvent.click(trashOfCard("#0101"));
            expect(screen.queryByRole("button", { name: /^delete$/i })).toBeNull();
            cancelWithReason();

            await waitFor(() => expect(screen.queryByText("#0101")).toBeNull());
            expect(mockCancelKeetaOrder).toHaveBeenCalledWith(42, { cancelCode: 500001 });
            expect(screen.getByText(/22222222/)).toBeTruthy();
        });

        it("keeps the card in the list when Keeta refuses the cancel", async () => {
            mockUseAuth.mockReturnValue(authValue(StaffRoles.MANAGER));
            mockCancelKeetaOrder.mockResolvedValue(makeKeetaActionResult({
                outcome: "KEETA_REJECTED",
                action: "CANCEL",
                keetaCode: 4091,
                keetaMessage: "The order has been collected",
                state: null,
            }));
            renderWithKeetaFeed([keetaOrder, makeOrder("2", 22222222)]);

            fireEvent.click(trashOfCard("#0101"));
            cancelWithReason();

            expect((await screen.findByTestId("keeta-cancel-sheet-error")).textContent)
                .toBe("Keeta refused: The order has been collected (code 4091)");
            expect(screen.getByText("#0101")).toBeTruthy();
            expect(screen.getByText(/22222222/)).toBeTruthy();
        });

        it("keeps the delete dialog for a Keeta card the feed does not know, as a scraper Keeta card always had", async () => {
            mockUseAuth.mockReturnValue(authValue(StaffRoles.MANAGER));
            mockDeleteOrder.mockResolvedValue(undefined);
            const scraperKeetaOrder: Order = {
                ...makeOrder("9", 99999999),
                order_type: "Keeta",
                external_id: "756823555550909",
                status: "Picked Up",
            };
            renderWithKeetaFeed([keetaOrder, scraperKeetaOrder]);

            fireEvent.click(trashOfCard("#0909"));

            const confirmButton = await screen.findByRole("button", { name: /^delete$/i });
            expect(screen.queryByTestId("keeta-cancel-sheet")).toBeNull();
            fireEvent.click(confirmButton);

            await waitFor(() => expect(mockDeleteOrder).toHaveBeenCalledWith("9"));
            await waitFor(() => expect(screen.queryByText("#0909")).toBeNull());
            expect(mockCancelKeetaOrder).not.toHaveBeenCalled();
            expect(screen.getByText("#0101")).toBeTruthy();
        });
    });
});
