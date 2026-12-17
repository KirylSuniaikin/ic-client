import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
// KeetaConfirmSheet words its Cancel button from the keetaAdmin namespace.
import "../../../../shared/i18n";

jest.mock("../../../../shared/api/keetaStore");

import { pauseKeetaShop, resumeKeetaShop } from "../../../../shared/api/keetaStore";
import { makeStore } from "../keetaFixtures.testutil";
import type { KeetaStoreActionResultTO, KeetaStoreStateTO } from "../types";
import { KeetaStoreStatusCard } from "./KeetaStoreStatusCard";

const mockPause = jest.mocked(pauseKeetaShop);
const mockResume = jest.mocked(resumeKeetaShop);

function shop(overrides: Partial<KeetaStoreStateTO> = {}): KeetaStoreStateTO {
    return makeStore(overrides).state;
}

const OPEN = shop();
const BLOCKED = shop({ keetaOpen: false, platformOverride: true, keetaStatus: 4, deliveryRestStatus: 2 });
const PAUSED_BY_US = shop({ keetaOpen: false, pausedByUs: true, pausedBy: "amira", pausedAt: "2026-10-24T14:05:00" });

function result(outcome: KeetaStoreActionResultTO["outcome"], extra: Partial<KeetaStoreActionResultTO> = {}): KeetaStoreActionResultTO {
    return { outcome, shopId: 101, ...extra };
}

// The sheet's fade is ~200 ms; the ceiling leaves room for a busy machine.
const SHEET_WAIT = { timeout: 3000 };

function renderCard(
    state: KeetaStoreStateTO,
    onChanged: (next: KeetaStoreStateTO | null) => void = jest.fn(),
    showShopName = false
): void {
    render(<KeetaStoreStatusCard shop={state} showShopName={showShopName} onChanged={onChanged} />);
}

const actionButton = (): HTMLElement => screen.getByTestId("keeta-store-action-101");
const textOf = (testId: string): string | null => screen.getByTestId(testId).textContent;

async function openSheet(): Promise<void> {
    fireEvent.click(actionButton());
    await screen.findByTestId("keeta-store-sheet-101", {}, SHEET_WAIT);
}

async function confirm(): Promise<void> {
    await act(async () => {
        fireEvent.click(screen.getByTestId("keeta-store-sheet-101-confirm"));
    });
}

beforeEach(() => {
    mockPause.mockReset();
    mockResume.mockReset();
});

describe("KeetaStoreStatusCard: what it says", () => {
    it("says Keeta is open and offers a pause", () => {
        renderCard(OPEN);

        expect(textOf("keeta-store-status-101")).toBe("Keeta open");
        expect(actionButton().textContent).toBe("Pause Keeta");
        expect(screen.queryByTestId("keeta-store-note-101")).toBeNull();
    });

    it("says who paused the shop from our POS and offers a resume", () => {
        renderCard(PAUSED_BY_US);

        expect(textOf("keeta-store-status-101")).toBe("Keeta paused by amira at 14:05");
        expect(actionButton().textContent).toBe("Resume Keeta");
    });

    it("says Keeta paused the shop itself, explains why, and offers a resume", () => {
        renderCard(BLOCKED);

        expect(textOf("keeta-store-status-101")).toBe("Keeta paused by Keeta (delivery blocked)");
        expect(textOf("keeta-store-note-101")).toContain("not accepted in time");
        expect(actionButton().textContent).toBe("Resume Keeta");
    });

    it("names the shop when there is more than one", () => {
        renderCard(OPEN, jest.fn(), true);

        expect(textOf("keeta-store-status-101")).toBe("IC Pizza Seef: Keeta open");
    });
});

describe("KeetaStoreStatusCard: pausing and resuming", () => {
    it("asks first, and sends nothing until confirmed", async () => {
        renderCard(OPEN);
        await openSheet();

        expect(screen.getByTestId("keeta-store-sheet-101").textContent).toContain("Pause Keeta orders?");
        expect(mockPause).not.toHaveBeenCalled();
    });

    it("pauses an open shop, closes the sheet and hands over the state Keeta's answer carried", async () => {
        const onChanged = jest.fn();
        mockPause.mockResolvedValue(result("PAUSED", { state: PAUSED_BY_US }));
        renderCard(OPEN, onChanged);
        await openSheet();
        await confirm();

        expect(mockPause).toHaveBeenCalledWith(101);
        expect(mockResume).not.toHaveBeenCalled();
        expect(onChanged).toHaveBeenCalledWith(PAUSED_BY_US);
        await waitFor(() => expect(screen.queryByTestId("keeta-store-sheet-101")).toBeNull(), SHEET_WAIT);
    });

    it("resumes a shop Keeta paused itself in one tap", async () => {
        const onChanged = jest.fn();
        mockResume.mockResolvedValue(result("RESUMED"));
        renderCard(BLOCKED, onChanged);
        await openSheet();

        expect(screen.getByTestId("keeta-store-sheet-101").textContent).toContain("Keeta paused it itself");
        await confirm();

        expect(mockResume).toHaveBeenCalledWith(101);
        expect(mockPause).not.toHaveBeenCalled();
        expect(onChanged).toHaveBeenCalledWith(null);
    });

    it("keeps the sheet open and shows Keeta's refusal, without reading the status again", async () => {
        const onChanged = jest.fn();
        mockResume.mockResolvedValue(result("KEETA_REJECTED", { keetaCode: 123, keetaMessage: "Bad weather" }));
        renderCard(BLOCKED, onChanged);
        await openSheet();
        await confirm();

        expect(screen.getByTestId("keeta-store-sheet-101").textContent).toContain("Keeta refused: Bad weather (code 123)");
        expect(onChanged).not.toHaveBeenCalled();
    });

    it("says the request failed when the call throws with no words", async () => {
        mockPause.mockRejectedValue(new Error(""));
        renderCard(OPEN);
        await openSheet();
        await confirm();

        expect(screen.getByTestId("keeta-store-sheet-101").textContent).toContain("Request failed");
    });
});
