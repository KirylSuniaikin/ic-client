import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../../../../shared/i18n";

import { AggregatorsSection } from "./AggregatorsSection";
import { dryRunKeeta, fetchAggregators, fetchKeetaLiveMenu, pushKeeta } from "../../../../../shared/api/menuAdmin";
import type { KeetaLiveMenuTO } from "../../types";
import { makeAggregatorShop, makeAggregators, makeLiveMenu } from "../../menuEditorFixtures.testutil";
import { makeSyncReport } from "../../../keeta/keetaFixtures.testutil";

jest.mock("../../../../../shared/api/menuAdmin");

configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(20000);

const mockFetchAggregators = jest.mocked(fetchAggregators);
const mockDryRunKeeta = jest.mocked(dryRunKeeta);
const mockPushKeeta = jest.mocked(pushKeeta);
const mockFetchLive = jest.mocked(fetchKeetaLiveMenu);

const SHOP_101 = makeAggregatorShop();
const SHOP_202 = makeAggregatorShop({ shopId: 202, shopName: "IC Pizza Riffa", branchId: "branch-b", branchName: "Riffa", lastSync: null, upToDate: null });

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

function buttonOf(testId: string): HTMLButtonElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`${testId} is not a button`);
    return element;
}

async function renderLoaded(): Promise<void> {
    render(<AggregatorsSection />);
    await screen.findByTestId("menu-aggregators-shop-101");
}

beforeEach(() => {
    mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [SHOP_101, SHOP_202] }));
    mockDryRunKeeta.mockResolvedValue(makeSyncReport());
    mockPushKeeta.mockResolvedValue(makeSyncReport({ outcome: "SUBMITTED", taskId: 777, payload: null }));
    mockFetchLive.mockResolvedValue(makeLiveMenu());
});

describe("AggregatorsSection: Fetch Keeta menu", () => {
    it("fetches the live menu of the store and opens the sheet naming it", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-fetch-101"));

        expect(await screen.findByTestId("menu-live-counts")).toBeTruthy();
        expect(mockFetchLive).toHaveBeenCalledWith(101);
        expect(screen.getByText("Keeta's menu: IC Pizza Al Hidd")).toBeTruthy();
    });

    it("disables Fetch while one is out, and leaves Send alone", async () => {
        const held = deferred<KeetaLiveMenuTO>();
        mockFetchLive.mockReturnValueOnce(held.promise);
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-fetch-101"));

        await waitFor(() => expect(buttonOf("menu-aggregators-fetch-101").disabled).toBe(true));
        expect(buttonOf("menu-aggregators-fetch-202").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
        await act(async () => held.resolve(makeLiveMenu()));
        await waitFor(() => expect(buttonOf("menu-aggregators-fetch-202").disabled).toBe(false));
    });

    it("does not disable Fetch while a Send's check is out", async () => {
        const held = deferred<ReturnType<typeof makeSyncReport>>();
        mockDryRunKeeta.mockReturnValueOnce(held.promise);
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-send-101"));
        fireEvent.click(await screen.findByTestId("menu-aggregators-confirm-confirm"));

        await waitFor(() => expect(buttonOf("menu-aggregators-send-202").disabled).toBe(true));
        expect(buttonOf("menu-aggregators-fetch-101").disabled).toBe(false);
        await act(async () => held.resolve(makeSyncReport({ valid: false, outcome: "SHOP_NOT_MAPPED", counts: null })));
    });

    it("disables Fetch when Keeta is off", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ keetaEnabled: false, shops: [SHOP_101] }));
        await renderLoaded();

        expect(buttonOf("menu-aggregators-fetch-101").disabled).toBe(true);
        expect(mockFetchLive).not.toHaveBeenCalled();
    });

    it("shows the menu of the store fetched when there are two", async () => {
        mockFetchLive.mockResolvedValueOnce(makeLiveMenu({ shopId: 202 }));
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-fetch-202"));

        expect(await screen.findByText("Keeta's menu: IC Pizza Riffa")).toBeTruthy();
        expect(mockFetchLive).toHaveBeenCalledWith(202);
    });

    it("shows a thrown fetch in the sheet with Retry that fetches again", async () => {
        mockFetchLive.mockRejectedValueOnce(new Error("Network down"));
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-fetch-101"));
        expect(await screen.findByTestId("menu-live-error")).toBeTruthy();
        fireEvent.click(screen.getByTestId("menu-live-retry"));

        expect(await screen.findByTestId("menu-live-counts")).toBeTruthy();
        expect(mockFetchLive).toHaveBeenCalledTimes(2);
    });
});
