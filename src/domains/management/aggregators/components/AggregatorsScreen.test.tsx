import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import i18n from "../../../../shared/i18n";
import LtrBoundary from "../../../../shared/components/LtrBoundary";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import { fetchKeetaStatus, fetchKeetaSyncs } from "../../../../shared/api/keeta";
import { fetchAggregators } from "../../../../shared/api/menuAdmin";
import { BRANCHES, makeStatus } from "../../keeta/keetaFixtures.testutil";
import { makeAggregators } from "../../menu-editor/menuEditorFixtures.testutil";
import { AggregatorsScreen } from "./AggregatorsScreen";

jest.mock("../../../../shared/api/keeta");
jest.mock("../../../../shared/api/menuAdmin");

const mockStatus = jest.mocked(fetchKeetaStatus);
const mockHistory = jest.mocked(fetchKeetaSyncs);
const mockAggregators = jest.mocked(fetchAggregators);

function renderScreen(open: boolean = true, onClose: () => void = () => undefined): void {
    render(
        <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
            <AggregatorsScreen open={open} onClose={onClose} />
        </ManagementBranchScopeProvider>
    );
}

beforeEach(() => {
    mockStatus.mockResolvedValue(makeStatus());
    mockHistory.mockResolvedValue([]);
    mockAggregators.mockResolvedValue(makeAggregators());
});

describe("AggregatorsScreen", () => {
    it("is titled Aggregators and has one aggregator tab, Keeta, selected", async () => {
        renderScreen();

        expect(await screen.findByTestId("keeta-status-tab")).toBeTruthy();
        expect(screen.getByText("Aggregators")).toBeTruthy();
        const tab = screen.getByTestId("aggregators-tab-keeta");
        expect(tab.textContent).toBe("Keeta");
        expect(tab.getAttribute("aria-pressed")).toBe("true");
        expect(screen.getAllByTestId(/^aggregators-tab-/)).toHaveLength(1);
        expect(screen.getByTestId("keeta-aggregator-tab")).toBeTruthy();
    });

    it("keeps Keeta selected when its own tab is clicked again", async () => {
        renderScreen();
        await screen.findByTestId("keeta-status-tab");

        fireEvent.click(screen.getByTestId("aggregators-tab-keeta"));

        expect(screen.getByTestId("aggregators-tab-keeta").getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByTestId("keeta-aggregator-tab")).toBeTruthy();
    });

    it("closes from the back button", async () => {
        const onClose = jest.fn();
        renderScreen(true, onClose);
        await screen.findByTestId("keeta-status-tab");

        fireEvent.click(screen.getByRole("button", { name: "back" }));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("renders nothing while it is closed", async () => {
        // async act: the status read the Keeta tab would start settles inside it, not after the test.
        await act(async () => {
            renderScreen(false);
        });

        expect(screen.queryByTestId("aggregators-screen")).toBeNull();
        expect(mockStatus).not.toHaveBeenCalled();
    });

    describe("inside the English-pinned admin while the app language is Arabic", () => {
        afterEach(async () => {
            await i18n.changeLanguage("en");
        });

        it("renders English, not the Arabic bundle", async () => {
            await i18n.changeLanguage("ar");
            render(
                <LtrBoundary>
                    <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
                        <AggregatorsScreen open onClose={() => undefined} />
                    </ManagementBranchScopeProvider>
                </LtrBoundary>
            );

            expect(await screen.findByTestId("keeta-status-tab")).toBeTruthy();
            expect(screen.getByText("Aggregators")).toBeTruthy();
            expect(screen.getByText("Sync history")).toBeTruthy();
            expect(screen.queryByText("المنصّات")).toBeNull();
        });
    });
});
