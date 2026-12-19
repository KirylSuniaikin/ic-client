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
    window.localStorage.clear();
    mockStatus.mockReset();
    mockHistory.mockReset();
    mockStatus.mockResolvedValue(makeStatus());
    mockHistory.mockResolvedValue([]);
    mockAggregators.mockResolvedValue(makeAggregators());
    mockDryRun.mockResolvedValue(makeSyncReport());
});

describe("KeetaAggregatorTab", () => {
    it("shows one page, no sub-tabs: open/pause, the menu sync, shops, hours, history and the folded technical card, in that order", async () => {
        renderScreen();

        const page = await screen.findByTestId("keeta-status-tab");
        expect(screen.queryAllByTestId(/^keeta-tab-/)).toEqual([]);
        const order = ["keeta-channel-menu", "keeta-shops-card", "keeta-sync-history", "keeta-technical"].map(id => within(page).getByTestId(id));
        for (let index = 1; index < order.length; index += 1) {
            expect(order[index - 1].compareDocumentPosition(order[index]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        }
        expect(screen.getByTestId("keeta-technical-toggle").getAttribute("aria-expanded")).toBe("false");
        expect(screen.queryByTestId("keeta-integration-card")).toBeNull();
    });

    it("titles the menu sync card and reads its stores once", async () => {
        renderScreen();

        const card = await screen.findByTestId("keeta-channel-menu");
        expect(within(card).getByRole("heading", { level: 2 }).textContent).toBe("Menu on Keeta");
        expect(await within(card).findByTestId("menu-aggregators-shop-101")).toBeTruthy();
        expect(mockAggregators).toHaveBeenCalledTimes(1);
    });

    it("puts the menu card's explanation, with where Keeta's answer appears, behind the ⓘ beside its title", async () => {
        renderScreen();

        const card = await screen.findByTestId("keeta-channel-menu");
        const hint =
            "When each store was last synced and what is live on Keeta. Sync to channels on the Menu screen sends to every store at once. Keeta's answer appears under Sync history.";
        expect(screen.queryByText(hint)).toBeNull();
        expect(within(card).queryByTestId("menu-aggregators-caption")).toBeNull();
        fireEvent.mouseOver(within(card).getByRole("img", { name: "About Menu on Keeta" }));
        expect(await screen.findByText(hint)).toBeTruthy();
    });

    it("puts the technical card's explanation behind the ⓘ beside its title, and the ⓘ does not open it", async () => {
        renderScreen();

        const card = await screen.findByTestId("keeta-technical");
        const hint = "Authorization, connection test and webhooks. Rarely needed.";
        expect(screen.queryByText(hint)).toBeNull();
        const icon = within(card).getByRole("img", { name: "About Technical" });
        fireEvent.click(icon);
        expect(screen.getByTestId("keeta-technical-toggle").getAttribute("aria-expanded")).toBe("false");
        fireEvent.mouseOver(icon);
        expect(await screen.findByText(hint)).toBeTruthy();
    });

    it("no longer holds the modifiers: they moved to Menu → Modifiers", async () => {
        renderScreen();
        await screen.findByTestId("keeta-status-tab");

        expect(screen.queryByTestId("keeta-modifiers")).toBeNull();
        for (const read of [fetchKeetaGroups, fetchKeetaGroup, fetchKeetaProducts, fetchKeetaProduct, fetchKeetaCategories, fetchKeetaGroupUsage]) {
            expect(jest.mocked(read)).not.toHaveBeenCalled();
        }
    });

    it("still shows the menu sync when the status read failed", async () => {
        mockStatus.mockReset();
        mockStatus.mockRejectedValue(new KeetaApiError("Access Denied", 403));
        renderScreen();
        await screen.findByTestId("keeta-status-error");

        expect(await screen.findByTestId("menu-aggregators-shop-101")).toBeTruthy();
        expect(screen.queryByTestId("keeta-sync-history")).toBeNull();
    });

    it("shows the sync history and reads the newest 20 once", async () => {
        renderScreen();

        expect(await screen.findByTestId("keeta-sync-history")).toBeTruthy();
        await waitFor(() => expect(mockHistory).toHaveBeenCalledWith(undefined, 20));
        expect(mockHistory).toHaveBeenCalledTimes(1);
    });

    it("keeps a store's Send answer on the page", async () => {
        // Not clean, so the Send stops at the check and the row keeps the problems it found.
        mockDryRun.mockResolvedValue(makeSyncReport({ valid: false, errors: [makeIssue()] }));
        renderScreen();
        fireEvent.click(await screen.findByTestId("menu-aggregators-send-101"));
        const confirm = await screen.findByTestId("menu-aggregators-confirm-confirm");
        await act(async () => {
            fireEvent.click(confirm);
        });

        expect(await screen.findByTestId("menu-aggregators-problems-101")).toBeTruthy();
        expect(mockDryRun).toHaveBeenCalledTimes(1);
        expect(mockStatus).toHaveBeenCalledTimes(1);
        expect(mockAggregators).toHaveBeenCalledTimes(1);
    });

    it("shows the disabled banner above the page", async () => {
        mockStatus.mockResolvedValue(makeStatus({ enabled: false }));
        renderScreen();

        const banner = await screen.findByTestId("keeta-disabled-banner");
        expect(banner.compareDocumentPosition(await screen.findByTestId("keeta-status-tab")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("reads the status once", async () => {
        renderScreen();
        await screen.findByTestId("keeta-status-tab");

        expect(mockStatus).toHaveBeenCalledTimes(1);
    });

    it("warns that nothing is sent when the integration is disabled, and still shows the page", async () => {
        mockStatus.mockResolvedValue(makeStatus({ enabled: false }));
        window.localStorage.setItem("keetaAdmin.section.technical", "expanded");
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
            expect(screen.getByTestId("keeta-technical-toggle").textContent).toContain("Technical");
            expect(screen.getByText("Menu on Keeta")).toBeTruthy();
            expect(screen.queryByText("كيتا")).toBeNull();
        });
    });
});

