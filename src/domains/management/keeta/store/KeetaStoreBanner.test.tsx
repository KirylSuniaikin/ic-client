import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
// KeetaConfirmSheet words its Cancel button from the keetaAdmin namespace.
import "../../../../shared/i18n";

jest.mock("./useKeetaStoreState");
jest.mock("../../../../shared/api/keetaStore");

import { resumeKeetaShop } from "../../../../shared/api/keetaStore";
import { makeStore } from "../keetaFixtures.testutil";
import type { KeetaStoreStateTO } from "../types";
import { KeetaStoreBanner } from "./KeetaStoreBanner";
import { useKeetaStoreState } from "./useKeetaStoreState";

const mockUseStoreState = jest.mocked(useKeetaStoreState);
const mockResume = jest.mocked(resumeKeetaShop);
const replaceShop = jest.fn<void, [KeetaStoreStateTO]>();

const OPEN = makeStore().state;
const BLOCKED = makeStore({ keetaOpen: false, platformOverride: true, keetaStatus: 4, deliveryRestStatus: 2 }).state;

function shopsAre(shops: KeetaStoreStateTO[]): void {
    mockUseStoreState.mockReturnValue({ shops, replaceShop });
}

beforeEach(() => {
    replaceShop.mockReset();
    mockResume.mockReset();
});

describe("KeetaStoreBanner", () => {
    it("follows the branch it is given", () => {
        shopsAre([OPEN]);
        render(<KeetaStoreBanner branchId="branch-1" />);

        expect(mockUseStoreState).toHaveBeenCalledWith("branch-1");
    });

    it("shows nothing while the branch has no Keeta shop or the integration is off", () => {
        shopsAre([]);
        render(<KeetaStoreBanner branchId="branch-1" />);

        expect(screen.queryByTestId("keeta-store-banner")).toBeNull();
    });

    it("spans every column of the orders grid", () => {
        shopsAre([OPEN]);
        render(<KeetaStoreBanner branchId="branch-1" />);

        expect(window.getComputedStyle(screen.getByTestId("keeta-store-banner")).gridColumn.replace(/\s/g, "")).toBe("1/-1");
    });

    it("shows the store's status even while Keeta is open", () => {
        shopsAre([OPEN]);
        render(<KeetaStoreBanner branchId="branch-1" />);

        expect(screen.getByTestId("keeta-store-status-101").textContent).toBe("Keeta open");
    });

    it("names each shop when the branch has more than one", () => {
        shopsAre([OPEN, { ...BLOCKED, shopId: 102, shopName: "IC Pizza Hidd" }]);
        render(<KeetaStoreBanner branchId="branch-1" />);

        expect(screen.getByTestId("keeta-store-status-101").textContent).toBe("IC Pizza Seef: Keeta open");
        expect(screen.getByTestId("keeta-store-status-102").textContent).toBe(
            "IC Pizza Hidd: Keeta paused by Keeta (delivery blocked)"
        );
    });

    it("shows the state Keeta's answer to a resume carried at once", async () => {
        shopsAre([BLOCKED]);
        mockResume.mockResolvedValue({ outcome: "RESUMED", shopId: 101, state: OPEN });
        render(<KeetaStoreBanner branchId="branch-1" />);

        fireEvent.click(screen.getByTestId("keeta-store-action-101"));
        await screen.findByTestId("keeta-store-sheet-101", {}, { timeout: 3000 });
        await act(async () => {
            fireEvent.click(screen.getByTestId("keeta-store-sheet-101-confirm"));
        });

        await waitFor(() => expect(replaceShop).toHaveBeenCalledWith(OPEN));
    });
});
