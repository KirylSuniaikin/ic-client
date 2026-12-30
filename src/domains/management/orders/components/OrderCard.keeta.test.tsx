import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Order } from "../../../order/types";
import { StaffRoles } from "../../../auth/types";
import type { AuthContextType } from "../../../auth/types";
import { KeetaApiError } from "../../keeta/types";
import { KeetaOrderFeedContext } from "../../keeta/orders/KeetaOrderFeedContext";
import {
    makeKeetaActionResult,
    makeKeetaOrderFeed,
    makeKeetaOrderPush,
    makeKeetaOrderState,
    makeKeetaPushEmitter,
} from "../../keeta/orders/keetaOrderFixtures.testutil";
import type { KeetaOrderFeed, KeetaOrderStateTO } from "../../keeta/orders/types";
import { logger } from "../../../../shared/utils/logger";

// Reaches OrderCard, whose order-edit popup imports PizzaLoader; lottie-web obtains a real 2D canvas
// context at import time, which jsdom does not provide.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));

// Factoryless jest.mock(), as OrderCard.test.tsx does: the shared mock of the public API, the automock of the
// Keeta orders API, and an automocked sign-in whose role each test sets.
jest.mock("../../../../shared/api/public");
jest.mock("../../../../shared/api/keetaOrders");
jest.mock("../../../auth/context/AuthProvider");

import { cancelKeetaOrder, fetchKeetaOrder } from "../../../../shared/api/keetaOrders";
import { useAuth } from "../../../auth/context/AuthProvider";
import OrderCard from "./OrderCard";

const mockCancelKeetaOrder = jest.mocked(cancelKeetaOrder);
const mockFetchKeetaOrder = jest.mocked(fetchKeetaOrder);
const mockUseAuth = jest.mocked(useAuth);

// Keeta's id for the order ends in 0101: the number the card shows, and the sheet's title.
const KEETA_EXTERNAL_ID = "756823555550101";
const NOT_A_MANAGER = "Only a manager can cancel a Keeta order";

function authValue(role: StaffRoles | null): AuthContextType {
    return {
        branchId: "branch-1",
        username: "sara",
        fullName: null,
        userId: 7,
        role,
        logout: jest.fn(),
        login: jest.fn(),
        isAuthLoading: false,
    };
}

function makeOrder(overrides: Partial<Order> = {}): Order {
    return {
        id: "42",
        order_no: 101,
        tel: "12345678",
        customer_name: "Test Customer",
        delivery_method: "Pick Up",
        payment_type: "Card",
        address: "",
        notes: "",
        items: [],
        amount_paid: 9.48,
        order_type: "Keeta",
        external_id: KEETA_EXTERNAL_ID,
        phone_number: "12345678",
        order_created: "2026-10-23T12:00:00",
        status: "Kitchen Phase",
        isPaid: true,
        branch_id: "branch-1",
        estimation: 15,
        ...overrides,
    };
}

// A feed that knows the order, as the real one does once the order is accepted.
function feedWith(stateOverrides: Partial<KeetaOrderStateTO> = {}): KeetaOrderFeed {
    return makeKeetaOrderFeed({
        newOrders: [makeKeetaOrderState({ orderId: 42, state: "ACCEPTED", lines: null, ...stateOverrides })],
    });
}

// The mocks' types are inferred from jest.fn: no @types/jest here, so `jest.Mock<…>` cannot be written out.
function renderCard(order: Order, feed: KeetaOrderFeed | undefined, isHistory = false) {
    const onDeleteClick = jest.fn<void, [Order]>();
    const onKeetaCancelled = jest.fn<void, [Order]>();
    const card = (
        <MemoryRouter>
            <OrderCard
                order={order}
                onDeleteClick={onDeleteClick}
                onKeetaCancelled={onKeetaCancelled}
                isHistory={isHistory}
            />
        </MemoryRouter>
    );
    render(
        feed === undefined ? card : <KeetaOrderFeedContext.Provider value={feed}>{card}</KeetaOrderFeedContext.Provider>
    );
    return { onDeleteClick, onKeetaCancelled };
}

function clickTrash(): void {
    const button = screen.getByTestId("DeleteIcon").closest("button");
    if (!(button instanceof HTMLButtonElement)) throw new Error("the card has no trash button");
    fireEvent.click(button);
}

function chooseReason(label: string): void {
    fireEvent.click(screen.getByLabelText(label));
}

function confirmButton(): HTMLButtonElement {
    const button = screen.getByTestId("keeta-cancel-sheet-confirm");
    if (!(button instanceof HTMLButtonElement)) throw new Error("the sheet's confirm is not a button");
    return button;
}

beforeEach(() => {
    mockUseAuth.mockReturnValue(authValue(StaffRoles.MANAGER));
    mockCancelKeetaOrder.mockResolvedValue(makeKeetaActionResult({ outcome: "DONE", action: "CANCEL" }));
});

describe("OrderCard — a card Keeta's feed does not know", () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date("2026-10-23T09:00:00Z"));
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it("renders the same text with a feed that knows nothing of it as with no provider at all", () => {
        const { container: bareContainer, unmount } = render(
            <MemoryRouter>
                <OrderCard order={makeOrder()} onDeleteClick={jest.fn()} />
            </MemoryRouter>
        );
        const withoutProvider = bareContainer.textContent;
        const buttonsWithoutProvider = screen.getAllByRole("button").length;
        unmount();

        const { container: fedContainer } = render(
            <MemoryRouter>
                <KeetaOrderFeedContext.Provider value={makeKeetaOrderFeed()}>
                    <OrderCard order={makeOrder()} onDeleteClick={jest.fn()} />
                </KeetaOrderFeedContext.Provider>
            </MemoryRouter>
        );

        expect(fedContainer.textContent).toBe(withoutProvider);
        expect(screen.getAllByRole("button").length).toBe(buttonsWithoutProvider);
    });

    it("shows no Keeta row and no rider chip", () => {
        renderCard(makeOrder(), makeKeetaOrderFeed());

        expect(screen.queryByTestId("keeta-card-details")).toBeNull();
        expect(screen.queryByTestId("keeta-rider-chip")).toBeNull();
        expect(screen.queryByText(/Keeta ref/)).toBeNull();
    });

    it("sends the trash to onDeleteClick, whoever taps it, as a scraper Keeta card always did", () => {
        mockUseAuth.mockReturnValue(authValue(StaffRoles.COOK));
        const order = makeOrder();
        const { onDeleteClick } = renderCard(order, makeKeetaOrderFeed());

        clickTrash();

        expect(onDeleteClick).toHaveBeenCalledTimes(1);
        expect(onDeleteClick).toHaveBeenCalledWith(order);
        expect(screen.queryByText(NOT_A_MANAGER)).toBeNull();
        expect(screen.queryByTestId("keeta-cancel-sheet")).toBeNull();
        expect(mockCancelKeetaOrder).not.toHaveBeenCalled();
    });

    it("tells an order from the feed's by its id: another order's trash still deletes, with the feed holding order 42", () => {
        const order = makeOrder({ id: "7", order_type: "Pick Up", external_id: null });
        const { onDeleteClick } = renderCard(order, feedWith());

        clickTrash();

        expect(onDeleteClick).toHaveBeenCalledTimes(1);
        expect(onDeleteClick).toHaveBeenCalledWith(order);
        expect(screen.queryByTestId("keeta-card-details")).toBeNull();
        expect(screen.queryByTestId("keeta-cancel-sheet")).toBeNull();
    });
});

describe("OrderCard — telling an Open-API order from any other", () => {
    it("asks the feed about the card's own order id", () => {
        const feed = makeKeetaOrderFeed();

        renderCard(makeOrder({ id: "42" }), feed);

        expect(feed.stateForOrder).toHaveBeenCalledWith("42");
    });

    it("recognises the order by that id, not by the external id on the card", () => {
        const order = makeOrder({ id: "42", external_id: "756823555559999" });
        renderCard(order, feedWith({ riderStatus: 20 }));

        expect(screen.getByTestId("keeta-card-details")).toBeTruthy();
    });
});

describe("OrderCard — the Keeta row of an Open-API card", () => {
    describe("the rider chip", () => {
        it.each([
            [20, "Rider assigned"],
            [25, "Rider arrived"],
            [30, "Rider collected"],
            [50, "Delivered"],
            [99, "Delivery cancelled"],
        ])("shows rider status %i as %s", (riderStatus, label) => {
            renderCard(makeOrder(), feedWith({ riderStatus, riderName: null }));

            expect(screen.getByTestId("keeta-rider-chip").textContent).toBe(label);
        });

        it("names the rider after a dot", () => {
            renderCard(makeOrder(), feedWith({ riderStatus: 30, riderName: "Ali" }));

            expect(screen.getByTestId("keeta-rider-chip").textContent).toBe("Rider collected · Ali");
        });

        it.each([[null], [0], [10]])("shows no chip for rider status %s", riderStatus => {
            renderCard(makeOrder(), feedWith({ riderStatus, riderName: "Ali" }));

            expect(screen.queryByTestId("keeta-rider-chip")).toBeNull();
        });
    });

    it("shows no Keeta reference on the card", () => {
        const { container } = render(
            <MemoryRouter>
                <KeetaOrderFeedContext.Provider value={feedWith({ seqNoStr: "29330101", riderStatus: 20 })}>
                    <OrderCard order={makeOrder()} onDeleteClick={jest.fn()} />
                </KeetaOrderFeedContext.Provider>
            </MemoryRouter>
        );

        expect(screen.queryByText(/Keeta ref/)).toBeNull();
        expect(container.textContent).not.toContain("29330101");
    });

    it("sits in the info block of a history card as well", () => {
        renderCard(makeOrder({ status: "Picked Up" }), feedWith({ state: "PICKED_UP", riderStatus: 30 }), true);

        expect(screen.getByTestId("keeta-card-details")).toBeTruthy();
        expect(screen.getByText("Payment type:")).toBeTruthy();
    });

    it("leaves the rest of the card as it is: the number, the customer and the buttons", () => {
        renderCard(makeOrder(), feedWith({ riderStatus: 20 }));

        expect(screen.getByText("#0101")).toBeTruthy();
        expect(screen.getByText("Customer Info:")).toBeTruthy();
        expect(screen.getByText("OVEN")).toBeTruthy();
    });

    it("sits in the card's info block, beside the customer line", () => {
        renderCard(makeOrder(), feedWith({ riderStatus: 20 }));

        const customerLine = screen.getByText("Customer Info:").closest("p");
        if (customerLine === null) throw new Error("the card has no customer line");
        expect(customerLine.parentElement?.contains(screen.getByTestId("keeta-card-details"))).toBe(true);
    });

    it("adds no button of its own: the trash is the one cancel control", () => {
        const { unmount } = render(
            <MemoryRouter>
                <OrderCard order={makeOrder()} onDeleteClick={jest.fn()} />
            </MemoryRouter>
        );
        const buttonsOfAScraperCard = screen.getAllByRole("button").length;
        unmount();

        renderCard(makeOrder(), feedWith({ riderStatus: 20, seqNoStr: "29330101" }));

        expect(screen.getAllByRole("button")).toHaveLength(buttonsOfAScraperCard);
        expect(screen.queryByText(/cancel order/i)).toBeNull();
    });
});

describe("OrderCard — the customer of a Keeta order", () => {
    function customerLine(): HTMLElement {
        const line = screen.getByText("Customer Info:").closest("p");
        if (line === null) throw new Error("the card has no customer line");
        return line;
    }

    it("shows the name and the phone when a real number is stored", () => {
        renderCard(makeOrder(), undefined);

        expect(customerLine().textContent).toBe("Customer Info: Test Customer (12345678)");
    });

    it("shows the name without a phone when the number is masked", () => {
        const { container } = render(
            <MemoryRouter>
                <OrderCard order={makeOrder({ phone_number: "9733****111" })} onDeleteClick={jest.fn()} />
            </MemoryRouter>
        );

        expect(customerLine().textContent).toBe("Customer Info: Test Customer");
        expect(container.textContent).not.toContain("****");
    });

    it("shows the phone alone when Keeta gave no name", () => {
        renderCard(makeOrder({ customer_name: "" }), undefined);

        expect(customerLine().textContent).toBe("Customer Info: 12345678");
        expect(screen.queryByText(/Rabotyaga/)).toBeNull();
    });

    it("shows no Customer Info row when Keeta gave neither a name nor a number", () => {
        renderCard(makeOrder({ customer_name: "", phone_number: "Failed to fetch number" }), undefined);

        expect(screen.queryByText("Customer Info:")).toBeNull();
        expect(screen.queryByText(/Rabotyaga/)).toBeNull();
    });

    it("shows no Customer Info row when Keeta's name is only spaces", () => {
        renderCard(makeOrder({ customer_name: "   ", phone_number: "" }), undefined);

        expect(screen.queryByText("Customer Info:")).toBeNull();
    });

    it.each([[""], ["Failed to fetch number"]])("never prints the phone value %p", phone => {
        const { container } = render(
            <MemoryRouter>
                <OrderCard order={makeOrder({ phone_number: phone })} onDeleteClick={jest.fn()} />
            </MemoryRouter>
        );

        expect(customerLine().textContent).toBe("Customer Info: Test Customer");
        expect(container.textContent).not.toContain("Failed to fetch number");
        expect(container.textContent).not.toContain("()");
    });

    it("keeps the phone of a Pick Up order", () => {
        renderCard(makeOrder({ order_type: "Pick Up", external_id: null }), undefined);

        expect(customerLine().textContent).toBe("Customer Info: Test Customer (12345678)");
    });

    it("shows the stored phone on a Keeta history card as well", () => {
        render(
            <MemoryRouter>
                <KeetaOrderFeedContext.Provider value={feedWith({ state: "PICKED_UP", riderStatus: 30 })}>
                    <OrderCard order={makeOrder({ status: "Picked Up" })} onDeleteClick={jest.fn()} isHistory />
                </KeetaOrderFeedContext.Provider>
            </MemoryRouter>
        );

        expect(customerLine().textContent).toBe("Customer Info: Test Customer (12345678)");
    });
});

describe("OrderCard — cancelling an Open-API card through the trash", () => {
    it("opens the reason sheet for a manager and never calls onDeleteClick", () => {
        const { onDeleteClick } = renderCard(makeOrder(), feedWith());

        clickTrash();

        expect(screen.getByTestId("keeta-cancel-sheet")).toBeTruthy();
        expect(onDeleteClick).not.toHaveBeenCalled();
        expect(screen.queryByText(NOT_A_MANAGER)).toBeNull();
    });

    it("names the order by the number on the card, and confirms with Cancel order", () => {
        renderCard(makeOrder(), feedWith());

        clickTrash();

        const sheet = screen.getByTestId("keeta-cancel-sheet");
        expect(sheet.textContent).toContain("Cancel Keeta order #0101");
        expect(confirmButton().textContent).toBe("Cancel order");
    });

    it("offers Keeta's four reasons", () => {
        renderCard(makeOrder(), feedWith());

        clickTrash();

        expect(screen.getAllByRole("radio")).toHaveLength(4);
        expect(confirmButton().disabled).toBe(true);
    });

    it("sends nothing when the manager backs out of the sheet", async () => {
        const { onDeleteClick, onKeetaCancelled } = renderCard(makeOrder(), feedWith());
        clickTrash();

        fireEvent.click(screen.getByRole("button", { name: "Close" }));

        await waitFor(() => expect(screen.queryByTestId("keeta-cancel-sheet")).toBeNull());
        expect(mockCancelKeetaOrder).not.toHaveBeenCalled();
        expect(onKeetaCancelled).not.toHaveBeenCalled();
        expect(onDeleteClick).not.toHaveBeenCalled();
    });

    it.each([[StaffRoles.COOK], [StaffRoles.WORKSTATION], [StaffRoles.REVIEWER], [null]])(
        "tells a %s that only a manager can cancel, with no sheet, no call and no delete",
        role => {
            mockUseAuth.mockReturnValue(authValue(role));
            const { onDeleteClick } = renderCard(makeOrder(), feedWith());

            clickTrash();

            expect(screen.getByText(NOT_A_MANAGER)).toBeTruthy();
            expect(screen.queryByTestId("keeta-cancel-sheet")).toBeNull();
            expect(mockCancelKeetaOrder).not.toHaveBeenCalled();
            expect(onDeleteClick).not.toHaveBeenCalled();
        }
    );

    describe("confirming", () => {
        it("sends the cancel for the order's id, as a number, with the chosen reason", async () => {
            renderCard(makeOrder(), feedWith());
            clickTrash();

            chooseReason("Out of ingredients");
            fireEvent.click(confirmButton());

            await waitFor(() => expect(mockCancelKeetaOrder).toHaveBeenCalledTimes(1));
            expect(mockCancelKeetaOrder).toHaveBeenCalledWith(42, { cancelCode: 500001 });
        });

        it("sends the words of Other with its code", async () => {
            renderCard(makeOrder(), feedWith());
            clickTrash();

            chooseReason("Other (type the reason)");
            fireEvent.change(screen.getByLabelText("Reason"), { target: { value: " Oven broke " } });
            fireEvent.click(confirmButton());

            await waitFor(() => expect(mockCancelKeetaOrder).toHaveBeenCalledTimes(1));
            expect(mockCancelKeetaOrder).toHaveBeenCalledWith(42, { cancelCode: 500000, reason: "Oven broke" });
        });

        it("on DONE closes the sheet, gives the feed the state and reports the order cancelled", async () => {
            const state = makeKeetaOrderState({ state: "CANCELLED", orderId: null, lines: null });
            mockCancelKeetaOrder.mockResolvedValue(makeKeetaActionResult({ outcome: "DONE", action: "CANCEL", state }));
            const feed = feedWith();
            const order = makeOrder();
            const { onKeetaCancelled, onDeleteClick } = renderCard(order, feed);
            clickTrash();

            chooseReason("Staff shortage");
            fireEvent.click(confirmButton());

            await waitFor(() => expect(onKeetaCancelled).toHaveBeenCalledTimes(1));
            expect(onKeetaCancelled).toHaveBeenCalledWith(order);
            expect(feed.applyState).toHaveBeenCalledWith(state);
            await waitFor(() => expect(screen.queryByTestId("keeta-cancel-sheet")).toBeNull());
            expect(onDeleteClick).not.toHaveBeenCalled();
        });

        it("on ALREADY_DONE closes the sheet and reports the order cancelled", async () => {
            mockCancelKeetaOrder.mockResolvedValue(makeKeetaActionResult({ outcome: "ALREADY_DONE", action: "CANCEL" }));
            const { onKeetaCancelled } = renderCard(makeOrder(), feedWith());
            clickTrash();

            chooseReason("Staff shortage");
            fireEvent.click(confirmButton());

            await waitFor(() => expect(onKeetaCancelled).toHaveBeenCalledTimes(1));
            await waitFor(() => expect(screen.queryByTestId("keeta-cancel-sheet")).toBeNull());
        });

        it("shows Keeta's code and message in the sheet when Keeta refuses, and keeps the card", async () => {
            mockCancelKeetaOrder.mockResolvedValue(
                makeKeetaActionResult({
                    outcome: "KEETA_REJECTED",
                    action: "CANCEL",
                    keetaCode: 4091,
                    keetaMessage: "The order has been collected",
                    state: null,
                })
            );
            const { onKeetaCancelled } = renderCard(makeOrder(), feedWith());
            clickTrash();

            chooseReason("Staff shortage");
            fireEvent.click(confirmButton());

            const error = await screen.findByTestId("keeta-cancel-sheet-error");
            expect(error.textContent).toBe("Keeta refused: The order has been collected (code 4091)");
            expect(screen.getByTestId("keeta-cancel-sheet")).toBeTruthy();
            expect(onKeetaCancelled).not.toHaveBeenCalled();
            expect(screen.getByText("#0101")).toBeTruthy();
        });

        it("closes the sheet on DONE when the card is given no onKeetaCancelled, as on the board", async () => {
            render(
                <MemoryRouter>
                    <KeetaOrderFeedContext.Provider value={feedWith()}>
                        <OrderCard order={makeOrder()} onDeleteClick={jest.fn()} />
                    </KeetaOrderFeedContext.Provider>
                </MemoryRouter>
            );
            clickTrash();

            chooseReason("Staff shortage");
            fireEvent.click(confirmButton());

            await waitFor(() => expect(screen.queryByTestId("keeta-cancel-sheet")).toBeNull());
            expect(mockCancelKeetaOrder).toHaveBeenCalledWith(42, { cancelCode: 500003 });
        });

        it("lets the manager try again after Keeta's refusal", async () => {
            mockCancelKeetaOrder
                .mockResolvedValueOnce(
                    makeKeetaActionResult({
                        outcome: "KEETA_REJECTED",
                        action: "CANCEL",
                        keetaCode: 4091,
                        keetaMessage: "Try later",
                        state: null,
                    })
                )
                .mockResolvedValueOnce(makeKeetaActionResult({ outcome: "DONE", action: "CANCEL" }));
            const { onKeetaCancelled } = renderCard(makeOrder(), feedWith());
            clickTrash();
            chooseReason("Staff shortage");
            fireEvent.click(confirmButton());
            await screen.findByTestId("keeta-cancel-sheet-error");
            expect(onKeetaCancelled).not.toHaveBeenCalled();

            fireEvent.click(confirmButton());

            await waitFor(() => expect(onKeetaCancelled).toHaveBeenCalledTimes(1));
            expect(mockCancelKeetaOrder).toHaveBeenCalledTimes(2);
            await waitFor(() => expect(screen.queryByTestId("keeta-cancel-sheet")).toBeNull());
        });

        it("says Keeta has not confirmed yet when the cancel is being retried", async () => {
            mockCancelKeetaOrder.mockResolvedValue(
                makeKeetaActionResult({ outcome: "RETRYING", action: "CANCEL", keetaCode: null, state: null })
            );
            const { onKeetaCancelled } = renderCard(makeOrder(), feedWith());
            clickTrash();

            chooseReason("Staff shortage");
            fireEvent.click(confirmButton());

            const error = await screen.findByTestId("keeta-cancel-sheet-error");
            expect(error.textContent).toBe("Keeta has not confirmed yet; it is being retried");
            expect(onKeetaCancelled).not.toHaveBeenCalled();
        });

        it("shows the message of a throw, such as another branch's 403, in the sheet", async () => {
            jest.spyOn(logger, "warn").mockImplementation(() => undefined);
            mockCancelKeetaOrder.mockRejectedValue(new KeetaApiError("This order belongs to another branch", 403));
            const { onKeetaCancelled } = renderCard(makeOrder(), feedWith());
            clickTrash();

            chooseReason("Staff shortage");
            fireEvent.click(confirmButton());

            const error = await screen.findByTestId("keeta-cancel-sheet-error");
            expect(error.textContent).toBe("This order belongs to another branch");
            expect(onKeetaCancelled).not.toHaveBeenCalled();
        });

        it("disables the confirm while Keeta is being asked", async () => {
            let settle!: () => void;
            mockCancelKeetaOrder.mockReturnValue(
                new Promise(resolve => {
                    settle = () => resolve(makeKeetaActionResult({ outcome: "DONE", action: "CANCEL" }));
                })
            );
            const { onKeetaCancelled } = renderCard(makeOrder(), feedWith());
            clickTrash();
            chooseReason("Staff shortage");

            fireEvent.click(confirmButton());

            await waitFor(() => expect(confirmButton().disabled).toBe(true));
            fireEvent.click(confirmButton());
            expect(mockCancelKeetaOrder).toHaveBeenCalledTimes(1);

            settle();
            await waitFor(() => expect(onKeetaCancelled).toHaveBeenCalledTimes(1));
        });
    });

    it("works the same on a history card, where the order is live in Keeta's feed", async () => {
        const { onKeetaCancelled, onDeleteClick } = renderCard(
            makeOrder({ status: "Picked Up" }),
            feedWith({ state: "PICKED_UP", riderStatus: 30 }),
            true
        );

        clickTrash();
        chooseReason("Staff shortage");
        fireEvent.click(confirmButton());

        await waitFor(() => expect(onKeetaCancelled).toHaveBeenCalledTimes(1));
        expect(onDeleteClick).not.toHaveBeenCalled();
        expect(mockCancelKeetaOrder).toHaveBeenCalledWith(42, { cancelCode: 500003 });
    });
});

describe("OrderCard — Keeta fees in the order history", () => {
    beforeEach(() => {
        mockFetchKeetaOrder.mockReset();
    });

    it("shows Keeta's fee breakdown on a Keeta history card, read by our order id", async () => {
        mockFetchKeetaOrder.mockResolvedValue(makeKeetaOrderState({
            fees: {
                productPrice: "9.480",
                discounts: null,
                customerPaid: "9.980",
                merchantProductPrice: "9.480",
                commission: "1.422",
                activityFee: "0.000",
                payout: "8.058",
            },
        }));

        renderCard(makeOrder({ status: "Picked Up" }), undefined, true);

        expect((await screen.findByTestId("keeta-fee-commission")).textContent).toContain("BD 1.422");
        expect(screen.getByTestId("keeta-fee-payout").textContent).toContain("BD 8.058");
        expect(screen.queryByTestId("keeta-fee-discounts")).toBeNull();
        expect(mockFetchKeetaOrder).toHaveBeenCalledWith(42);
    });

    it("asks Keeta for nothing on a card that is not a Keeta order", () => {
        renderCard(makeOrder({ order_type: "Talabat", status: "Picked Up" }), undefined, true);

        expect(mockFetchKeetaOrder).not.toHaveBeenCalled();
        expect(screen.queryByTestId("keeta-fees")).toBeNull();
    });

    it("asks Keeta for nothing on a live (not history) Keeta card", () => {
        renderCard(makeOrder(), undefined, false);

        expect(mockFetchKeetaOrder).not.toHaveBeenCalled();
    });
});

describe("OrderCard — status and receipt of a Keeta history card", () => {
    it("shows the order's status, and Delivered as soon as Keeta reports it", () => {
        const { onPush, emit } = makeKeetaPushEmitter();
        renderCard(makeOrder({ status: "Picked Up" }), makeKeetaOrderFeed({ onPush }), true);
        expect(screen.getByTestId("keeta-order-status").textContent).toBe("Status: Picked Up");

        act(() => emit(makeKeetaOrderPush({ event: "DELIVERED", state: makeKeetaOrderState({ orderId: 7, state: "DELIVERED" }) })));
        expect(screen.getByTestId("keeta-order-status").textContent).toBe("Status: Picked Up");

        act(() => emit(makeKeetaOrderPush({ event: "DELIVERED", state: makeKeetaOrderState({ orderId: 42, state: "DELIVERED" }) })));
        expect(screen.getByTestId("keeta-order-status").textContent).toBe("Status: Delivered");
    });

    it("says Out for delivery while the feed still holds a picked-up order", () => {
        renderCard(makeOrder({ status: "Picked Up" }), feedWith({ state: "PICKED_UP" }), true);

        expect(screen.getByTestId("keeta-order-status").textContent).toBe("Status: Out for delivery");
    });

    it("opens the receipt with Keeta's order number and the total", () => {
        renderCard(makeOrder({ status: "Delivered" }), undefined, true);

        fireEvent.click(screen.getByRole("button", { name: "RECEIPT" }));

        const receipt = screen.getByTestId("keeta-receipt").textContent;
        expect(receipt).toContain("#0101");
        expect(receipt).toContain("Grand TOTAL: 9.480 BHD");
    });

    it("adds Keeta's fees and what the customer paid to the receipt", async () => {
        mockFetchKeetaOrder.mockResolvedValue(makeKeetaOrderState({
            fees: {
                productPrice: "9.480", discounts: null, customerPaid: "9.980", merchantProductPrice: null,
                commission: "1.422", activityFee: null, payout: "8.058",
            },
        }));
        renderCard(makeOrder({ status: "Delivered" }), undefined, true);

        fireEvent.click(screen.getByRole("button", { name: "RECEIPT" }));

        await waitFor(() => expect(screen.getByTestId("keeta-receipt").textContent).toContain("Customer paid: 9.980 BHD"));
        const receipt = screen.getByTestId("keeta-receipt").textContent;
        expect(receipt).toContain("Grand TOTAL: 9.480 BHD");
        expect(receipt).toContain("Delivery + service: 0.500 BHD");
    });

    it("has neither on the live board nor on another order's history card", () => {
        renderCard(makeOrder(), undefined);
        renderCard(makeOrder({ order_type: "Pick Up", status: "Picked Up" }), undefined, true);

        expect(screen.queryByTestId("keeta-order-status")).toBeNull();
        expect(screen.queryByRole("button", { name: "RECEIPT" })).toBeNull();
    });
});

describe("OrderCard — a live Keeta card with the review flag on", () => {
    beforeEach(() => {
        process.env.REACT_APP_KEETA_REVIEW = "true";
    });

    afterEach(() => {
        delete process.env.REACT_APP_KEETA_REVIEW;
    });

    it("shows the fee breakdown and the receipt button", async () => {
        mockFetchKeetaOrder.mockResolvedValue(makeKeetaOrderState({
            fees: {
                productPrice: "9.480", discounts: null, customerPaid: "9.980", merchantProductPrice: null,
                commission: "1.422", activityFee: null, payout: "8.058",
            },
        }));

        renderCard(makeOrder(), feedWith());

        expect((await screen.findByTestId("keeta-fee-payout")).textContent).toContain("8.058");
        fireEvent.click(screen.getByRole("button", { name: "RECEIPT" }));
        expect(screen.getByTestId("keeta-receipt").textContent).toContain("#0101");
    });

    it("adds neither to another channel's card", () => {
        renderCard(makeOrder({ order_type: "Pick Up", external_id: null }), undefined);

        expect(mockFetchKeetaOrder).not.toHaveBeenCalled();
        expect(screen.queryByRole("button", { name: "RECEIPT" })).toBeNull();
    });
});
