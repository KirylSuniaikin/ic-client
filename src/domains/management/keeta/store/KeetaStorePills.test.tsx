import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
// The pill and KeetaConfirmSheet word themselves from the keetaAdmin namespace.
import "../../../../shared/i18n";

jest.mock("./useKeetaStoreState");
jest.mock("../../../../shared/api/keetaStore");

import { pauseKeetaShop, resumeKeetaShop } from "../../../../shared/api/keetaStore";
import { StaffRoles } from "../../../auth/types";
import { makeStore } from "../keetaFixtures.testutil";
import type { KeetaStoreStateTO } from "../types";
import { KeetaStorePills, canSeeKeetaStorePill } from "./KeetaStorePills";
import { useKeetaStoreState } from "./useKeetaStoreState";

const mockUseStoreState = jest.mocked(useKeetaStoreState);
const mockPause = jest.mocked(pauseKeetaShop);
const mockResume = jest.mocked(resumeKeetaShop);
const replaceShop = jest.fn<void, [KeetaStoreStateTO]>();

const OPEN = makeStore().state;
const BLOCKED = makeStore({ keetaOpen: false, platformOverride: true, keetaStatus: 4, deliveryRestStatus: 2 }).state;

// The sheet's fade and the tooltip's enter delay; the ceiling leaves room for a busy machine.
const WAIT = { timeout: 3000 };

function shopsAre(shops: KeetaStoreStateTO[]): void {
    mockUseStoreState.mockReturnValue({ shops, replaceShop });
}

const pill = (shopId: number): HTMLElement => screen.getByTestId(`keeta-store-pill-${shopId}`);

async function tooltipOf(shopId: number): Promise<string | null> {
    fireEvent.mouseOver(pill(shopId));
    return (await screen.findByRole("tooltip", {}, WAIT)).textContent;
}

beforeEach(() => {
    mockUseStoreState.mockReset();
    replaceShop.mockReset();
    mockPause.mockReset();
    mockResume.mockReset();
});

describe("KeetaStorePills", () => {
    it("follows the branch it is given", () => {
        shopsAre([OPEN]);
        const { rerender } = render(<KeetaStorePills branchId="branch-1" />);
        expect(mockUseStoreState).toHaveBeenLastCalledWith("branch-1");

        rerender(<KeetaStorePills branchId="branch-2" />);

        expect(mockUseStoreState).toHaveBeenLastCalledWith("branch-2");
    });

    it("renders nothing while the branch has no Keeta shop", () => {
        shopsAre([]);
        render(<KeetaStorePills branchId="branch-1" />);

        expect(screen.queryByTestId("keeta-store-pills")).toBeNull();
    });

    it("renders nothing and reads nothing without a branch", () => {
        shopsAre([]);
        render(<KeetaStorePills branchId={null} />);

        expect(mockUseStoreState).toHaveBeenCalledWith(null);
        expect(mockUseStoreState).not.toHaveBeenCalledWith(expect.any(String));
        expect(screen.queryByTestId("keeta-store-pills")).toBeNull();
    });

    it("shows one pill per shop", () => {
        shopsAre([OPEN, { ...BLOCKED, shopId: 102, shopName: "IC Pizza Hidd" }]);
        render(<KeetaStorePills branchId="branch-1" />);

        const pills = screen.getByTestId("keeta-store-pills").querySelectorAll("[data-testid^='keeta-store-pill-']");
        expect(Array.from(pills).map(node => node.getAttribute("data-testid"))).toEqual([
            "keeta-store-pill-101",
            "keeta-store-pill-102",
        ]);
        expect(pill(101).textContent).toBe("Keeta");
        expect(pill(102).textContent).toBe("Keeta");
    });

    it("is green while Keeta takes orders and red while it is paused, blocked, closed or unknown", () => {
        shopsAre([
            OPEN,
            { ...OPEN, shopId: 102, pausedByUs: true, keetaOpen: false },
            { ...BLOCKED, shopId: 103 },
            { ...OPEN, shopId: 104, keetaOpen: false },
            { ...OPEN, shopId: 105, keetaOpen: null },
        ]);
        render(<KeetaStorePills branchId="branch-1" />);

        expect(pill(101).getAttribute("data-tone")).toBe("open");
        [102, 103, 104, 105].forEach(id => expect(pill(id).getAttribute("data-tone")).toBe("stopped"));
    });

    it("names the shop in the tooltip when there are several", async () => {
        shopsAre([OPEN, { ...OPEN, shopId: 102, shopName: "IC Pizza Hidd" }]);
        render(<KeetaStorePills branchId="branch-1" />);

        expect(await tooltipOf(102)).toBe("IC Pizza Hidd: Keeta open");
        expect(pill(101).getAttribute("aria-label")).toBe(
            "IC Pizza Seef: Keeta open. Tap to pause or resume Keeta orders."
        );
    });

    it("adds Keeta's own note to the tooltip when Keeta blocked delivery", async () => {
        shopsAre([BLOCKED]);
        render(<KeetaStorePills branchId="branch-1" />);

        expect(await tooltipOf(101)).toBe(
            "Keeta paused by Keeta (delivery blocked)" +
                "Keeta stopped delivery orders itself, for example after an order was not accepted in time. Tap to resume."
        );
    });

    it("opens the confirm sheet on tap and applies the state Keeta's answer carried", async () => {
        shopsAre([OPEN]);
        const paused = { ...OPEN, pausedByUs: true, keetaOpen: false };
        mockPause.mockResolvedValue({ outcome: "PAUSED", shopId: 101, state: paused });
        render(<KeetaStorePills branchId="branch-1" />);

        fireEvent.click(pill(101));
        const sheet = await screen.findByTestId("keeta-store-pill-sheet-101", {}, WAIT);
        expect(sheet.textContent).toContain("Pause Keeta orders?");
        await act(async () => {
            fireEvent.click(screen.getByTestId("keeta-store-pill-sheet-101-confirm"));
        });

        expect(mockPause).toHaveBeenCalledWith(101);
        await waitFor(() => expect(replaceShop).toHaveBeenCalledWith(paused));
    });

    it("keeps the sheet open with the error when Keeta refuses", async () => {
        shopsAre([BLOCKED]);
        mockResume.mockResolvedValue({ outcome: "KEETA_REJECTED", shopId: 101, keetaMessage: "Bad weather" });
        render(<KeetaStorePills branchId="branch-1" />);

        fireEvent.click(pill(101));
        await screen.findByTestId("keeta-store-pill-sheet-101", {}, WAIT);
        await act(async () => {
            fireEvent.click(screen.getByTestId("keeta-store-pill-sheet-101-confirm"));
        });

        expect(screen.getByTestId("keeta-store-pill-sheet-101").textContent).toContain("Keeta refused: Bad weather");
        expect(replaceShop).not.toHaveBeenCalled();
    });

    it("is red and offers Pause on tap while Keeta's status is unknown", async () => {
        shopsAre([{ ...OPEN, keetaOpen: null }]);
        render(<KeetaStorePills branchId="branch-1" />);

        expect(pill(101).getAttribute("data-tone")).toBe("stopped");
        expect(await tooltipOf(101)).toBe("Keeta status unknown");
        fireEvent.click(pill(101));

        const sheet = await screen.findByTestId("keeta-store-pill-sheet-101", {}, WAIT);
        expect(sheet.textContent).toContain("Pause Keeta orders?");
    });

    it("closes the sheet and sends nothing when the shop's pill goes away", async () => {
        shopsAre([OPEN]);
        const { rerender } = render(<KeetaStorePills branchId="branch-1" />);
        fireEvent.click(pill(101));
        await screen.findByTestId("keeta-store-pill-sheet-101", {}, WAIT);

        shopsAre([]);
        rerender(<KeetaStorePills branchId="branch-2" />);

        expect(screen.queryByTestId("keeta-store-pill-sheet-101")).toBeNull();
        expect(screen.queryByTestId("keeta-store-pills")).toBeNull();
        expect(mockPause).not.toHaveBeenCalled();
        expect(mockResume).not.toHaveBeenCalled();
    });
});

describe("canSeeKeetaStorePill", () => {
    it.each([
        [StaffRoles.COOK, true],
        [StaffRoles.SUPERVISOR, true],
        [StaffRoles.MANAGER, true],
        [StaffRoles.SUPER_MANAGER, true],
        [StaffRoles.OWNER, true],
        [StaffRoles.REVIEWER, false],
        [null, false],
    ])("answers %s with %s", (role, expected) => {
        expect(canSeeKeetaStorePill(role)).toBe(expected);
    });
});
