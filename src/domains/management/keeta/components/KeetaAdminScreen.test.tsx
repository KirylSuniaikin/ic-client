import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "../../../../shared/i18n";
import LtrBoundary from "../../../../shared/components/LtrBoundary";

import { KeetaAdminScreen } from "./KeetaAdminScreen";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import { fetchKeetaCategories, fetchKeetaGroups, fetchKeetaProducts, fetchKeetaStatus, fetchKeetaSyncs } from "../../../../shared/api/keeta";
import { KeetaApiError } from "../types";
import { BRANCHES, makeShop, makeStatus } from "../keetaFixtures.testutil";

jest.mock("../../../../shared/api/keeta");

const mockStatus = jest.mocked(fetchKeetaStatus);
const mockHistory = jest.mocked(fetchKeetaSyncs);
const mockCategories = jest.mocked(fetchKeetaCategories);
const mockProducts = jest.mocked(fetchKeetaProducts);
const mockGroups = jest.mocked(fetchKeetaGroups);

function renderScreen(onClose: () => void = () => undefined): void {
    render(
        <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
            <KeetaAdminScreen open onClose={onClose} />
        </ManagementBranchScopeProvider>
    );
}

beforeEach(() => {
    mockStatus.mockReset();
    mockHistory.mockReset();
    mockStatus.mockResolvedValue(makeStatus());
    mockHistory.mockResolvedValue([]);
    mockCategories.mockResolvedValue([]);
    mockProducts.mockResolvedValue([]);
    mockGroups.mockResolvedValue([]);
});

describe("KeetaAdminScreen", () => {
    it("is titled Keeta and opens on the Menu tab", async () => {
        renderScreen();

        expect(await screen.findByTestId("keeta-menu-tab")).toBeTruthy();
        expect(screen.getByText("Keeta")).toBeTruthy();
        expect(screen.queryByTestId("keeta-status-tab")).toBeNull();
    });

    it("switches to the Status tab and back", async () => {
        renderScreen();
        await screen.findByTestId("keeta-menu-tab");

        fireEvent.click(screen.getByTestId("keeta-tab-status"));

        expect(await screen.findByTestId("keeta-status-tab")).toBeTruthy();
        expect(screen.queryByTestId("keeta-menu-tab")).toBeNull();

        fireEvent.click(screen.getByTestId("keeta-tab-menu"));

        expect(await screen.findByTestId("keeta-menu-tab")).toBeTruthy();
    });

    it("reads the status once for both tabs", async () => {
        renderScreen();
        await screen.findByTestId("keeta-menu-tab");

        fireEvent.click(screen.getByTestId("keeta-tab-status"));
        await screen.findByTestId("keeta-status-tab");
        fireEvent.click(screen.getByTestId("keeta-tab-menu"));
        await screen.findByTestId("keeta-menu-tab");

        expect(mockStatus).toHaveBeenCalledTimes(1);
    });

    it("warns that nothing is sent when the integration is disabled, and still loads both tabs", async () => {
        mockStatus.mockResolvedValue(makeStatus({ enabled: false }));
        renderScreen();

        expect((await screen.findByTestId("keeta-disabled-banner")).textContent)
            .toBe("Integration disabled — nothing is sent to Keeta");
        expect(screen.getByTestId("keeta-sync-panel")).toBeTruthy();

        fireEvent.click(screen.getByTestId("keeta-tab-status"));

        expect(await screen.findByTestId("keeta-integration-card")).toBeTruthy();
        expect(screen.getByTestId("keeta-disabled-banner")).toBeTruthy();
    });

    it("shows no banner while the integration is enabled", async () => {
        renderScreen();
        await screen.findByTestId("keeta-menu-tab");

        expect(screen.queryByTestId("keeta-disabled-banner")).toBeNull();
    });

    it("shows a failed status load with Retry, and recovers on retry", async () => {
        mockStatus
            .mockRejectedValueOnce(new KeetaApiError("Access Denied", 403))
            .mockResolvedValueOnce(makeStatus());
        renderScreen();

        const error = await screen.findByTestId("keeta-status-error");
        expect(error.textContent).toContain("Access Denied");
        expect(screen.queryByTestId("keeta-menu-tab")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Retry" }));

        expect(await screen.findByTestId("keeta-menu-tab")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("keeta-status-error")).toBeNull());
        expect(mockStatus).toHaveBeenCalledTimes(2);
    });

    it("closes from the back button", async () => {
        const onClose = jest.fn();
        renderScreen(onClose);
        await screen.findByTestId("keeta-menu-tab");

        fireEvent.click(screen.getByRole("button", { name: "back" }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("shows a loading indicator, and neither tab, until the status has been read", async () => {
        let finish: (value: ReturnType<typeof makeStatus>) => void = () => undefined;
        mockStatus.mockReset();
        mockStatus.mockReturnValue(new Promise(resolve => { finish = resolve; }));
        renderScreen();

        expect(screen.getByTestId("loading-indicator")).toBeTruthy();
        expect(screen.queryByTestId("keeta-menu-tab")).toBeNull();
        expect(screen.queryByTestId("keeta-status-tab")).toBeNull();
        expect(screen.queryByTestId("keeta-status-error")).toBeNull();
        finish(makeStatus());
        expect(await screen.findByTestId("keeta-menu-tab")).toBeTruthy();
        expect(screen.queryByTestId("loading-indicator")).toBeNull();
    });

    it("still offers both tabs while the status failed to load", async () => {
        mockStatus.mockReset();
        mockStatus.mockRejectedValue(new KeetaApiError("Access Denied", 403));
        renderScreen();

        await screen.findByTestId("keeta-status-error");

        expect(screen.getByTestId("keeta-tab-menu")).toBeTruthy();
        expect(screen.getByTestId("keeta-tab-status")).toBeTruthy();
    });

    it("keeps a tab selected when its button is clicked again", async () => {
        renderScreen();
        await screen.findByTestId("keeta-menu-tab");

        fireEvent.click(screen.getByTestId("keeta-tab-menu"));

        expect(screen.getByTestId("keeta-menu-tab")).toBeTruthy();
    });

    it("hands the Sync panel the shops from the shared status", async () => {
        mockStatus.mockResolvedValue(makeStatus({ shops: [makeShop({ shopId: 303, name: "IC Pizza Juffair", branchId: BRANCHES[1].id })] }));
        renderScreen();

        expect((await screen.findByTestId("keeta-sync-target")).textContent).toContain("IC Pizza Juffair (303)");
    });

    it("renders nothing of the screen while it is closed", async () => {
        // async act: the status read the hook starts on mount settles inside it, not after the test.
        await act(async () => {
            render(
                <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
                    <KeetaAdminScreen open={false} onClose={() => undefined} />
                </ManagementBranchScopeProvider>
            );
        });

        expect(screen.queryByTestId("keeta-admin-screen")).toBeNull();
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
                        <KeetaAdminScreen open onClose={() => undefined} />
                    </ManagementBranchScopeProvider>
                </LtrBoundary>
            );

            expect(await screen.findByTestId("keeta-menu-tab")).toBeTruthy();
            expect(screen.getByText("Keeta")).toBeTruthy();
            expect(screen.getByTestId("keeta-tab-menu").textContent).toBe("Menu");
            expect(screen.getByTestId("keeta-tab-status").textContent).toBe("Status");
            expect(screen.queryByText("كيتا")).toBeNull();
        });
    });
});

