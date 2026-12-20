import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { act, screen } from "@testing-library/react";

// Reaches OrderCard, whose order-edit popup imports PizzaLoader; lottie-web obtains a real 2D canvas
// context at import time, which jsdom does not provide.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));

// Factoryless jest.mock(): an automock of the API module. useAlertAudio is NOT mocked here: these tests check what
// the panel makes the speaker do, so the real hook runs against a stubbed HTMLMediaElement.
jest.mock("../../../../../shared/api/keetaOrders");

import { logger } from "../../../../../shared/utils/logger";
import { makeKeetaOrderFeed, makeKeetaOrderState } from "../keetaOrderFixtures.testutil";
import type { KeetaOrderFeed } from "../types";
import { renderIntake } from "./keetaIntake.testutil";

const FIRST_VIEW_ID = "756823555550101";
const SECOND_VIEW_ID = "756823555550102";

// 12:00:10 in Bahrain, a few seconds after the first order below was received.
const NOW = new Date("2026-10-23T09:00:10Z");

const first = makeKeetaOrderState({ orderViewId: FIRST_VIEW_ID, orderId: 41, receivedAt: "2026-10-23T12:00:06" });
const second = makeKeetaOrderState({ orderViewId: SECOND_VIEW_ID, orderId: 42, receivedAt: "2026-10-23T12:01:30" });

let playedOn: HTMLMediaElement[];
let positionAtPlay: number[];
let pausedOn: HTMLMediaElement[];
let playResult: () => Promise<void>;

function feedOf(newOrders: KeetaOrderFeed["newOrders"], overrides: Partial<KeetaOrderFeed> = {}): KeetaOrderFeed {
    return makeKeetaOrderFeed({ newOrders, ...overrides });
}

beforeEach(() => {
    playedOn = [];
    positionAtPlay = [];
    pausedOn = [];
    playResult = () => Promise.resolve();
    // jsdom has no media pipeline. The stubs note which element they were called on, and where its playhead was.
    jest.spyOn(window.HTMLMediaElement.prototype, "play").mockImplementation(function (this: HTMLMediaElement): Promise<void> {
        playedOn.push(this);
        positionAtPlay.push(this.currentTime);
        return playResult();
    });
    jest.spyOn(window.HTMLMediaElement.prototype, "pause").mockImplementation(function (this: HTMLMediaElement): void {
        pausedOn.push(this);
    });
    jest.spyOn(logger, "debug").mockImplementation(() => undefined);
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
});

afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
});

describe("KeetaOrderIntake: the sound it makes", () => {
    it("starts the alert sound, looping, for the New order that is there when the page loads", () => {
        renderIntake(feedOf([first]));

        expect(playedOn).toHaveLength(1);
        expect(playedOn[0].loop).toBe(true);
    });

    it("starts it again, from the beginning, on the same speaker, when a newer order arrives", () => {
        const view = renderIntake(feedOf([first]));
        playedOn[0].currentTime = 42;
        // The loop is part-way through; were the playhead not held, "from the beginning" below would prove nothing.
        expect(playedOn[0].currentTime).toBe(42);

        view.rerenderWith(feedOf([first, second]));

        expect(playedOn).toHaveLength(2);
        expect(playedOn[1]).toBe(playedOn[0]);
        expect(positionAtPlay[1]).toBe(0);
    });

    it("lets it go on, without restarting it, while the newest order still waits", () => {
        const view = renderIntake(feedOf([first, second]));

        view.rerenderWith(feedOf([second]));

        expect(playedOn).toHaveLength(1);
        expect(pausedOn).toHaveLength(0);
    });

    it("stops it and rewinds it as soon as nothing waits", () => {
        const view = renderIntake(feedOf([first]));
        playedOn[0].currentTime = 42;
        expect(playedOn[0].currentTime).toBe(42);

        view.rerenderWith(feedOf([]));

        expect(pausedOn).toHaveLength(1);
        expect(pausedOn[0]).toBe(playedOn[0]);
        expect(playedOn[0].currentTime).toBe(0);
    });

    it("stops it when the integration is switched off while orders wait", () => {
        const view = renderIntake(feedOf([first]));

        view.rerenderWith(feedOf([first], { enabled: false }));

        expect(pausedOn).toHaveLength(1);
        expect(pausedOn[0]).toBe(playedOn[0]);
    });

    it("stops it when the panel goes away while orders wait, so that no loop outlives the page", () => {
        const view = renderIntake(feedOf([first]));

        view.unmount();

        expect(pausedOn).toHaveLength(1);
    });

    it.each([
        ["the integration is off", { enabled: false, newOrders: [first] }],
        ["the first list has not answered", { enabled: null, newOrders: [first] }],
        ["nothing is New", { enabled: true, newOrders: [] }],
    ])("makes no sound and stops nothing while %s", (_description, overrides) => {
        renderIntake(feedOf(overrides.newOrders, { enabled: overrides.enabled }));

        expect(playedOn).toHaveLength(0);
        expect(pausedOn).toHaveLength(0);
    });

    it("logs a play the browser blocks and goes on working: the panel stays and the next order tries again", async () => {
        const blocked = new DOMException("play() failed because the user didn't interact with the document first.", "NotAllowedError");
        playResult = () => Promise.reject(blocked);

        const view = renderIntake(feedOf([first]));
        await act(async () => undefined);

        expect(logger.debug).toHaveBeenCalledWith(expect.stringContaining("Alert sound blocked"), blocked);
        expect(screen.getByTestId(`keeta-intake-card-${FIRST_VIEW_ID}`)).toBeTruthy();

        view.rerenderWith(feedOf([first, second]));
        await act(async () => undefined);

        expect(playedOn).toHaveLength(2);
        expect(screen.getByTestId(`keeta-intake-card-${SECOND_VIEW_ID}`)).toBeTruthy();
    });
});
