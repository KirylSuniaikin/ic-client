import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import type { AuthContextType } from "../../../../auth/types";
import { StaffRoles } from "../../../../auth/types";
import type { Order } from "../../../../order/types";
import { logger } from "../../../../../shared/utils/logger";
import { KeetaApiError } from "../../types";
import { KeetaOrderFeedContext } from "../KeetaOrderFeedContext";
import {
    makeKeetaActionResult,
    makeKeetaOrderFeed,
    makeKeetaOrderState,
} from "../keetaOrderFixtures.testutil";
import type { KeetaCancelRequest, KeetaOrderActionResultTO, KeetaOrderFeed } from "../types";
import { useKeetaCancel } from "./useKeetaCancel";

// Factoryless: the hook asks who is signed in and sends the cancel; both are set per test.
jest.mock("../../../../auth/context/AuthProvider");
jest.mock("../../../../../shared/api/keetaOrders");

import { useAuth } from "../../../../auth/context/AuthProvider";
import { cancelKeetaOrder } from "../../../../../shared/api/keetaOrders";

const mockUseAuth = jest.mocked(useAuth);
const mockCancelKeetaOrder = jest.mocked(cancelKeetaOrder);

const OUT_OF_INGREDIENTS: KeetaCancelRequest = { cancelCode: 500001 };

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

function makeOrder(): Order {
    return {
        id: "42",
        order_no: 101,
        tel: "12345678",
        customer_name: "Test",
        delivery_method: "Pick Up",
        payment_type: "Card",
        address: "",
        notes: "",
        items: [],
        amount_paid: 9.48,
        order_type: "Keeta",
        external_id: "756823555550101",
        phone_number: "12345678",
        order_created: "2026-10-23T12:00:00",
        status: "Kitchen Phase",
        isPaid: true,
        branch_id: "branch-1",
    };
}

function setup(role: StaffRoles | null = StaffRoles.MANAGER) {
    mockUseAuth.mockReturnValue(authValue(role));
    const feed: KeetaOrderFeed = makeKeetaOrderFeed();
    const order = makeOrder();
    const onKeetaCancelled = jest.fn<void, [Order]>();
    const wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
        <KeetaOrderFeedContext.Provider value={feed}>{children}</KeetaOrderFeedContext.Provider>
    );
    const view = renderHook(() => useKeetaCancel(order, onKeetaCancelled), { wrapper });
    return { ...view, feed, order, onKeetaCancelled };
}

/** A throw is logged as a warning; the tests that cause one keep it out of the output and can look at it. */
function silenceWarnings() {
    return jest.spyOn(logger, "warn").mockImplementation(() => undefined);
}

/** A cancel the test settles itself, to look at the hook while Keeta is being asked. */
function pendingCancel(): { settle: (result: KeetaOrderActionResultTO) => void } {
    let settle!: (result: KeetaOrderActionResultTO) => void;
    mockCancelKeetaOrder.mockReturnValue(
        new Promise<KeetaOrderActionResultTO>(resolve => {
            settle = resolve;
        })
    );
    return { settle };
}

describe("useKeetaCancel", () => {
    beforeEach(() => {
        mockCancelKeetaOrder.mockResolvedValue(makeKeetaActionResult({ outcome: "DONE", action: "CANCEL" }));
    });

    describe("begin", () => {
        it.each([[StaffRoles.MANAGER], [StaffRoles.SUPER_MANAGER], [StaffRoles.OWNER]])(
            "opens the reason sheet for a %s",
            role => {
                const { result } = setup(role);

                act(() => result.current.begin());

                expect(result.current.sheetOpen).toBe(true);
                expect(result.current.managerOnlyShown).toBe(false);
            }
        );

        it.each([[StaffRoles.COOK], [StaffRoles.WORKSTATION], [StaffRoles.REVIEWER], [null]])(
            "tells a %s it is a manager's job, and opens nothing",
            role => {
                const { result } = setup(role);

                act(() => result.current.begin());

                expect(result.current.managerOnlyShown).toBe(true);
                expect(result.current.sheetOpen).toBe(false);
                expect(mockCancelKeetaOrder).not.toHaveBeenCalled();
            }
        );

        it("starts a sheet without the refusal the last one ended on", async () => {
            silenceWarnings();
            mockCancelKeetaOrder.mockRejectedValue(new KeetaApiError("Keeta is down", 500));
            const { result } = setup();
            act(() => result.current.begin());
            await act(async () => result.current.confirm(OUT_OF_INGREDIENTS));
            expect(result.current.error).toBe("Keeta is down");

            act(() => result.current.closeSheet());
            act(() => result.current.begin());

            expect(result.current.sheetOpen).toBe(true);
            expect(result.current.error).toBeNull();
        });
    });

    describe("confirm", () => {
        it("sends the cancel for our order id, as a number, with the request as it was made", async () => {
            const { result } = setup();
            act(() => result.current.begin());

            await act(async () => result.current.confirm({ cancelCode: 500000, reason: "Oven broke" }));

            expect(mockCancelKeetaOrder).toHaveBeenCalledTimes(1);
            expect(mockCancelKeetaOrder).toHaveBeenCalledWith(42, { cancelCode: 500000, reason: "Oven broke" });
        });

        it("is busy from the moment it is sent until Keeta answers", async () => {
            const cancel = pendingCancel();
            const { result } = setup();
            act(() => result.current.begin());

            act(() => result.current.confirm(OUT_OF_INGREDIENTS));
            expect(result.current.busy).toBe(true);

            await act(async () => cancel.settle(makeKeetaActionResult({ outcome: "DONE", action: "CANCEL" })));
            expect(result.current.busy).toBe(false);
        });

        describe("when Keeta has the cancel", () => {
            it.each([["DONE"], ["ALREADY_DONE"]] as const)(
                "closes the sheet and reports the order cancelled on %s",
                async outcome => {
                    mockCancelKeetaOrder.mockResolvedValue(makeKeetaActionResult({ outcome, action: "CANCEL" }));
                    const { result, order, onKeetaCancelled } = setup();
                    act(() => result.current.begin());

                    await act(async () => result.current.confirm(OUT_OF_INGREDIENTS));

                    expect(result.current.sheetOpen).toBe(false);
                    expect(result.current.error).toBeNull();
                    expect(onKeetaCancelled).toHaveBeenCalledTimes(1);
                    expect(onKeetaCancelled).toHaveBeenCalledWith(order);
                }
            );

            it("gives the feed the state the answer carries", async () => {
                const state = makeKeetaOrderState({ state: "CANCELLED", orderId: null, lines: null });
                mockCancelKeetaOrder.mockResolvedValue(makeKeetaActionResult({ outcome: "DONE", action: "CANCEL", state }));
                const { result, feed } = setup();
                act(() => result.current.begin());

                await act(async () => result.current.confirm(OUT_OF_INGREDIENTS));

                expect(feed.applyState).toHaveBeenCalledTimes(1);
                expect(feed.applyState).toHaveBeenCalledWith(state);
            });

            it("gives the feed nothing when the answer carries no state", async () => {
                mockCancelKeetaOrder.mockResolvedValue(
                    makeKeetaActionResult({ outcome: "DONE", action: "CANCEL", state: null })
                );
                const { result, feed } = setup();
                act(() => result.current.begin());

                await act(async () => result.current.confirm(OUT_OF_INGREDIENTS));

                expect(feed.applyState).not.toHaveBeenCalled();
            });
        });

        describe("when Keeta has not taken the cancel", () => {
            it("keeps the sheet open on Keeta's refusal, with its code and message", async () => {
                mockCancelKeetaOrder.mockResolvedValue(
                    makeKeetaActionResult({
                        outcome: "KEETA_REJECTED",
                        action: "CANCEL",
                        keetaCode: 4091,
                        keetaMessage: "The order has been collected",
                        state: null,
                    })
                );
                const { result, onKeetaCancelled } = setup();
                act(() => result.current.begin());

                await act(async () => result.current.confirm(OUT_OF_INGREDIENTS));

                expect(result.current.sheetOpen).toBe(true);
                expect(result.current.error).toBe("Keeta refused: The order has been collected (code 4091)");
                expect(result.current.busy).toBe(false);
                expect(onKeetaCancelled).not.toHaveBeenCalled();
            });

            it("keeps the sheet open on a retry, saying Keeta has not confirmed yet", async () => {
                mockCancelKeetaOrder.mockResolvedValue(
                    makeKeetaActionResult({ outcome: "RETRYING", action: "CANCEL", keetaCode: null, state: null })
                );
                const { result, onKeetaCancelled } = setup();
                act(() => result.current.begin());

                await act(async () => result.current.confirm(OUT_OF_INGREDIENTS));

                expect(result.current.sheetOpen).toBe(true);
                expect(result.current.error).toBe("Keeta has not confirmed yet; it is being retried");
                expect(onKeetaCancelled).not.toHaveBeenCalled();
            });

            it.each([
                ["IN_PROGRESS", "Keeta is already being asked. Wait a moment."],
                ["NOT_FOUND", "This is not a Keeta order any more."],
                ["INVALID_REQUEST", "Keeta would refuse this."],
                ["INVALID_STATE", "The order has moved on; this is no longer possible."],
                ["DISABLED", "The Keeta integration is switched off."],
                ["NO_ACTIVE_TOKEN", "Keeta is not connected. Ask the owner to reconnect it."],
            ] as const)("keeps the sheet open on %s, saying why", async (outcome, text) => {
                mockCancelKeetaOrder.mockResolvedValue(
                    makeKeetaActionResult({ outcome, action: "CANCEL", keetaCode: null, keetaMessage: null, state: null })
                );
                const { result, onKeetaCancelled } = setup();
                act(() => result.current.begin());

                await act(async () => result.current.confirm(OUT_OF_INGREDIENTS));

                expect(result.current.sheetOpen).toBe(true);
                expect(result.current.error).toBe(text);
                expect(result.current.busy).toBe(false);
                expect(onKeetaCancelled).not.toHaveBeenCalled();
            });

            it("still gives the feed the state of a refusal, which says the cancel is pending or not", async () => {
                const state = makeKeetaOrderState({ state: "ACCEPTED", lines: null, pendingAction: "CANCEL" });
                mockCancelKeetaOrder.mockResolvedValue(
                    makeKeetaActionResult({ outcome: "RETRYING", action: "CANCEL", keetaCode: null, state })
                );
                const { result, feed } = setup();
                act(() => result.current.begin());

                await act(async () => result.current.confirm(OUT_OF_INGREDIENTS));

                expect(feed.applyState).toHaveBeenCalledWith(state);
            });

            it("keeps the sheet open on a throw, with the message of what was thrown, and logs it", async () => {
                const warn = silenceWarnings();
                const failure = new KeetaApiError("This order belongs to another branch", 403);
                mockCancelKeetaOrder.mockRejectedValue(failure);
                const { result, onKeetaCancelled } = setup();
                act(() => result.current.begin());

                await act(async () => result.current.confirm(OUT_OF_INGREDIENTS));

                expect(result.current.sheetOpen).toBe(true);
                expect(result.current.error).toBe("This order belongs to another branch");
                expect(result.current.busy).toBe(false);
                expect(onKeetaCancelled).not.toHaveBeenCalled();
                expect(warn).toHaveBeenCalledWith(expect.stringContaining("[KEETA]"), failure);
            });

            it("says the request failed when what was thrown has no message", async () => {
                silenceWarnings();
                mockCancelKeetaOrder.mockRejectedValue(new Error(""));
                const { result } = setup();
                act(() => result.current.begin());

                await act(async () => result.current.confirm(OUT_OF_INGREDIENTS));

                expect(result.current.error).toBe("Request failed");
            });
        });

        it("clears the last refusal while the next attempt is with Keeta", async () => {
            silenceWarnings();
            mockCancelKeetaOrder.mockRejectedValueOnce(new KeetaApiError("Keeta is down", 500));
            const { result } = setup();
            act(() => result.current.begin());
            await act(async () => result.current.confirm(OUT_OF_INGREDIENTS));
            expect(result.current.error).toBe("Keeta is down");

            const cancel = pendingCancel();
            act(() => result.current.confirm(OUT_OF_INGREDIENTS));
            expect(result.current.error).toBeNull();

            await act(async () => cancel.settle(makeKeetaActionResult({ outcome: "DONE", action: "CANCEL" })));
            expect(result.current.sheetOpen).toBe(false);
        });
    });

    describe("the two ways out", () => {
        it("closeSheet closes the sheet", () => {
            const { result } = setup();
            act(() => result.current.begin());

            act(() => result.current.closeSheet());

            expect(result.current.sheetOpen).toBe(false);
        });

        it("dismissManagerOnly takes the manager-only notice down", () => {
            const { result } = setup(StaffRoles.COOK);
            act(() => result.current.begin());

            act(() => result.current.dismissManagerOnly());

            expect(result.current.managerOnlyShown).toBe(false);
        });
    });
});
