import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaSyncHistory } from "./KeetaSyncHistory";
import { useKeetaSyncHistory } from "../../hooks/useKeetaSyncHistory";
import { fetchKeetaSyncs } from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaShopTO, KeetaSyncLogTO } from "../../types";
import { makeShop, makeSyncLog } from "../../keetaFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockHistory = jest.mocked(fetchKeetaSyncs);

const SHOP_SEEF = makeShop();
const SHOP_ADLIYA = makeShop({ shopId: 202, name: "IC Pizza Adliya" });

function renderHistory(shops: KeetaShopTO[] = [SHOP_SEEF]): void {
    render(<KeetaSyncHistory shops={shops} />);
}

beforeEach(() => {
    mockHistory.mockResolvedValue([]);
});

describe("KeetaSyncHistory: rows", () => {
    it("shows state, who asked and when, counts and the result time", async () => {
        mockHistory.mockResolvedValue([makeSyncLog()]);
        renderHistory();

        const row = await screen.findByTestId("keeta-sync-1");
        expect(screen.getByTestId("keeta-sync-state-1").textContent).toBe("Completed");
        expect(row.textContent).toContain("Requested by owner at 2026-10-22 20:00");
        expect(row.textContent).toContain("4 categories · 31 products · 12 groups · 80 options");
        expect(row.textContent).toContain("Result received 2026-10-22 20:01, 0 product errors");
    });

    it("keeps errors and picture errors behind a toggle, then shows them with Keeta's codes", async () => {
        mockHistory.mockResolvedValue([
            makeSyncLog({
                state: "COMPLETED_WITH_ERRORS",
                errorCount: 1,
                errors: [{ openItemCode: "spu-12", name: "Margherita", code: 107000500, message: "Price missing" }],
                pictureResultAt: "2026-10-22T20:05:00",
                pictureErrorCount: 1,
                pictureErrors: [{ openItemCode: "spu-13", name: "Pepperoni", url: "https://img/x.jpg", code: 107000600, message: "Picture too small" }],
            }),
        ]);
        renderHistory();
        await screen.findByTestId("keeta-sync-1");
        expect(screen.queryByTestId("keeta-sync-errors-1")).toBeNull();

        fireEvent.click(screen.getByTestId("keeta-sync-toggle-1"));

        expect((await screen.findByTestId("keeta-sync-errors-1")).textContent).toContain("107000500");
        expect(screen.getByTestId("keeta-sync-errors-1").textContent).toContain("spu-12");
        expect(screen.getByTestId("keeta-sync-errors-1").textContent).toContain("Price missing");
        expect(screen.getByTestId("keeta-sync-picture-errors-1").textContent).toContain("Picture too small");
    });

    it("shows the namespace's placeholder for a Keeta error that came without a code", async () => {
        mockHistory.mockResolvedValue([
            makeSyncLog({
                state: "COMPLETED_WITH_ERRORS",
                errorCount: 1,
                errors: [{ openItemCode: "spu-12", name: "Margherita", code: null, message: "Price missing" }],
            }),
        ]);
        renderHistory();
        fireEvent.click(await screen.findByTestId("keeta-sync-toggle-1"));

        expect((await screen.findByTestId("keeta-sync-errors-1")).querySelector("strong")?.textContent).toBe("—");
    });

    it("says a result we did not ask for was reported by Keeta", async () => {
        mockHistory.mockResolvedValue([makeSyncLog({ state: "UNSOLICITED", requestedBy: null, requestedAt: null })]);
        renderHistory();

        expect((await screen.findByTestId("keeta-sync-1")).textContent).toContain("Keeta reported a result we did not request.");
    });

    it("says a pending sync is waiting for Keeta", async () => {
        mockHistory.mockResolvedValue([makeSyncLog({ state: "PENDING", resultAt: null, errorCount: null })]);
        renderHistory();

        const row = await screen.findByTestId("keeta-sync-1");
        expect(screen.getByTestId("keeta-sync-state-1").textContent).toBe("Waiting for Keeta");
        expect(row.textContent).toContain("Waiting for Keeta's result");
    });

    it("shows a picture-only result time without a toggle when there are no picture errors to list", async () => {
        mockHistory.mockResolvedValue([
            makeSyncLog({ pictureResultAt: "2026-10-22T20:05:00", pictureErrorCount: 2, pictureErrors: [] }),
        ]);
        renderHistory();

        const row = await screen.findByTestId("keeta-sync-1");
        expect(row.textContent).toContain("pictures 2026-10-22 20:05, 2 errors");
        expect(screen.queryByTestId("keeta-sync-toggle-1")).toBeNull();
    });
});

describe("KeetaSyncHistory: reading", () => {
    it("reads the newest 20 of every shop and says when nothing was sent", async () => {
        renderHistory();

        await waitFor(() => expect(mockHistory).toHaveBeenCalledWith(undefined, 20));
        expect((await screen.findByTestId("keeta-history-empty")).textContent).toContain("No sync has been sent yet.");
    });

    it("words a failure with the server's message instead of the empty text", async () => {
        mockHistory.mockRejectedValue(new KeetaApiError("Access Denied", 403));
        renderHistory();

        expect((await screen.findByTestId("keeta-history-error")).textContent).toBe("Access Denied");
        expect(screen.queryByTestId("keeta-history-empty")).toBeNull();
    });

    it("words a failure that carries no message from the namespace", async () => {
        mockHistory.mockRejectedValue("boom");
        renderHistory();

        expect((await screen.findByTestId("keeta-history-error")).textContent).toBe("Request failed");
    });

    it("reads again from the reload button, which waits while a read is out", async () => {
        let finish: (rows: KeetaSyncLogTO[]) => void = () => undefined;
        renderHistory();
        await screen.findByTestId("keeta-history-empty");
        mockHistory.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));

        fireEvent.click(screen.getByRole("button", { name: "Reload history" }));

        await waitFor(() => expect(mockHistory).toHaveBeenCalledTimes(2));
        expect((screen.getByRole("button", { name: "Reload history" }) as HTMLButtonElement).disabled).toBe(true);
        await act(async () => {
            finish([]);
        });
        expect((screen.getByRole("button", { name: "Reload history" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("keeps the newer rows when a slower earlier read lands last", async () => {
        let answerFirst: (rows: KeetaSyncLogTO[]) => void = () => undefined;
        mockHistory
            .mockReturnValueOnce(new Promise(resolve => { answerFirst = resolve; }))
            .mockResolvedValueOnce([makeSyncLog({ id: 2, requestedBy: "newer" })]);
        // The reload button is disabled while a read is out, so the second read goes through the hook.
        const { result } = renderHook(() => useKeetaSyncHistory());
        await act(async () => {
            await result.current.reload();
        });
        expect(result.current.entries[0].id).toBe(2);

        await act(async () => {
            answerFirst([makeSyncLog({ id: 1, requestedBy: "older" })]);
        });

        expect(result.current.entries.map(entry => entry.id)).toEqual([2]);
    });
});

describe("KeetaSyncHistory: naming the shop", () => {
    it("names no shop while only one is in play", async () => {
        mockHistory.mockResolvedValue([makeSyncLog()]);
        renderHistory([SHOP_SEEF]);

        await screen.findByTestId("keeta-sync-1");
        expect(screen.queryByTestId("keeta-sync-shop-1")).toBeNull();
    });

    it("names each row's shop when there are several", async () => {
        mockHistory.mockResolvedValue([makeSyncLog({ id: 1, shopId: 101 }), makeSyncLog({ id: 2, shopId: 202 })]);
        renderHistory([SHOP_SEEF, SHOP_ADLIYA]);

        expect((await screen.findByTestId("keeta-sync-shop-1")).textContent).toBe("IC Pizza Seef");
        expect(screen.getByTestId("keeta-sync-shop-2").textContent).toBe("IC Pizza Adliya");
    });

    it("falls back to Shop N for a shop with no name or one the status does not list", async () => {
        mockHistory.mockResolvedValue([makeSyncLog({ id: 1, shopId: 101 }), makeSyncLog({ id: 2, shopId: 303 })]);
        renderHistory([makeShop({ name: null })]);

        expect((await screen.findByTestId("keeta-sync-shop-1")).textContent).toBe("Shop 101");
        expect(screen.getByTestId("keeta-sync-shop-2").textContent).toBe("Shop 303");
    });
});
