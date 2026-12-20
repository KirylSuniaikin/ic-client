import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { act, fireEvent, screen, within } from "@testing-library/react";

// Reaches OrderCard, whose order-edit popup imports PizzaLoader; lottie-web obtains a real 2D canvas
// context at import time, which jsdom does not provide.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));

// Factoryless jest.mock(): automocks of the API module and of the sound.
jest.mock("../../../_shared/hooks/useAlertAudio");
jest.mock("../../../../../shared/api/keetaOrders");

import { acceptKeetaOrder, rejectKeetaOrder } from "../../../../../shared/api/keetaOrders";
import { useAlertAudio } from "../../../_shared/hooks/useAlertAudio";
import { KeetaApiError } from "../../types";
import {
    makeKeetaActionResult,
    makeKeetaOrderFeed,
    makeKeetaOrderPush,
    makeKeetaOrderState,
    makeKeetaPushEmitter,
} from "../keetaOrderFixtures.testutil";
import type {
    KeetaOrderActionOutcome,
    KeetaOrderActionResultTO,
    KeetaOrderFeed,
    KeetaOrderPushEvent,
    KeetaOrderPushTO,
    KeetaOrderStateTO,
} from "../types";
import { asButton, deferred, renderIntake } from "./keetaIntake.testutil";

const mockAccept = jest.mocked(acceptKeetaOrder);
const mockReject = jest.mocked(rejectKeetaOrder);
const mockUseAlertAudio = jest.mocked(useAlertAudio);

const FIRST_VIEW_ID = "756823555550101";
const SECOND_VIEW_ID = "756823555550102";
const SHEET = "keeta-intake-reject-sheet";

const KEETA_REFUSAL = "Keeta refused: Order status does not support this (code 2090006004)";

/** The outcomes that need none of Keeta's own words, with what staff read for each. */
const OUTCOME_TEXTS: [KeetaOrderActionOutcome, string][] = [
    ["IN_PROGRESS", "Keeta is already being asked. Wait a moment."],
    ["NOT_FOUND", "This is not a Keeta order any more."],
    ["DISABLED", "The Keeta integration is switched off."],
    ["NO_ACTIVE_TOKEN", "Keeta is not connected. Ask the owner to reconnect it."],
];

/** The order the fixtures describe, as the feed would list it. */
function waiting(overrides: Partial<KeetaOrderStateTO> = {}): KeetaOrderStateTO {
    return makeKeetaOrderState({ orderId: 42, ...overrides });
}

/** A second order, received a minute after the first. */
function secondOrder(overrides: Partial<KeetaOrderStateTO> = {}): KeetaOrderStateTO {
    return makeKeetaOrderState({
        orderId: 43,
        orderViewId: SECOND_VIEW_ID,
        receivedAt: "2026-10-23T12:01:06",
        ...overrides,
    });
}

function refusal(overrides: Partial<KeetaOrderActionResultTO> = {}): KeetaOrderActionResultTO {
    return makeKeetaActionResult({
        outcome: "KEETA_REJECTED",
        keetaCode: 2090006004,
        keetaMessage: "Order status does not support this",
        state: waiting(),
        ...overrides,
    });
}

/** Taps, then lets the promises the tap started (a mocked call, its answer) settle. */
async function tap(testId: string): Promise<void> {
    fireEvent.click(screen.getByTestId(testId));
    await act(async () => undefined);
}

const accept = (orderViewId: string = FIRST_VIEW_ID): string => `keeta-intake-accept-${orderViewId}`;
const reject = (orderViewId: string = FIRST_VIEW_ID): string => `keeta-intake-reject-${orderViewId}`;
const failure = (orderViewId: string = FIRST_VIEW_ID): string => `keeta-intake-failure-${orderViewId}`;

function isDisabled(testId: string): boolean {
    return asButton(screen.getByTestId(testId)).disabled;
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

function choose(label: string): void {
    fireEvent.click(screen.getByLabelText(label));
}

/** Runs the closing transition of a sheet to its end. */
function finishTransitions(): void {
    act(() => {
        jest.advanceTimersByTime(1000);
    });
}

beforeEach(() => {
    mockUseAlertAudio.mockReturnValue({ stopSound: jest.fn<void, []>() });
    // 12:00:10 in Bahrain, a few seconds after the fixture's order was received.
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-10-23T09:00:10Z"));
});

afterEach(() => {
    jest.useRealTimers();
});

describe("KeetaOrderIntake: the two buttons", () => {
    it("labels the way to take the order Accept and the way to turn it away Reject", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));

        const card = screen.getByTestId(`keeta-intake-card-${FIRST_VIEW_ID}`);
        expect(within(card).getByRole("button", { name: "Accept" })).toBe(screen.getByTestId(accept()));
        expect(within(card).getByRole("button", { name: "Reject" })).toBe(screen.getByTestId(reject()));
    });

    it("accepts through the button that reads Accept", async () => {
        mockAccept.mockResolvedValue(makeKeetaActionResult());
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting({ orderId: 4711 })] }));

        fireEvent.click(screen.getByRole("button", { name: "Accept" }));
        await act(async () => undefined);

        expect(mockAccept).toHaveBeenCalledWith(4711);
    });

    it("opens the reject sheet, and asks Keeta nothing, through the button that reads Reject", async () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));

        fireEvent.click(screen.getByRole("button", { name: "Reject" }));
        await act(async () => undefined);

        expect(screen.getByTestId(SHEET)).toBeTruthy();
        expect(mockAccept).not.toHaveBeenCalled();
        expect(mockReject).not.toHaveBeenCalled();
    });
});

describe("KeetaOrderIntake: Accept", () => {
    it("asks Keeta to accept the order, by our order id", async () => {
        mockAccept.mockResolvedValue(makeKeetaActionResult());
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting({ orderId: 4711 })] }));

        await tap(accept());

        expect(mockAccept).toHaveBeenCalledTimes(1);
        expect(mockAccept).toHaveBeenCalledWith(4711);
    });

    it("asks nothing of Keeta before it is tapped", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));

        expect(mockAccept).not.toHaveBeenCalled();
        expect(mockReject).not.toHaveBeenCalled();
    });

    it("hands the state of the answer to the feed", async () => {
        const result = makeKeetaActionResult();
        mockAccept.mockResolvedValue(result);
        const feed = makeKeetaOrderFeed({ newOrders: [waiting()] });
        renderIntake(feed);

        await tap(accept());

        expect(feed.applyState).toHaveBeenCalledTimes(1);
        expect(feed.applyState).toHaveBeenCalledWith(result.state);
    });

    it("leaves the card and says nothing when Keeta took the accept: the order leaves by its new state", async () => {
        mockAccept.mockResolvedValue(makeKeetaActionResult({ outcome: "DONE" }));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));

        await tap(accept());

        expect(screen.getByTestId(`keeta-intake-card-${FIRST_VIEW_ID}`)).toBeTruthy();
        expect(screen.queryByTestId(failure())).toBeNull();
    });

    it("says nothing when Keeta had the accept already", async () => {
        mockAccept.mockResolvedValue(makeKeetaActionResult({ outcome: "ALREADY_DONE" }));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));

        await tap(accept());

        expect(screen.queryByTestId(failure())).toBeNull();
    });

    it("applies no state when the answer carries none", async () => {
        mockAccept.mockResolvedValue(makeKeetaActionResult({ outcome: "NOT_FOUND", state: null }));
        const feed = makeKeetaOrderFeed({ newOrders: [waiting()] });
        renderIntake(feed);

        await tap(accept());

        expect(feed.applyState).not.toHaveBeenCalled();
        expect(textOf(failure())).toBe("This is not a Keeta order any more.");
    });

    it("shows Keeta's code and message when Keeta refuses, keeps the order, and lets staff tap again", async () => {
        mockAccept.mockResolvedValue(refusal());
        const feed = makeKeetaOrderFeed({ newOrders: [waiting()] });
        renderIntake(feed);

        await tap(accept());

        expect(textOf(failure())).toBe(KEETA_REFUSAL);
        expect(screen.getByTestId(`keeta-intake-card-${FIRST_VIEW_ID}`)).toBeTruthy();
        expect(feed.applyState).toHaveBeenCalledWith(refusal().state);
        expect(isDisabled(accept())).toBe(false);
        expect(isDisabled(reject())).toBe(false);
    });

    it("takes the next tap as a new try: the old refusal goes at once and the call is made again", async () => {
        const second = deferred<KeetaOrderActionResultTO>();
        mockAccept.mockResolvedValueOnce(refusal()).mockReturnValueOnce(second.promise);
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(accept());
        expect(textOf(failure())).toBe(KEETA_REFUSAL);

        await tap(accept());

        expect(mockAccept).toHaveBeenCalledTimes(2);
        expect(screen.queryByTestId(failure())).toBeNull();
        await act(async () => {
            second.resolve(makeKeetaActionResult());
        });
    });

    it("keeps the order and says it is being retried when Keeta has not confirmed", async () => {
        mockAccept.mockResolvedValue(refusal({ outcome: "RETRYING" }));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));

        await tap(accept());

        expect(textOf(failure())).toBe(
            "Keeta has not confirmed yet; it is being retried: Order status does not support this (code 2090006004)"
        );
        expect(screen.getByTestId(`keeta-intake-card-${FIRST_VIEW_ID}`)).toBeTruthy();
    });

    it.each(OUTCOME_TEXTS)("shows the text of %s on the card", async (outcome, text) => {
        mockAccept.mockResolvedValue(makeKeetaActionResult({ outcome, keetaCode: null, keetaMessage: null }));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));

        await tap(accept());

        expect(textOf(failure())).toBe(text);
    });

    it("shows what Keeta said when it calls the request invalid or the order moved on", async () => {
        mockAccept.mockResolvedValue(
            makeKeetaActionResult({ outcome: "INVALID_STATE", keetaCode: null, keetaMessage: "The order is already accepted." })
        );
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));

        await tap(accept());

        expect(textOf(failure())).toBe("The order is already accepted.");
    });

    it("shows the message of a call that threw", async () => {
        mockAccept.mockRejectedValue(new KeetaApiError("Only a manager can do this", 403));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));

        await tap(accept());

        expect(textOf(failure())).toBe("Only a manager can do this");
        expect(isDisabled(accept())).toBe(false);
    });

    const THROWN_WITHOUT_WORDS: [string, unknown][] = [
        ["an error with no message", new Error("")],
        ["a string", "boom"],
        ["nothing", undefined],
    ];

    it.each(THROWN_WITHOUT_WORDS)("says the request failed when %s was thrown", async (_description, thrown) => {
        mockAccept.mockRejectedValue(thrown);
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));

        await tap(accept());

        expect(textOf(failure())).toBe("Request failed");
    });

    it("never takes the order off the stack itself, whatever the answer", async () => {
        mockAccept.mockResolvedValue(refusal());
        const feed = makeKeetaOrderFeed({ newOrders: [waiting()] });
        renderIntake(feed);

        await tap(accept());
        await tap(accept());

        expect(screen.getAllByTestId(/^keeta-intake-card-/)).toHaveLength(1);
    });
});

describe("KeetaOrderIntake: while a call runs", () => {
    it("disables both buttons of the card and says it is sending to Keeta", async () => {
        const pending = deferred<KeetaOrderActionResultTO>();
        mockAccept.mockReturnValue(pending.promise);
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));

        await tap(accept());

        expect(isDisabled(accept())).toBe(true);
        expect(isDisabled(reject())).toBe(true);
        expect(textOf(`keeta-intake-sending-${FIRST_VIEW_ID}`)).toBe("Sending to Keeta…");
        await act(async () => {
            pending.resolve(makeKeetaActionResult());
        });
    });

    it("enables the buttons again, and drops the sending line, when the call is answered", async () => {
        const pending = deferred<KeetaOrderActionResultTO>();
        mockAccept.mockReturnValue(pending.promise);
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(accept());

        await act(async () => {
            pending.resolve(refusal());
        });

        expect(isDisabled(accept())).toBe(false);
        expect(isDisabled(reject())).toBe(false);
        expect(screen.queryByTestId(`keeta-intake-sending-${FIRST_VIEW_ID}`)).toBeNull();
    });

    it("enables the buttons again when the call threw", async () => {
        const pending = deferred<KeetaOrderActionResultTO>();
        mockAccept.mockReturnValue(pending.promise);
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(accept());

        await act(async () => {
            pending.reject(new Error("Failed to fetch"));
        });

        expect(isDisabled(accept())).toBe(false);
        expect(textOf(failure())).toBe("Failed to fetch");
    });

    it("sends one call for a double tap", async () => {
        const pending = deferred<KeetaOrderActionResultTO>();
        mockAccept.mockReturnValue(pending.promise);
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));

        await tap(accept());
        await tap(accept());

        expect(mockAccept).toHaveBeenCalledTimes(1);
        await act(async () => {
            pending.resolve(makeKeetaActionResult());
        });
    });

    it("sends one call when two taps land before the card has been redrawn", async () => {
        const pending = deferred<KeetaOrderActionResultTO>();
        mockAccept.mockReturnValue(pending.promise);
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));

        // Nothing is redrawn between two clicks made inside one act: the second finds the button as it was.
        await act(async () => {
            const button = asButton(screen.getByTestId(accept()));
            button.click();
            button.click();
        });

        expect(mockAccept).toHaveBeenCalledTimes(1);
        await act(async () => {
            pending.resolve(makeKeetaActionResult());
        });
    });

    it("leaves the other cards alone", async () => {
        const pending = deferred<KeetaOrderActionResultTO>();
        mockAccept.mockReturnValue(pending.promise);
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting(), secondOrder()] }));

        await tap(accept(FIRST_VIEW_ID));

        expect(isDisabled(accept(FIRST_VIEW_ID))).toBe(true);
        expect(isDisabled(accept(SECOND_VIEW_ID))).toBe(false);
        expect(isDisabled(reject(SECOND_VIEW_ID))).toBe(false);
        expect(screen.queryByTestId(`keeta-intake-sending-${SECOND_VIEW_ID}`)).toBeNull();
        await act(async () => {
            pending.resolve(makeKeetaActionResult());
        });
    });

    it("disables both buttons, and says it is sending, while the backend holds a call of its own for the order", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting({ pendingAction: "CONFIRM" })] }));

        expect(isDisabled(accept())).toBe(true);
        expect(isDisabled(reject())).toBe(true);
        expect(textOf(`keeta-intake-sending-${FIRST_VIEW_ID}`)).toBe("Sending to Keeta…");
    });

    it("enables both buttons when the backend holds no call for the order", () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting({ pendingAction: null })] }));

        expect(isDisabled(accept())).toBe(false);
        expect(isDisabled(reject())).toBe(false);
        expect(screen.queryByTestId(`keeta-intake-sending-${FIRST_VIEW_ID}`)).toBeNull();
    });

    it("calls nothing when a disabled button is tapped", async () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting({ pendingAction: "CANCEL" })] }));

        await tap(accept());
        await tap(reject());

        expect(mockAccept).not.toHaveBeenCalled();
        expect(screen.queryByTestId(SHEET)).toBeNull();
    });

    it("disables both buttons of a New state that has no order id, and calls nothing", async () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting({ orderId: null })] }));

        expect(isDisabled(accept())).toBe(true);
        expect(isDisabled(reject())).toBe(true);
        await tap(accept());
        expect(mockAccept).not.toHaveBeenCalled();
    });
});

describe("KeetaOrderIntake: Reject", () => {
    it("opens the sheet for the order, titled with its number, without calling Keeta", async () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting({ orderViewId: "756823555550042" })] }));

        await tap(reject("756823555550042"));

        expect(screen.getByTestId(SHEET).textContent).toContain("Reject Keeta order #0042");
        expect(textOf(`${SHEET}-confirm`)).toBe("Reject order");
        expect(mockReject).not.toHaveBeenCalled();
    });

    it("offers Keeta's four reasons", async () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));

        await tap(reject());

        expect(screen.getAllByRole("radio")).toHaveLength(4);
        expect(isDisabled(`${SHEET}-confirm`)).toBe(true);
    });

    it("is for the card whose Reject was tapped", async () => {
        mockReject.mockResolvedValue(makeKeetaActionResult({ action: "CANCEL" }));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting(), secondOrder()] }));

        await tap(reject(SECOND_VIEW_ID));
        expect(screen.getByTestId(SHEET).textContent).toContain("Reject Keeta order #0102");
        choose("Staff shortage");
        await tap(`${SHEET}-confirm`);

        expect(mockReject).toHaveBeenCalledWith(43, { cancelCode: 500003 });
    });

    it("sends the chosen reason code with the order id", async () => {
        mockReject.mockResolvedValue(makeKeetaActionResult({ action: "CANCEL" }));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(reject());

        choose("Out of ingredients");
        await tap(`${SHEET}-confirm`);

        expect(mockReject).toHaveBeenCalledTimes(1);
        expect(mockReject).toHaveBeenCalledWith(42, { cancelCode: 500001 });
    });

    it("sends the words of Other, trimmed", async () => {
        // The multiline field of "Other" cancels an animation frame it did not take from the fake clock, which
        // the clock reports on the console; nothing in this test waits for time.
        jest.useRealTimers();
        mockReject.mockResolvedValue(makeKeetaActionResult({ action: "CANCEL" }));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(reject());

        choose("Other (type the reason)");
        fireEvent.change(screen.getByTestId(`${SHEET}-reason-text`), { target: { value: "  Oven broke  " } });
        await tap(`${SHEET}-confirm`);

        expect(mockReject).toHaveBeenCalledWith(42, { cancelCode: 500000, reason: "Oven broke" });
    });

    it("hands the state of the answer to the feed", async () => {
        const result = makeKeetaActionResult({
            action: "CANCEL",
            state: waiting({ state: "REJECTED", orderId: null, lines: null }),
        });
        mockReject.mockResolvedValue(result);
        const feed = makeKeetaOrderFeed({ newOrders: [waiting()] });
        renderIntake(feed);
        await tap(reject());
        choose("Staff shortage");

        await tap(`${SHEET}-confirm`);

        expect(feed.applyState).toHaveBeenCalledWith(result.state);
    });

    it("closes the sheet when Keeta took the reject", async () => {
        mockReject.mockResolvedValue(makeKeetaActionResult({ action: "CANCEL", outcome: "DONE" }));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting(), secondOrder()] }));
        await tap(reject());
        choose("Staff shortage");

        await tap(`${SHEET}-confirm`);
        finishTransitions();

        expect(screen.queryByTestId(SHEET)).toBeNull();
    });

    it("closes the sheet when Keeta had the reject already", async () => {
        mockReject.mockResolvedValue(makeKeetaActionResult({ action: "CANCEL", outcome: "ALREADY_DONE" }));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting(), secondOrder()] }));
        await tap(reject());
        choose("Staff shortage");

        await tap(`${SHEET}-confirm`);
        finishTransitions();

        expect(screen.queryByTestId(SHEET)).toBeNull();
    });

    it("keeps a refusal in the sheet, with Keeta's code and message, and not on the card", async () => {
        mockReject.mockResolvedValue(refusal({ action: "CANCEL" }));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(reject());
        choose("Staff shortage");

        await tap(`${SHEET}-confirm`);
        finishTransitions();

        expect(textOf(`${SHEET}-error`)).toBe(KEETA_REFUSAL);
        expect(screen.getByTestId(SHEET)).toBeTruthy();
        expect(screen.queryByTestId(failure())).toBeNull();
    });

    it("lets staff try again after a refusal, with the refusal gone while the new call runs", async () => {
        const second = deferred<KeetaOrderActionResultTO>();
        mockReject.mockResolvedValueOnce(refusal({ action: "CANCEL" })).mockReturnValueOnce(second.promise);
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(reject());
        choose("Staff shortage");
        await tap(`${SHEET}-confirm`);
        expect(isDisabled(`${SHEET}-confirm`)).toBe(false);

        await tap(`${SHEET}-confirm`);

        expect(mockReject).toHaveBeenCalledTimes(2);
        expect(screen.queryByTestId(`${SHEET}-error`)).toBeNull();
        await act(async () => {
            second.resolve(makeKeetaActionResult({ action: "CANCEL" }));
        });
    });

    it("keeps the text of an outcome that is not done in the sheet", async () => {
        mockReject.mockResolvedValue(makeKeetaActionResult({ action: "CANCEL", outcome: "RETRYING", keetaCode: null, keetaMessage: null }));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(reject());
        choose("Staff shortage");

        await tap(`${SHEET}-confirm`);

        expect(textOf(`${SHEET}-error`)).toBe("Keeta has not confirmed yet; it is being retried");
    });

    it.each(OUTCOME_TEXTS)("keeps the text of %s in the sheet, and not on the card", async (outcome, text) => {
        mockReject.mockResolvedValue(makeKeetaActionResult({ action: "CANCEL", outcome, keetaCode: null, keetaMessage: null }));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(reject());
        choose("Staff shortage");

        await tap(`${SHEET}-confirm`);

        expect(textOf(`${SHEET}-error`)).toBe(text);
        expect(screen.queryByTestId(failure())).toBeNull();
    });

    it("applies no state when the answer to a reject carries none", async () => {
        mockReject.mockResolvedValue(makeKeetaActionResult({ action: "CANCEL", outcome: "NOT_FOUND", state: null }));
        const feed = makeKeetaOrderFeed({ newOrders: [waiting()] });
        renderIntake(feed);
        await tap(reject());
        choose("Staff shortage");

        await tap(`${SHEET}-confirm`);

        expect(feed.applyState).not.toHaveBeenCalled();
        expect(textOf(`${SHEET}-error`)).toBe("This is not a Keeta order any more.");
    });

    it("keeps the message of a call that threw in the sheet", async () => {
        mockReject.mockRejectedValue(new KeetaApiError("Bad gateway", 502));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(reject());
        choose("Staff shortage");

        await tap(`${SHEET}-confirm`);

        expect(textOf(`${SHEET}-error`)).toBe("Bad gateway");
        expect(isDisabled(`${SHEET}-confirm`)).toBe(false);
    });

    it("locks the sheet and the card while the call runs, and ignores a request to close", async () => {
        const pending = deferred<KeetaOrderActionResultTO>();
        mockReject.mockReturnValue(pending.promise);
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(reject());
        choose("Staff shortage");

        await tap(`${SHEET}-confirm`);
        fireEvent.click(screen.getByLabelText("Close"));
        finishTransitions();

        expect(isDisabled(`${SHEET}-confirm`)).toBe(true);
        expect(isDisabled(accept())).toBe(true);
        expect(isDisabled(reject())).toBe(true);
        expect(screen.getByTestId(SHEET)).toBeTruthy();
        await act(async () => {
            pending.resolve(makeKeetaActionResult({ action: "CANCEL" }));
        });
    });

    it("sends one call for a double tap on the confirm", async () => {
        const pending = deferred<KeetaOrderActionResultTO>();
        mockReject.mockReturnValue(pending.promise);
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(reject());
        choose("Staff shortage");

        await tap(`${SHEET}-confirm`);
        await tap(`${SHEET}-confirm`);

        expect(mockReject).toHaveBeenCalledTimes(1);
        await act(async () => {
            pending.resolve(makeKeetaActionResult({ action: "CANCEL" }));
        });
    });

    it("sends one call when two taps on the confirm land before the sheet has been redrawn", async () => {
        const pending = deferred<KeetaOrderActionResultTO>();
        mockReject.mockReturnValue(pending.promise);
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(reject());
        choose("Staff shortage");

        await act(async () => {
            const button = asButton(screen.getByTestId(`${SHEET}-confirm`));
            button.click();
            button.click();
        });

        expect(mockReject).toHaveBeenCalledTimes(1);
        await act(async () => {
            pending.resolve(makeKeetaActionResult({ action: "CANCEL" }));
        });
    });

    it("closes when asked to, without calling Keeta", async () => {
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting(), secondOrder()] }));
        await tap(reject());

        fireEvent.click(screen.getByLabelText("Close"));
        finishTransitions();

        expect(screen.queryByTestId(SHEET)).toBeNull();
        expect(mockReject).not.toHaveBeenCalled();
    });

    it("opens clean for the next order: no choice, and no refusal of the last", async () => {
        mockReject.mockResolvedValue(refusal({ action: "CANCEL" }));
        renderIntake(makeKeetaOrderFeed({ newOrders: [waiting(), secondOrder()] }));
        await tap(reject(FIRST_VIEW_ID));
        choose("Staff shortage");
        await tap(`${SHEET}-confirm`);
        expect(screen.getByTestId(`${SHEET}-error`)).toBeTruthy();
        fireEvent.click(screen.getByLabelText("Close"));
        finishTransitions();

        await tap(reject(SECOND_VIEW_ID));

        expect(screen.getByTestId(SHEET).textContent).toContain("Reject Keeta order #0102");
        expect(screen.queryByTestId(`${SHEET}-error`)).toBeNull();
        expect(isDisabled(`${SHEET}-confirm`)).toBe(true);
    });
});

describe("KeetaOrderIntake: the sheet and the stack", () => {
    it("closes when its order leaves the stack, and stays closed if the order comes back", async () => {
        const first = waiting();
        const second = secondOrder();
        const view = renderIntake(makeKeetaOrderFeed({ newOrders: [first, second] }));
        await tap(reject(FIRST_VIEW_ID));
        expect(screen.getByTestId(SHEET)).toBeTruthy();

        view.rerenderWith(makeKeetaOrderFeed({ newOrders: [second] }));
        finishTransitions();

        expect(screen.queryByTestId(SHEET)).toBeNull();
        expect(screen.getByTestId(`keeta-intake-card-${SECOND_VIEW_ID}`)).toBeTruthy();
        view.rerenderWith(makeKeetaOrderFeed({ newOrders: [first, second] }));
        finishTransitions();
        expect(screen.queryByTestId(SHEET)).toBeNull();
    });

    it("stays open while other orders come and go", async () => {
        const first = waiting();
        const view = renderIntake(makeKeetaOrderFeed({ newOrders: [first] }));
        await tap(reject(FIRST_VIEW_ID));

        view.rerenderWith(makeKeetaOrderFeed({ newOrders: [first, secondOrder()] }));
        finishTransitions();

        expect(screen.getByTestId(SHEET)).toBeTruthy();
    });

    it("is gone with the panel when the last order leaves", async () => {
        const view = renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(reject());

        view.rerenderWith(makeKeetaOrderFeed({ newOrders: [] }));

        expect(screen.queryByTestId(SHEET)).toBeNull();
        expect(screen.queryByTestId("keeta-intake-panel")).toBeNull();
    });

    it("does not write the late answer for one order onto the sheet of another", async () => {
        const pending = deferred<KeetaOrderActionResultTO>();
        mockReject.mockReturnValue(pending.promise);
        const first = waiting();
        const second = secondOrder();
        const view = renderIntake(makeKeetaOrderFeed({ newOrders: [first, second] }));
        await tap(reject(FIRST_VIEW_ID));
        choose("Staff shortage");
        await tap(`${SHEET}-confirm`);
        view.rerenderWith(makeKeetaOrderFeed({ newOrders: [second] }));
        finishTransitions();
        await tap(reject(SECOND_VIEW_ID));
        expect(screen.getByTestId(SHEET).textContent).toContain("Reject Keeta order #0102");
        choose("Staff shortage");

        await act(async () => {
            pending.resolve(refusal({ action: "CANCEL" }));
        });

        expect(screen.queryByTestId(`${SHEET}-error`)).toBeNull();
        expect(isDisabled(`${SHEET}-confirm`)).toBe(false);
    });
});

describe("KeetaOrderIntake: an answer that comes after its order has left the stack", () => {
    /** The page after the first order has left: another stack, the same feed functions (the feed's are stable). */
    function withoutFirst(feed: KeetaOrderFeed): KeetaOrderFeed {
        return makeKeetaOrderFeed({ newOrders: [secondOrder()], applyState: feed.applyState, onPush: feed.onPush });
    }

    async function tapAcceptThenLoseTheOrder(
        answer: Promise<KeetaOrderActionResultTO>
    ): Promise<KeetaOrderFeed> {
        mockAccept.mockReturnValue(answer);
        const feed = makeKeetaOrderFeed({ newOrders: [waiting(), secondOrder()] });
        const view = renderIntake(feed);
        await tap(accept());
        view.rerenderWith(withoutFirst(feed));
        return feed;
    }

    async function confirmRejectThenLoseTheOrder(
        answer: Promise<KeetaOrderActionResultTO>
    ): Promise<KeetaOrderFeed> {
        mockReject.mockReturnValue(answer);
        const feed = makeKeetaOrderFeed({ newOrders: [waiting(), secondOrder()] });
        const view = renderIntake(feed);
        await tap(reject());
        choose("Staff shortage");
        await tap(`${SHEET}-confirm`);
        view.rerenderWith(withoutFirst(feed));
        return feed;
    }

    describe("Accept", () => {
        it("hands the feed nothing when the answer still says New", async () => {
            const pending = deferred<KeetaOrderActionResultTO>();
            const feed = await tapAcceptThenLoseTheOrder(pending.promise);

            await act(async () => {
                pending.resolve(refusal({ outcome: "RETRYING" }));
            });

            expect(feed.applyState).not.toHaveBeenCalled();
        });

        it("still hands the feed the answer that says the order is accepted", async () => {
            const pending = deferred<KeetaOrderActionResultTO>();
            const feed = await tapAcceptThenLoseTheOrder(pending.promise);
            const accepted = makeKeetaActionResult();

            await act(async () => {
                pending.resolve(accepted);
            });

            expect(feed.applyState).toHaveBeenCalledTimes(1);
            expect(feed.applyState).toHaveBeenCalledWith(accepted.state);
        });
    });

    describe("Reject", () => {
        it("hands the feed nothing when the answer still says New", async () => {
            const pending = deferred<KeetaOrderActionResultTO>();
            const feed = await confirmRejectThenLoseTheOrder(pending.promise);

            await act(async () => {
                pending.resolve(refusal({ action: "CANCEL", outcome: "RETRYING" }));
            });

            expect(feed.applyState).not.toHaveBeenCalled();
        });

        it("still hands the feed the answer that says the order is rejected", async () => {
            const pending = deferred<KeetaOrderActionResultTO>();
            const feed = await confirmRejectThenLoseTheOrder(pending.promise);
            const rejected = makeKeetaActionResult({
                action: "CANCEL",
                state: waiting({ state: "REJECTED", orderId: null, lines: null }),
            });

            await act(async () => {
                pending.resolve(rejected);
            });

            expect(feed.applyState).toHaveBeenCalledTimes(1);
            expect(feed.applyState).toHaveBeenCalledWith(rejected.state);
        });
    });

    describe("while the order is still on the stack", () => {
        it("hands the feed the state of a reject that Keeta has not confirmed: the card locks while it retries", async () => {
            const answered = waiting({ pendingAction: "CANCEL" });
            mockReject.mockResolvedValue(refusal({ action: "CANCEL", outcome: "RETRYING", state: answered }));
            const feed = makeKeetaOrderFeed({ newOrders: [waiting()] });
            renderIntake(feed);
            await tap(reject());
            choose("Staff shortage");

            await tap(`${SHEET}-confirm`);

            expect(feed.applyState).toHaveBeenCalledTimes(1);
            expect(feed.applyState).toHaveBeenCalledWith(answered);
        });

        it("hands the feed the state of an accept that Keeta has not confirmed: the card locks while it retries", async () => {
            const answered = waiting({ pendingAction: "CONFIRM" });
            mockAccept.mockResolvedValue(refusal({ outcome: "RETRYING", state: answered }));
            const feed = makeKeetaOrderFeed({ newOrders: [waiting()] });
            renderIntake(feed);

            await tap(accept());

            expect(feed.applyState).toHaveBeenCalledTimes(1);
            expect(feed.applyState).toHaveBeenCalledWith(answered);
        });
    });
});

describe("KeetaOrderIntake: pushes", () => {
    function renderWithPushes(newOrders: KeetaOrderStateTO[]): {
        feed: KeetaOrderFeed;
        emit: (push: KeetaOrderPushTO) => void;
        rerenderWith: (feed: KeetaOrderFeed) => void;
        unmount: () => void;
    } {
        const emitter = makeKeetaPushEmitter();
        const feed = makeKeetaOrderFeed({ newOrders, onPush: emitter.onPush });
        const view = renderIntake(feed);
        return {
            feed,
            emit: push => act(() => emitter.emit(push)),
            rerenderWith: view.rerenderWith,
            unmount: view.unmount,
        };
    }

    function push(event: KeetaOrderPushEvent, state: KeetaOrderStateTO, message: string | null = null): KeetaOrderPushTO {
        return makeKeetaOrderPush({ event, message, state });
    }

    describe("a failed accept or cancel", () => {
        const FAILED_EVENTS: KeetaOrderPushEvent[] = ["ACCEPT_FAILED", "CANCEL_FAILED"];

        it.each(FAILED_EVENTS)("shows the message of %s on the card of its order", event => {
            const { emit } = renderWithPushes([waiting()]);

            emit(push(event, waiting(), "Keeta did not take the accept of order #101: KEETA_REJECTED, code 2090006004"));

            expect(textOf(failure())).toBe("Keeta did not take the accept of order #101: KEETA_REJECTED, code 2090006004");
        });

        it("falls back to the text of the last action when the push has no message", () => {
            const { emit } = renderWithPushes([waiting()]);
            const state = waiting({
                lastAction: {
                    action: "CONFIRM",
                    status: "FAILED",
                    outcome: "KEETA_REJECTED",
                    keetaCode: 2090006004,
                    keetaMessage: "Order status does not support this",
                    attempts: 3,
                    requestedBy: "sara",
                    requestedAt: "2026-10-23T12:01:00",
                    completedAt: "2026-10-23T12:01:09",
                },
            });

            emit(push("ACCEPT_FAILED", state, null));

            expect(textOf(failure())).toBe(KEETA_REFUSAL);
        });

        it("shows it on that card only", () => {
            const { emit } = renderWithPushes([waiting(), secondOrder()]);

            emit(push("ACCEPT_FAILED", secondOrder(), "Keeta did not take it"));

            expect(textOf(failure(SECOND_VIEW_ID))).toBe("Keeta did not take it");
            expect(screen.queryByTestId(failure(FIRST_VIEW_ID))).toBeNull();
        });

        it("shows nothing for an order that is not on the stack", () => {
            const { emit } = renderWithPushes([waiting()]);

            emit(push("ACCEPT_FAILED", secondOrder(), "Keeta did not take it"));

            expect(screen.queryByText("Keeta did not take it")).toBeNull();
            expect(screen.queryByTestId(failure(SECOND_VIEW_ID))).toBeNull();
        });

        it("does not show it for an order that comes to the stack later", () => {
            const { emit, rerenderWith } = renderWithPushes([waiting()]);
            emit(push("ACCEPT_FAILED", secondOrder(), "Keeta did not take it"));

            rerenderWith(makeKeetaOrderFeed({ newOrders: [waiting(), secondOrder()] }));

            expect(screen.queryByTestId(failure(SECOND_VIEW_ID))).toBeNull();
        });

        it("stays on the card until its next tap, and a newer failure replaces it", () => {
            const { emit } = renderWithPushes([waiting()]);

            emit(push("ACCEPT_FAILED", waiting(), "first failure"));
            emit(push("CANCEL_FAILED", waiting(), "second failure"));

            expect(textOf(failure())).toBe("second failure");
        });

        it("goes the moment Accept is tapped", async () => {
            const pending = deferred<KeetaOrderActionResultTO>();
            mockAccept.mockReturnValue(pending.promise);
            const { emit } = renderWithPushes([waiting()]);
            emit(push("ACCEPT_FAILED", waiting(), "Keeta did not take the accept"));

            await tap(accept());

            expect(screen.queryByTestId(failure())).toBeNull();
            await act(async () => {
                pending.resolve(makeKeetaActionResult());
            });
        });

        it("goes the moment Reject is tapped", async () => {
            const { emit } = renderWithPushes([waiting()]);
            emit(push("CANCEL_FAILED", waiting(), "Keeta did not take the cancel"));

            await tap(reject());

            expect(screen.queryByTestId(failure())).toBeNull();
        });

        it("goes with the order when it leaves the stack", () => {
            const { emit, rerenderWith } = renderWithPushes([waiting(), secondOrder()]);
            emit(push("ACCEPT_FAILED", waiting(), "Keeta did not take the accept"));

            rerenderWith(makeKeetaOrderFeed({ newOrders: [secondOrder()] }));
            rerenderWith(makeKeetaOrderFeed({ newOrders: [waiting(), secondOrder()] }));

            expect(screen.queryByTestId(failure(FIRST_VIEW_ID))).toBeNull();
        });
    });

    describe("the other events", () => {
        const QUIET_EVENTS: KeetaOrderPushEvent[] = [
            "INGESTED",
            "ACCEPTED",
            "REJECTED",
            "CANCELLED",
            "CANCELLED_BY_KEETA",
            "CANCEL_IGNORED",
            "PREPARE_FAILED",
            "RIDER",
            "RIDER_CANCELLED",
            "DELIVERED",
            "REFUND",
        ];

        it.each(QUIET_EVENTS)("show nothing on the card or in the panel for %s", event => {
            const { emit } = renderWithPushes([waiting()]);

            emit(push(event, waiting(), "Something happened to the order"));

            expect(screen.queryByTestId(failure())).toBeNull();
            expect(screen.queryByTestId("keeta-intake-notice")).toBeNull();
            expect(screen.queryByText("Something happened to the order")).toBeNull();
        });
    });

    describe("an order accepted by the server", () => {
        const autoAccepted = (overrides: Partial<KeetaOrderStateTO> = {}): KeetaOrderStateTO =>
            waiting({ state: "ACCEPTED", lines: null, acceptedAuto: true, ...overrides });

        it("shows that it was auto-accepted, with its number, in the panel", () => {
            const { emit } = renderWithPushes([waiting()]);

            emit(push("AUTO_ACCEPTED", autoAccepted(), "Keeta order #101 was accepted automatically"));

            expect(textOf("keeta-intake-notice")).toBe("Keeta #0101 auto-accepted");
            expect(screen.getByTestId("keeta-intake-card-" + FIRST_VIEW_ID)).toBeTruthy();
        });

        it("shows the notice inside the panel, and not as an element of its own beside it", () => {
            const { emit } = renderWithPushes([waiting()]);

            emit(push("AUTO_ACCEPTED", autoAccepted(), null));

            const panel = screen.getByTestId("keeta-intake-panel");
            expect(within(panel).getByTestId("keeta-intake-notice").textContent).toBe("Keeta #0101 auto-accepted");
            expect(screen.getAllByTestId("keeta-intake-notice")).toHaveLength(1);
        });

        it("keeps the panel on screen for the notice when the order was the last one waiting", () => {
            const { emit, rerenderWith } = renderWithPushes([waiting()]);

            emit(push("AUTO_ACCEPTED", autoAccepted(), null));
            rerenderWith(makeKeetaOrderFeed({ newOrders: [] }));

            expect(screen.getByTestId("keeta-intake-panel")).toBeTruthy();
            expect(screen.queryByTestId(`keeta-intake-card-${FIRST_VIEW_ID}`)).toBeNull();
            expect(textOf("keeta-intake-notice")).toBe("Keeta #0101 auto-accepted");
        });

        it("takes the notice away after 8 seconds, and the panel with it when nothing waits", () => {
            const { emit, rerenderWith } = renderWithPushes([waiting()]);
            emit(push("AUTO_ACCEPTED", autoAccepted(), null));
            rerenderWith(makeKeetaOrderFeed({ newOrders: [] }));

            act(() => {
                jest.advanceTimersByTime(7999);
            });
            expect(screen.getByTestId("keeta-intake-notice")).toBeTruthy();

            act(() => {
                jest.advanceTimersByTime(1);
            });
            expect(screen.queryByTestId("keeta-intake-notice")).toBeNull();
            expect(screen.queryByTestId("keeta-intake-panel")).toBeNull();
        });

        it("shows nothing at all while the integration is off, notice or not", () => {
            const { emit, rerenderWith } = renderWithPushes([waiting()]);
            emit(push("AUTO_ACCEPTED", autoAccepted(), null));
            expect(screen.getByTestId("keeta-intake-notice")).toBeTruthy();

            rerenderWith(makeKeetaOrderFeed({ enabled: false, newOrders: [] }));

            expect(screen.queryByTestId("keeta-intake-panel")).toBeNull();
            expect(screen.queryByTestId("keeta-intake-notice")).toBeNull();
        });

        it("shows the notice for an order that was already off the stack when the push was heard", () => {
            const { emit } = renderWithPushes([secondOrder()]);

            emit(push("AUTO_ACCEPTED", autoAccepted(), null));

            expect(textOf("keeta-intake-notice")).toBe("Keeta #0101 auto-accepted");
            expect(screen.getByTestId(`keeta-intake-card-${SECOND_VIEW_ID}`)).toBeTruthy();
        });

        it("shows one notice for each order", () => {
            const { emit } = renderWithPushes([waiting(), secondOrder()]);

            emit(push("AUTO_ACCEPTED", autoAccepted(), null));
            emit(push("AUTO_ACCEPTED", autoAccepted({ orderViewId: SECOND_VIEW_ID, orderId: 43 }), null));

            expect(screen.getAllByTestId("keeta-intake-notice").map(notice => notice.textContent)).toEqual([
                "Keeta #0101 auto-accepted",
                "Keeta #0102 auto-accepted",
            ]);
        });

        it("shows one notice for an order announced twice, and counts its 8 seconds from the last", () => {
            const { emit } = renderWithPushes([waiting()]);
            emit(push("AUTO_ACCEPTED", autoAccepted(), null));
            act(() => {
                jest.advanceTimersByTime(5000);
            });

            emit(push("AUTO_ACCEPTED", autoAccepted(), null));
            act(() => {
                jest.advanceTimersByTime(5000);
            });

            expect(screen.getAllByTestId("keeta-intake-notice")).toHaveLength(1);
            act(() => {
                jest.advanceTimersByTime(3000);
            });
            expect(screen.queryByTestId("keeta-intake-notice")).toBeNull();
        });

        it("takes each notice away on its own time", () => {
            const { emit } = renderWithPushes([waiting(), secondOrder()]);
            emit(push("AUTO_ACCEPTED", autoAccepted(), null));
            act(() => {
                jest.advanceTimersByTime(3000);
            });
            emit(push("AUTO_ACCEPTED", autoAccepted({ orderViewId: SECOND_VIEW_ID, orderId: 43 }), null));

            act(() => {
                jest.advanceTimersByTime(5000);
            });

            expect(screen.getAllByTestId("keeta-intake-notice").map(notice => notice.textContent)).toEqual([
                "Keeta #0102 auto-accepted",
            ]);
        });

        it("puts the notice below the cards, so that no card moves under a finger when it appears", () => {
            const { emit } = renderWithPushes([waiting()]);

            emit(push("AUTO_ACCEPTED", autoAccepted({ orderViewId: SECOND_VIEW_ID, orderId: 43 }), null));

            const inPanelOrder = screen.getAllByTestId(/^keeta-intake-(card-|notice)/);
            expect(inPanelOrder.map(element => element.getAttribute("data-testid"))).toEqual([
                `keeta-intake-card-${FIRST_VIEW_ID}`,
                "keeta-intake-notice",
            ]);
        });
    });

    describe("the subscription", () => {
        it("registers one listener for the life of the panel, not one per render", () => {
            const unsubscribe = jest.fn<void, []>();
            const onPush = jest.fn((): (() => void) => unsubscribe);
            const feed = makeKeetaOrderFeed({ newOrders: [waiting()], onPush });
            const view = renderIntake(feed);

            view.rerenderWith(feed);
            view.rerenderWith(feed);

            expect(onPush).toHaveBeenCalledTimes(1);
            expect(unsubscribe).not.toHaveBeenCalled();
        });

        it("unsubscribes when the panel goes away", () => {
            const unsubscribe = jest.fn<void, []>();
            const feed = makeKeetaOrderFeed({ newOrders: [waiting()], onPush: jest.fn((): (() => void) => unsubscribe) });
            const view = renderIntake(feed);

            view.unmount();

            expect(unsubscribe).toHaveBeenCalledTimes(1);
        });

        it("hears pushes while the panel shows nothing", () => {
            const { emit } = renderWithPushes([]);
            expect(screen.queryByTestId("keeta-intake-panel")).toBeNull();

            emit(push("AUTO_ACCEPTED", waiting({ state: "ACCEPTED", lines: null }), null));

            expect(textOf("keeta-intake-notice")).toBe("Keeta #0101 auto-accepted");
        });

        it("leaves no timer running when the panel goes away with a notice on screen", () => {
            const { emit, unmount } = renderWithPushes([waiting()]);
            emit(push("AUTO_ACCEPTED", waiting({ state: "ACCEPTED", lines: null }), null));

            unmount();

            expect(jest.getTimerCount()).toBe(0);
        });
    });
});

describe("KeetaOrderIntake: the card and the feed together", () => {
    it("keeps the card of a refused order, with its refusal, through a new render of the feed", async () => {
        mockAccept.mockResolvedValue(refusal());
        const first = waiting();
        const view = renderIntake(makeKeetaOrderFeed({ newOrders: [first] }));
        await tap(accept());

        view.rerenderWith(makeKeetaOrderFeed({ newOrders: [first] }));

        expect(textOf(failure())).toBe(KEETA_REFUSAL);
    });

    it("keeps the lines and locks the card when the feed passes on the state of a retried accept", async () => {
        const answered = waiting({ pendingAction: "CONFIRM" });
        mockAccept.mockResolvedValue(refusal({ outcome: "RETRYING", state: answered }));
        const view = renderIntake(makeKeetaOrderFeed({ newOrders: [waiting()] }));
        await tap(accept());

        view.rerenderWith(makeKeetaOrderFeed({ newOrders: [answered] }));

        expect(isDisabled(accept())).toBe(true);
        expect(within(screen.getByTestId(`keeta-intake-card-${FIRST_VIEW_ID}`)).getAllByTestId("keeta-intake-line")).toHaveLength(2);
    });
});
