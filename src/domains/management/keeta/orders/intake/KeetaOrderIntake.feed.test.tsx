import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import type { IMessage, StompHeaders, StompSubscription } from "@stomp/stompjs";

// Reaches OrderCard, whose order-edit popup imports PizzaLoader; lottie-web obtains a real 2D canvas
// context at import time, which jsdom does not provide.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));

// Factoryless jest.mock(): the socket resolves to src/shared/api/__mocks__/socket.ts, the API module is an
// automock. The feed under test is the real one, the way AdminHomePage mounts it above the panel.
jest.mock("../../../../../shared/api/socket");
jest.mock("../../../../../shared/api/keetaOrders");
jest.mock("../../../_shared/hooks/useAlertAudio");

import { connectSocket, socket } from "../../../../../shared/api/socket";
import { acceptKeetaOrder, fetchKeetaOrders, rejectKeetaOrder } from "../../../../../shared/api/keetaOrders";
import { useAlertAudio } from "../../../_shared/hooks/useAlertAudio";
import { KeetaApiError } from "../../types";
import { useKeetaOrderFeed } from "../hooks/useKeetaOrderFeed";
import { KeetaOrderFeedContext } from "../KeetaOrderFeedContext";
import { makeKeetaActionResult, makeKeetaOrderPush, makeKeetaOrderState } from "../keetaOrderFixtures.testutil";
import type {
    KeetaOrderActionOutcome,
    KeetaOrderActionResultTO,
    KeetaOrderPushEvent,
    KeetaOrderState,
    KeetaOrderStateTO,
} from "../types";
import { asButton, deferred } from "./keetaIntake.testutil";
import { KeetaOrderIntake } from "./KeetaOrderIntake";

const mockConnectSocket = jest.mocked(connectSocket);
const mockSubscribe = jest.mocked(socket.subscribe);
const mockFetchOrders = jest.mocked(fetchKeetaOrders);
const mockAccept = jest.mocked(acceptKeetaOrder);
const mockReject = jest.mocked(rejectKeetaOrder);
const mockUseAlertAudio = jest.mocked(useAlertAudio);
const stopSound = jest.fn<void, []>();

const TOPIC = "/topic/branch-1/keeta-orders";
const FIRST_VIEW_ID = "756823555550101";
const SECOND_VIEW_ID = "756823555550102";

let handlers: Record<string, (msg: IMessage) => void>;

function Page({ branchId }: { branchId: string | null }): JSX.Element {
    const feed = useKeetaOrderFeed(branchId);
    return (
        <KeetaOrderFeedContext.Provider value={feed}>
            <KeetaOrderIntake />
        </KeetaOrderFeedContext.Provider>
    );
}

function firstOrder(overrides: Partial<KeetaOrderStateTO> = {}): KeetaOrderStateTO {
    return makeKeetaOrderState({ orderId: 41, ...overrides });
}

function secondOrder(overrides: Partial<KeetaOrderStateTO> = {}): KeetaOrderStateTO {
    return makeKeetaOrderState({
        orderId: 42,
        orderViewId: SECOND_VIEW_ID,
        receivedAt: "2026-10-23T12:01:06",
        ...overrides,
    });
}

/** Renders the page, then lets the first list answer. */
async function renderPage(branchId: string | null = "branch-1"): Promise<RenderResult> {
    const view = render(<Page branchId={branchId} />);
    await act(async () => undefined);
    return view;
}

/** Delivers a frame the way the socket does: only the body is read. */
function sendFrame(event: KeetaOrderPushEvent, state: KeetaOrderStateTO, message: string | null = null): void {
    act(() => {
        // The feed reads `body` and nothing else of an IMessage; a whole STOMP message would test the library.
        handlers[TOPIC]({ body: JSON.stringify(makeKeetaOrderPush({ event, message, state })) } as unknown as IMessage);
    });
}

async function tap(testId: string): Promise<void> {
    fireEvent.click(screen.getByTestId(testId));
    await act(async () => undefined);
}

function cardIds(): string[] {
    return screen.queryAllByTestId(/^keeta-intake-card-/).map(card => card.getAttribute("data-testid") ?? "");
}

beforeEach(() => {
    handlers = {};
    mockConnectSocket.mockImplementation((onConnect: () => void) => {
        onConnect();
        return jest.fn<void, []>();
    });
    mockSubscribe.mockImplementation((destination: string, callback: (msg: IMessage) => void) => {
        handlers[destination] = callback;
        const subscription: StompSubscription = { id: destination, unsubscribe: jest.fn<void, [StompHeaders?]>() };
        return subscription;
    });
    mockFetchOrders.mockResolvedValue([]);
    mockUseAlertAudio.mockReturnValue({ stopSound });
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-10-23T09:00:10Z"));
});

afterEach(() => {
    jest.useRealTimers();
});

describe("KeetaOrderIntake under the real feed", () => {
    it("lists the New orders of the branch, oldest first, one card each", async () => {
        mockFetchOrders.mockResolvedValue([secondOrder(), firstOrder(), firstOrder({ orderViewId: "756823555550103", state: "ACCEPTED", lines: null })]);

        await renderPage();

        expect(mockFetchOrders).toHaveBeenCalledWith("branch-1");
        expect(cardIds()).toEqual([`keeta-intake-card-${FIRST_VIEW_ID}`, `keeta-intake-card-${SECOND_VIEW_ID}`]);
    });

    it("shows nothing while the list answers that the integration is off", async () => {
        mockFetchOrders.mockRejectedValue(new KeetaApiError("The Keeta integration is switched off", 409));

        await renderPage();

        expect(screen.queryByTestId("keeta-intake-panel")).toBeNull();
        expect(mockUseAlertAudio).toHaveBeenLastCalledWith(null, null);
    });

    it("shows nothing for a reviewer or before a branch is chosen: the feed asks nothing", async () => {
        await renderPage(null);

        expect(mockFetchOrders).not.toHaveBeenCalled();
        expect(screen.queryByTestId("keeta-intake-panel")).toBeNull();
    });

    it("adds a card for an ingested order and hands the sound that order", async () => {
        await renderPage();
        expect(screen.queryByTestId("keeta-intake-panel")).toBeNull();

        const ingested = firstOrder();
        sendFrame("INGESTED", ingested);

        expect(cardIds()).toEqual([`keeta-intake-card-${FIRST_VIEW_ID}`]);
        expect(mockUseAlertAudio).toHaveBeenLastCalledWith(ingested, null);
    });

    it("puts the next ingested order after the first and hands the sound the new one", async () => {
        mockFetchOrders.mockResolvedValue([firstOrder()]);
        await renderPage();

        const next = secondOrder();
        sendFrame("INGESTED", next);

        expect(cardIds()).toEqual([`keeta-intake-card-${FIRST_VIEW_ID}`, `keeta-intake-card-${SECOND_VIEW_ID}`]);
        expect(mockUseAlertAudio).toHaveBeenLastCalledWith(next, null);
        expect(stopSound).not.toHaveBeenCalled();
    });

    it("takes the card off the stack, and stops the sound, when the answer to Accept is the accepted order", async () => {
        mockFetchOrders.mockResolvedValue([firstOrder()]);
        mockAccept.mockResolvedValue(
            makeKeetaActionResult({ state: firstOrder({ state: "ACCEPTED", lines: null, acceptedBy: "sara" }) })
        );
        await renderPage();

        await tap(`keeta-intake-accept-${FIRST_VIEW_ID}`);

        expect(mockAccept).toHaveBeenCalledWith(41);
        expect(screen.queryByTestId("keeta-intake-panel")).toBeNull();
        expect(stopSound).toHaveBeenCalledTimes(1);
    });

    it("takes the card off the stack when another tablet accepts the order", async () => {
        mockFetchOrders.mockResolvedValue([firstOrder(), secondOrder()]);
        await renderPage();

        sendFrame("ACCEPTED", firstOrder({ state: "ACCEPTED", lines: null }));

        expect(cardIds()).toEqual([`keeta-intake-card-${SECOND_VIEW_ID}`]);
        expect(stopSound).not.toHaveBeenCalled();
    });

    it("keeps the card of a refused accept, and shows what Keeta said in the push that follows", async () => {
        mockFetchOrders.mockResolvedValue([firstOrder()]);
        mockAccept.mockResolvedValue(
            makeKeetaActionResult({
                outcome: "KEETA_REJECTED",
                keetaCode: 2090006004,
                keetaMessage: "Order status does not support this",
                state: firstOrder(),
            })
        );
        await renderPage();
        await tap(`keeta-intake-accept-${FIRST_VIEW_ID}`);
        expect(screen.getByTestId(`keeta-intake-failure-${FIRST_VIEW_ID}`).textContent).toBe(
            "Keeta refused: Order status does not support this (code 2090006004)"
        );

        sendFrame("ACCEPT_FAILED", firstOrder(), "Keeta did not take the accept of order #101: KEETA_REJECTED");

        expect(cardIds()).toEqual([`keeta-intake-card-${FIRST_VIEW_ID}`]);
        expect(screen.getByTestId(`keeta-intake-failure-${FIRST_VIEW_ID}`).textContent).toBe(
            "Keeta did not take the accept of order #101: KEETA_REJECTED"
        );
    });

    it("takes the card off and says so when the server accepted the order by itself", async () => {
        mockFetchOrders.mockResolvedValue([firstOrder()]);
        await renderPage();

        sendFrame("AUTO_ACCEPTED", firstOrder({ state: "ACCEPTED", lines: null, acceptedAuto: true }));

        expect(cardIds()).toEqual([]);
        expect(screen.getByTestId("keeta-intake-notice").textContent).toBe("Keeta #0101 auto-accepted");

        act(() => {
            jest.advanceTimersByTime(8000);
        });
        expect(screen.queryByTestId("keeta-intake-panel")).toBeNull();
    });

    const LEAVING_EVENTS: [KeetaOrderPushEvent, KeetaOrderState][] = [
        ["REJECTED", "REJECTED"],
        ["CANCELLED", "CANCELLED"],
        ["CANCELLED_BY_KEETA", "CANCELLED"],
    ];

    it.each(LEAVING_EVENTS)("takes the card off the stack on %s", async (event, state) => {
        mockFetchOrders.mockResolvedValue([firstOrder(), secondOrder()]);
        await renderPage();

        sendFrame(event, firstOrder({ state, orderId: null, lines: null }));

        expect(cardIds()).toEqual([`keeta-intake-card-${SECOND_VIEW_ID}`]);
    });

    it("closes the reject sheet when its order is cancelled by Keeta under it", async () => {
        mockFetchOrders.mockResolvedValue([firstOrder(), secondOrder()]);
        await renderPage();
        await tap(`keeta-intake-reject-${FIRST_VIEW_ID}`);
        expect(screen.getByTestId("keeta-intake-reject-sheet")).toBeTruthy();

        sendFrame("CANCELLED_BY_KEETA", firstOrder({ state: "CANCELLED", orderId: null, lines: null }));
        act(() => {
            jest.advanceTimersByTime(1000);
        });

        expect(screen.queryByTestId("keeta-intake-reject-sheet")).toBeNull();
        expect(cardIds()).toEqual([`keeta-intake-card-${SECOND_VIEW_ID}`]);
    });

    it("takes the card off, and closes the sheet, when the reject is answered with the rejected order", async () => {
        mockFetchOrders.mockResolvedValue([firstOrder(), secondOrder()]);
        mockReject.mockResolvedValue(
            makeKeetaActionResult({ action: "CANCEL", state: firstOrder({ state: "REJECTED", orderId: null, lines: null }) })
        );
        await renderPage();
        await tap(`keeta-intake-reject-${FIRST_VIEW_ID}`);
        fireEvent.click(screen.getByLabelText("Out of ingredients"));

        await tap("keeta-intake-reject-sheet-confirm");
        act(() => {
            jest.advanceTimersByTime(1000);
        });

        expect(mockReject).toHaveBeenCalledWith(41, { cancelCode: 500001 });
        expect(screen.queryByTestId("keeta-intake-reject-sheet")).toBeNull();
        expect(cardIds()).toEqual([`keeta-intake-card-${SECOND_VIEW_ID}`]);
    });

    it("does not bring back the card of an order that was accepted when a late ingested frame arrives", async () => {
        mockFetchOrders.mockResolvedValue([firstOrder(), secondOrder()]);
        await renderPage();
        sendFrame("ACCEPTED", firstOrder({ state: "ACCEPTED", lines: null }));

        sendFrame("INGESTED", firstOrder());

        expect(cardIds()).toEqual([`keeta-intake-card-${SECOND_VIEW_ID}`]);
    });

    it("shows the countdown of the card from the state the feed holds", async () => {
        mockFetchOrders.mockResolvedValue([firstOrder()]);

        await renderPage();

        expect(screen.getByTestId(`keeta-intake-auto-accept-${FIRST_VIEW_ID}`).textContent).toBe("Auto-accept in 3:50");
    });

    describe("an accept that Keeta has not confirmed", () => {
        const ACCEPT = `keeta-intake-accept-${FIRST_VIEW_ID}`;
        const REJECT = `keeta-intake-reject-${FIRST_VIEW_ID}`;
        const FAILURE = `keeta-intake-failure-${FIRST_VIEW_ID}`;

        async function renderRetriedAccept(): Promise<void> {
            mockFetchOrders.mockResolvedValue([firstOrder()]);
            mockAccept.mockResolvedValue(
                makeKeetaActionResult({
                    outcome: "RETRYING",
                    keetaCode: 2090006004,
                    keetaMessage: "Keeta is slow",
                    state: firstOrder({ pendingAction: "CONFIRM" }),
                })
            );
            await renderPage();
            await tap(ACCEPT);
        }

        it("keeps the order on the stack, locked, with its text", async () => {
            await renderRetriedAccept();

            expect(cardIds()).toEqual([`keeta-intake-card-${FIRST_VIEW_ID}`]);
            expect(screen.getByTestId(FAILURE).textContent).toBe(
                "Keeta has not confirmed yet; it is being retried: Keeta is slow (code 2090006004)"
            );
            expect(asButton(screen.getByTestId(ACCEPT)).disabled).toBe(true);
            expect(asButton(screen.getByTestId(REJECT)).disabled).toBe(true);
        });

        it("lets a push that accepts the order take it off the stack", async () => {
            await renderRetriedAccept();

            sendFrame("ACCEPTED", firstOrder({ state: "ACCEPTED", lines: null }));

            expect(cardIds()).toEqual([]);
            expect(screen.queryByTestId("keeta-intake-panel")).toBeNull();
        });

        it("lets a push that reports the failure put Keeta's words in place of the retry text and unlock the card", async () => {
            await renderRetriedAccept();

            sendFrame(
                "ACCEPT_FAILED",
                firstOrder({ pendingAction: null }),
                "Keeta did not take the accept of order #101: KEETA_REJECTED"
            );

            expect(screen.getByTestId(FAILURE).textContent).toBe("Keeta did not take the accept of order #101: KEETA_REJECTED");
            expect(asButton(screen.getByTestId(ACCEPT)).disabled).toBe(false);
            expect(asButton(screen.getByTestId(REJECT)).disabled).toBe(false);
            expect(cardIds()).toEqual([`keeta-intake-card-${FIRST_VIEW_ID}`]);
        });
    });

    describe("on a branch switch", () => {
        function listPerBranch(): void {
            mockFetchOrders.mockImplementation(async (branchId: string) =>
                branchId === "branch-1" ? [firstOrder()] : [secondOrder({ branchId: "branch-2" })]
            );
        }

        it("starts over: the old branch's cards and sound go at once, and the new branch's list takes their place", async () => {
            listPerBranch();
            const view = await renderPage("branch-1");
            expect(cardIds()).toEqual([`keeta-intake-card-${FIRST_VIEW_ID}`]);

            view.rerender(<Page branchId="branch-2" />);

            expect(cardIds()).toEqual([]);
            expect(stopSound).toHaveBeenCalledTimes(1);
            await act(async () => undefined);
            expect(mockFetchOrders).toHaveBeenLastCalledWith("branch-2");
            expect(cardIds()).toEqual([`keeta-intake-card-${SECOND_VIEW_ID}`]);
            expect(mockUseAlertAudio).toHaveBeenLastCalledWith(expect.objectContaining({ orderViewId: SECOND_VIEW_ID }), null);
        });

        it("does not bring the reject sheet of the old branch's order back over the new branch's panel", async () => {
            listPerBranch();
            const view = await renderPage("branch-1");
            await tap(`keeta-intake-reject-${FIRST_VIEW_ID}`);
            expect(screen.getByTestId("keeta-intake-reject-sheet")).toBeTruthy();

            view.rerender(<Page branchId="branch-2" />);
            await act(async () => undefined);
            act(() => {
                jest.advanceTimersByTime(1000);
            });

            expect(cardIds()).toEqual([`keeta-intake-card-${SECOND_VIEW_ID}`]);
            expect(screen.queryByTestId("keeta-intake-reject-sheet")).toBeNull();
        });

        // A tap made on the old branch can be answered after the switch. An answer that leaves its order New (Keeta
        // has not confirmed, or refused) names an order the new branch never listed: it must not become a card there.
        const LATE_ANSWERS: KeetaOrderActionOutcome[] = ["RETRYING", "KEETA_REJECTED"];

        it.each(LATE_ANSWERS)("does not take a late %s answer for the old branch's order into the new branch's panel", async outcome => {
            listPerBranch();
            const pending = deferred<KeetaOrderActionResultTO>();
            mockAccept.mockReturnValue(pending.promise);
            const view = await renderPage("branch-1");
            await tap(`keeta-intake-accept-${FIRST_VIEW_ID}`);
            view.rerender(<Page branchId="branch-2" />);
            await act(async () => undefined);

            await act(async () => {
                pending.resolve(
                    makeKeetaActionResult({ outcome, state: firstOrder({ pendingAction: outcome === "RETRYING" ? "CONFIRM" : null }) })
                );
            });

            expect(cardIds()).toEqual([`keeta-intake-card-${SECOND_VIEW_ID}`]);
        });

        it.each(LATE_ANSWERS)(
            "does not take a late %s answer to a reject of the old branch's order into the new branch's panel",
            async outcome => {
                listPerBranch();
                const pending = deferred<KeetaOrderActionResultTO>();
                mockReject.mockReturnValue(pending.promise);
                const view = await renderPage("branch-1");
                await tap(`keeta-intake-reject-${FIRST_VIEW_ID}`);
                fireEvent.click(screen.getByLabelText("Out of ingredients"));
                await tap("keeta-intake-reject-sheet-confirm");
                view.rerender(<Page branchId="branch-2" />);
                await act(async () => undefined);

                await act(async () => {
                    pending.resolve(
                        makeKeetaActionResult({
                            action: "CANCEL",
                            outcome,
                            state: firstOrder({ pendingAction: outcome === "RETRYING" ? "CANCEL" : null }),
                        })
                    );
                });

                expect(mockReject).toHaveBeenCalledWith(41, { cancelCode: 500001 });
                expect(cardIds()).toEqual([`keeta-intake-card-${SECOND_VIEW_ID}`]);
                expect(screen.queryByTestId("keeta-intake-reject-sheet")).toBeNull();
            }
        );

        it("shows nothing for a branch that answers that the integration is off", async () => {
            mockFetchOrders.mockImplementation(async (branchId: string) => {
                if (branchId === "branch-1") return [firstOrder()];
                throw new KeetaApiError("The Keeta integration is switched off", 409);
            });
            const view = await renderPage("branch-1");

            view.rerender(<Page branchId="branch-2" />);
            await act(async () => undefined);

            expect(screen.queryByTestId("keeta-intake-panel")).toBeNull();
            expect(mockUseAlertAudio).toHaveBeenLastCalledWith(null, null);
        });
    });

    describe("an answer that comes after the stack has moved on", () => {
        // The same branch, no switch: the list read after a reconnect no longer names the order, and the answer to
        // the tap made before it still says New. The feed has neither finished nor held that order, so it would
        // store it again, as a New order no push is left to take off.
        it("does not bring back an order that the list read after a reconnect no longer names", async () => {
            let reconnect: () => void = () => undefined;
            mockConnectSocket.mockImplementation((onConnect: () => void) => {
                reconnect = onConnect;
                onConnect();
                return jest.fn<void, []>();
            });
            mockFetchOrders.mockResolvedValue([firstOrder(), secondOrder()]);
            const pending = deferred<KeetaOrderActionResultTO>();
            mockAccept.mockReturnValue(pending.promise);
            await renderPage();
            await tap(`keeta-intake-accept-${FIRST_VIEW_ID}`);
            mockFetchOrders.mockResolvedValue([secondOrder()]);
            act(() => reconnect());
            await act(async () => undefined);
            expect(cardIds()).toEqual([`keeta-intake-card-${SECOND_VIEW_ID}`]);

            await act(async () => {
                pending.resolve(makeKeetaActionResult({ outcome: "RETRYING", state: firstOrder({ pendingAction: "CONFIRM" }) }));
            });

            expect(cardIds()).toEqual([`keeta-intake-card-${SECOND_VIEW_ID}`]);
        });

        it("still locks the card of an order that is on the stack when the answer comes back after a reconnect", async () => {
            let reconnect: () => void = () => undefined;
            mockConnectSocket.mockImplementation((onConnect: () => void) => {
                reconnect = onConnect;
                onConnect();
                return jest.fn<void, []>();
            });
            mockFetchOrders.mockResolvedValue([firstOrder()]);
            const pending = deferred<KeetaOrderActionResultTO>();
            mockAccept.mockReturnValue(pending.promise);
            await renderPage();
            await tap(`keeta-intake-accept-${FIRST_VIEW_ID}`);
            act(() => reconnect());
            await act(async () => undefined);

            await act(async () => {
                pending.resolve(makeKeetaActionResult({ outcome: "RETRYING", state: firstOrder({ pendingAction: "CONFIRM" }) }));
            });

            expect(cardIds()).toEqual([`keeta-intake-card-${FIRST_VIEW_ID}`]);
            expect(asButton(screen.getByTestId(`keeta-intake-accept-${FIRST_VIEW_ID}`)).disabled).toBe(true);
        });
    });
});
