import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import i18n from "../../../../shared/i18n";
import LtrBoundary from "../../../../shared/components/LtrBoundary";

import { KeetaAggregatorTab } from "./KeetaAggregatorTab";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import {
    fetchKeetaCategories,
    fetchKeetaGroup,
    fetchKeetaGroups,
    fetchKeetaGroupUsage,
    fetchKeetaProduct,
    fetchKeetaProducts,
    fetchKeetaStatus,
    fetchKeetaSyncs,
} from "../../../../shared/api/keeta";
import { dryRunKeeta, fetchAggregators } from "../../../../shared/api/menuAdmin";
import { makeAggregators } from "../../menu-editor/menuEditorFixtures.testutil";
import { KeetaApiError } from "../types";
import { BRANCHES, makeIssue, makeStatus, makeSyncReport } from "../keetaFixtures.testutil";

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
    it("shows four sub-tabs with Status selected, the status cards and no sync history", async () => {
        renderScreen();

        expect(await screen.findByTestId("keeta-status-tab")).toBeTruthy();
        const tabs = screen.getAllByTestId(/^keeta-tab-/);
        expect(tabs.map(tab => tab.textContent)).toEqual(["Status", "Menu", "Modifiers", "Sync history"]);
        expect(tabs.map(tab => tab.getAttribute("data-testid"))).toEqual([
            "keeta-tab-status",
            "keeta-tab-menu",
            "keeta-tab-modifiers",
            "keeta-tab-history",
        ]);
        expect(screen.queryByTestId("keeta-panel-modifiers")).toBeNull();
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

    it("mounts Modifiers at its first visit, keeps it mounted while hidden, and reads only the choice groups, once", async () => {
        jest.mocked(fetchKeetaGroups).mockResolvedValue([]);
        renderScreen();
        await screen.findByTestId("keeta-status-tab");
        expect(screen.queryByTestId("keeta-panel-modifiers")).toBeNull();

        fireEvent.click(screen.getByTestId("keeta-tab-modifiers"));

        const panel = screen.getByTestId("keeta-panel-modifiers");
        expect(panel.hidden).toBe(false);
        expect(within(panel).getByTestId("keeta-modifiers")).toBeTruthy();
        expect(screen.getByTestId("keeta-tab-modifiers").getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByTestId("keeta-panel-status").hidden).toBe(true);

        fireEvent.click(screen.getByTestId("keeta-tab-status"));

        expect(screen.getByTestId("keeta-panel-modifiers").hidden).toBe(true);
        await waitFor(() => expect(jest.mocked(fetchKeetaGroups)).toHaveBeenCalledTimes(1));
        for (const read of [fetchKeetaGroup, fetchKeetaProducts, fetchKeetaProduct, fetchKeetaCategories, fetchKeetaGroupUsage]) {
            expect(jest.mocked(read)).not.toHaveBeenCalled();
        }
        expect(mockHistory).not.toHaveBeenCalled();
        expect(mockStatus).toHaveBeenCalledTimes(1);
        expect(mockAggregators).not.toHaveBeenCalled();
    });

    it("switches between Menu and Modifiers, keeping both mounted and showing only the selected one", async () => {
        jest.mocked(fetchKeetaGroups).mockResolvedValue([]);
        renderScreen();
        await screen.findByTestId("keeta-status-tab");

        fireEvent.click(screen.getByTestId("keeta-tab-menu"));
        await screen.findByTestId("menu-aggregators-shop-101");
        fireEvent.click(screen.getByTestId("keeta-tab-modifiers"));

        expect(screen.getByTestId("keeta-panel-modifiers").hidden).toBe(false);
        expect(screen.getByTestId("keeta-panel-menu").hidden).toBe(true);
        expect(screen.getByTestId("keeta-tab-modifiers").getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByTestId("keeta-tab-menu").getAttribute("aria-pressed")).toBe("false");

        fireEvent.click(screen.getByTestId("keeta-tab-menu"));

        expect(screen.getByTestId("keeta-panel-menu").hidden).toBe(false);
        expect(screen.getByTestId("keeta-panel-modifiers").hidden).toBe(true);
        expect(within(screen.getByTestId("keeta-panel-modifiers")).getByTestId("keeta-modifiers")).toBeTruthy();
        expect(screen.getByTestId("menu-aggregators-shop-101")).toBeTruthy();
        expect(mockAggregators).toHaveBeenCalledTimes(1);
        // Switching sub-tabs reads nothing again: the groups were read once, at the first visit.
        await waitFor(() => expect(jest.mocked(fetchKeetaGroups)).toHaveBeenCalledTimes(1));
        for (const read of [fetchKeetaGroup, fetchKeetaProducts, fetchKeetaProduct, fetchKeetaCategories, fetchKeetaGroupUsage]) {
            expect(jest.mocked(read)).not.toHaveBeenCalled();
        }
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

    it("reads nothing again when switching back and forth, and keeps a store's Send answer", async () => {
        // Not clean, so the Send stops at the check and the row keeps the problems it found.
        mockDryRun.mockResolvedValue(makeSyncReport({ valid: false, errors: [makeIssue()] }));
        renderScreen();
        await screen.findByTestId("keeta-status-tab");
        fireEvent.click(screen.getByTestId("keeta-tab-menu"));
        fireEvent.click(await screen.findByTestId("menu-aggregators-send-101"));
        const confirm = await screen.findByTestId("menu-aggregators-confirm-confirm");
        await act(async () => {
            fireEvent.click(confirm);
        });
        await screen.findByTestId("menu-aggregators-problems-101");
        expect(mockDryRun).toHaveBeenCalledTimes(1);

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
        expect(screen.getByTestId("menu-aggregators-problems-101")).toBeTruthy();
    });

    it("shows the disabled banner above every sub-tab", async () => {
        mockStatus.mockResolvedValue(makeStatus({ enabled: false }));
        renderScreen();
        await screen.findByTestId("keeta-disabled-banner");

        for (const tab of ["menu", "modifiers", "history", "status"]) {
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

