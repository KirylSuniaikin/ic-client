import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import i18n from "../../../../shared/i18n";
import LtrBoundary from "../../../../shared/components/LtrBoundary";

import { KeetaAggregatorTab } from "./KeetaAggregatorTab";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import { fetchKeetaStatus, fetchKeetaSyncs } from "../../../../shared/api/keeta";
import { dryRunKeeta, fetchAggregators } from "../../../../shared/api/menuAdmin";
import { makeAggregators } from "../../menu-editor/menuEditorFixtures.testutil";
import { KeetaApiError } from "../types";
import { BRANCHES, makeStatus, makeSyncReport } from "../keetaFixtures.testutil";

jest.mock("../../../../shared/api/keeta");
jest.mock("../../../../shared/api/menuAdmin");

const mockStatus = jest.mocked(fetchKeetaStatus);
const mockHistory = jest.mocked(fetchKeetaSyncs);
const mockAggregators = jest.mocked(fetchAggregators);
const mockDryRun = jest.mocked(dryRunKeeta);

function renderScreen(): void {
    render(
        <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
            <KeetaAggregatorTab />
        </ManagementBranchScopeProvider>
    );
}

beforeEach(() => {
    mockStatus.mockReset();
    mockHistory.mockReset();
    mockStatus.mockResolvedValue(makeStatus());
    mockHistory.mockResolvedValue([]);
    mockAggregators.mockResolvedValue(makeAggregators());
    mockDryRun.mockResolvedValue(makeSyncReport());
});

describe("KeetaAggregatorTab", () => {
    it("shows three sub-tabs with Status selected, the status cards and no sync history", async () => {
        renderScreen();

        expect(await screen.findByTestId("keeta-status-tab")).toBeTruthy();
        expect(screen.getByTestId("keeta-tab-status").textContent).toBe("Status");
        expect(screen.getByTestId("keeta-tab-menu").textContent).toBe("Menu");
        expect(screen.getByTestId("keeta-tab-history").textContent).toBe("Sync history");
        expect(screen.getByTestId("keeta-tab-status").getAttribute("aria-pressed")).toBe("true");
        expect(screen.queryByTestId("keeta-sync-history")).toBeNull();
        expect(mockHistory).not.toHaveBeenCalled();
        expect(mockAggregators).not.toHaveBeenCalled();
    });

    it("shows the menu check and send on the Menu tab, reading its stores once", async () => {
        renderScreen();
        await screen.findByTestId("keeta-status-tab");

        fireEvent.click(screen.getByTestId("keeta-tab-menu"));

        expect(await screen.findByTestId("menu-aggregators")).toBeTruthy();
        expect(mockAggregators).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("keeta-panel-status").hidden).toBe(true);
    });

    it("works on the Menu tab when the status read failed", async () => {
        mockStatus.mockReset();
        mockStatus.mockRejectedValue(new KeetaApiError("Access Denied", 403));
        renderScreen();
        await screen.findByTestId("keeta-status-error");

        fireEvent.click(screen.getByTestId("keeta-tab-menu"));

        expect(await screen.findByTestId("menu-aggregators-shop-101")).toBeTruthy();
    });

    it("shows the sync history on its tab and reads the newest 20 once", async () => {
        renderScreen();
        await screen.findByTestId("keeta-status-tab");

        fireEvent.click(screen.getByTestId("keeta-tab-history"));

        expect(await screen.findByTestId("keeta-sync-history")).toBeTruthy();
        await waitFor(() => expect(mockHistory).toHaveBeenCalledWith(undefined, 20));
        expect(mockHistory).toHaveBeenCalledTimes(1);
    });

    it("shows the status error with Retry on Sync history too", async () => {
        mockStatus.mockReset();
        mockStatus.mockRejectedValue(new KeetaApiError("Access Denied", 403));
        renderScreen();
        await screen.findByTestId("keeta-status-error");

        fireEvent.click(screen.getByTestId("keeta-tab-history"));

        expect(within(screen.getByTestId("keeta-panel-history")).getByTestId("keeta-status-error")).toBeTruthy();
        expect(screen.queryByTestId("keeta-sync-history")).toBeNull();
    });

    it("reads nothing again when switching back and forth, and keeps a store's check answer", async () => {
        renderScreen();
        await screen.findByTestId("keeta-status-tab");
        fireEvent.click(screen.getByTestId("keeta-tab-menu"));
        fireEvent.click(await screen.findByTestId("menu-aggregators-check-101"));
        await waitFor(() => expect(mockDryRun).toHaveBeenCalledTimes(1));
        fireEvent.click(await screen.findByTestId("menu-aggregators-review-close"));

        fireEvent.click(screen.getByTestId("keeta-tab-history"));
        await screen.findByTestId("keeta-sync-history");
        fireEvent.click(screen.getByTestId("keeta-tab-status"));
        fireEvent.click(screen.getByTestId("keeta-tab-menu"));
        fireEvent.click(screen.getByTestId("keeta-tab-history"));

        expect(mockStatus).toHaveBeenCalledTimes(1);
        expect(mockAggregators).toHaveBeenCalledTimes(1);
        expect(mockHistory).toHaveBeenCalledTimes(1);
        expect(mockDryRun).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("menu-aggregators-shop-101")).toBeTruthy();
    });

    it("shows the disabled banner above every sub-tab", async () => {
        mockStatus.mockResolvedValue(makeStatus({ enabled: false }));
        renderScreen();
        await screen.findByTestId("keeta-disabled-banner");

        for (const tab of ["menu", "history", "status"]) {
            fireEvent.click(screen.getByTestId(`keeta-tab-${tab}`));
            expect(screen.getByTestId("keeta-disabled-banner")).toBeTruthy();
        }
    });

    it("reads the status once", async () => {
        renderScreen();
        await screen.findByTestId("keeta-status-tab");

        expect(mockStatus).toHaveBeenCalledTimes(1);
    });

    it("warns that nothing is sent when the integration is disabled, and still shows the status tab", async () => {
        mockStatus.mockResolvedValue(makeStatus({ enabled: false }));
        renderScreen();

        expect((await screen.findByTestId("keeta-disabled-banner")).textContent)
            .toBe("Integration disabled — nothing is sent to Keeta");
        expect(await screen.findByTestId("keeta-integration-card")).toBeTruthy();
    });

    it("shows no banner while the integration is enabled", async () => {
        renderScreen();
        await screen.findByTestId("keeta-status-tab");

        expect(screen.queryByTestId("keeta-disabled-banner")).toBeNull();
    });

    it("shows a failed status load with Retry, and recovers on retry", async () => {
        mockStatus
            .mockRejectedValueOnce(new KeetaApiError("Access Denied", 403))
            .mockResolvedValueOnce(makeStatus());
        renderScreen();

        const error = await screen.findByTestId("keeta-status-error");
        expect(error.textContent).toContain("Access Denied");
        expect(screen.queryByTestId("keeta-status-tab")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Retry" }));

        expect(await screen.findByTestId("keeta-status-tab")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("keeta-status-error")).toBeNull());
        expect(mockStatus).toHaveBeenCalledTimes(2);
    });

    it("shows a loading indicator, and no status, until the status has been read", async () => {
        let finish: (value: ReturnType<typeof makeStatus>) => void = () => undefined;
        mockStatus.mockReset();
        mockStatus.mockReturnValue(new Promise(resolve => { finish = resolve; }));
        renderScreen();

        expect(screen.getByTestId("loading-indicator")).toBeTruthy();
        expect(screen.queryByTestId("keeta-status-tab")).toBeNull();
        expect(screen.queryByTestId("keeta-status-error")).toBeNull();
        finish(makeStatus());
        expect(await screen.findByTestId("keeta-status-tab")).toBeTruthy();
        expect(screen.queryByTestId("loading-indicator")).toBeNull();
    });

    // The admin is English-only by design (spec 3.2 #4): a customer's stored Arabic preference must not
    // reach it, because LtrBoundary hands the screen an English-pinned i18n instance.
    describe("inside the English-pinned admin while the app language is Arabic", () => {
        afterEach(async () => {
            await i18n.changeLanguage("en");
        });

        it("renders English, not the Arabic bundle", async () => {
            await i18n.changeLanguage("ar");
            render(
                <LtrBoundary>
                    <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
                        <KeetaAggregatorTab />
                    </ManagementBranchScopeProvider>
                </LtrBoundary>
            );

            expect(await screen.findByTestId("keeta-status-tab")).toBeTruthy();
            expect(screen.getByTestId("keeta-tab-history").textContent).toBe("Sync history");
            expect(screen.queryByText("كيتا")).toBeNull();
        });
    });
});

