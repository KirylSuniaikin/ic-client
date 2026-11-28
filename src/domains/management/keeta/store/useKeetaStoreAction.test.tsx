import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import "../../../../shared/i18n";

jest.mock("../../../../shared/api/keetaStore");

import { pauseKeetaShop, resumeKeetaShop } from "../../../../shared/api/keetaStore";
import { makeStore } from "../keetaFixtures.testutil";
import type { KeetaStoreActionResultTO, KeetaStoreStateTO } from "../types";
import { useKeetaStoreAction } from "./useKeetaStoreAction";
import type { KeetaStoreSheetProps, UseKeetaStoreActionResult } from "./useKeetaStoreAction";

const mockPause = jest.mocked(pauseKeetaShop);
const mockResume = jest.mocked(resumeKeetaShop);

const OPEN = makeStore().state;
const PAUSED_BY_US = makeStore({ keetaOpen: false, pausedByUs: true, pausedBy: "amira", pausedAt: null }).state;

function result(outcome: KeetaStoreActionResultTO["outcome"], extra: Partial<KeetaStoreActionResultTO> = {}): KeetaStoreActionResultTO {
    return { outcome, shopId: 101, ...extra };
}

function renderAction(onChanged: (state: KeetaStoreStateTO | null) => void = jest.fn()): { current: UseKeetaStoreActionResult } {
    return renderHook(() => useKeetaStoreAction(onChanged)).result;
}

function sheetOf(hook: { current: UseKeetaStoreActionResult }): KeetaStoreSheetProps {
    const { sheet } = hook.current;
    if (sheet === null) throw new Error("the confirm sheet was never asked for");
    return sheet;
}

async function confirm(hook: { current: UseKeetaStoreActionResult }): Promise<void> {
    await act(async () => {
        sheetOf(hook).onConfirm();
    });
}

beforeEach(() => {
    mockPause.mockReset();
    mockResume.mockReset();
});

describe("useKeetaStoreAction", () => {
    it("opens the confirm for the action the shop's state offers", () => {
        const hook = renderAction();
        expect(hook.current.sheet).toBeNull();

        act(() => hook.current.ask(OPEN));

        expect(sheetOf(hook)).toMatchObject({
            open: true,
            title: "Pause Keeta orders?",
            message: "Keeta stops sending new orders to IC Pizza Seef until a manager resumes it.",
            confirmLabel: "Pause Keeta",
            busy: false,
            error: null,
        });
    });

    it("pauses an open shop and reports the state Keeta answered with", async () => {
        const onChanged = jest.fn<void, [KeetaStoreStateTO | null]>();
        mockPause.mockResolvedValue(result("PAUSED", { state: PAUSED_BY_US }));
        const hook = renderAction(onChanged);

        act(() => hook.current.ask(OPEN));
        await confirm(hook);

        expect(mockPause).toHaveBeenCalledWith(101);
        expect(mockResume).not.toHaveBeenCalled();
        expect(onChanged).toHaveBeenCalledWith(PAUSED_BY_US);
        expect(sheetOf(hook).open).toBe(false);
    });

    it("resumes a paused shop", async () => {
        const onChanged = jest.fn<void, [KeetaStoreStateTO | null]>();
        mockResume.mockResolvedValue(result("RESUMED"));
        const hook = renderAction(onChanged);

        act(() => hook.current.ask(PAUSED_BY_US));
        expect(sheetOf(hook).confirmLabel).toBe("Resume Keeta");
        await confirm(hook);

        expect(mockResume).toHaveBeenCalledWith(101);
        expect(mockPause).not.toHaveBeenCalled();
        expect(onChanged).toHaveBeenCalledWith(null);
    });

    it("keeps the sheet open with the refusal when Keeta refuses", async () => {
        const onChanged = jest.fn<void, [KeetaStoreStateTO | null]>();
        mockPause.mockResolvedValue(result("KEETA_REJECTED", { keetaMessage: "Store is closed", keetaCode: 40001 }));
        const hook = renderAction(onChanged);

        act(() => hook.current.ask(OPEN));
        await confirm(hook);

        expect(sheetOf(hook)).toMatchObject({ open: true, busy: false, error: "Keeta refused: Store is closed (code 40001)" });
        expect(onChanged).not.toHaveBeenCalled();
    });

    it("shows the request failure when the call throws", async () => {
        const onChanged = jest.fn<void, [KeetaStoreStateTO | null]>();
        mockPause.mockRejectedValue(new Error("Network down"));
        const hook = renderAction(onChanged);

        act(() => hook.current.ask(OPEN));
        await confirm(hook);

        expect(sheetOf(hook)).toMatchObject({ open: true, busy: false, error: "Network down" });
        expect(onChanged).not.toHaveBeenCalled();
    });

    it("ignores a second confirm while the first is running", async () => {
        let answer: (value: KeetaStoreActionResultTO) => void = () => undefined;
        mockPause.mockReturnValue(new Promise(resolve => { answer = resolve; }));
        const hook = renderAction();

        act(() => hook.current.ask(OPEN));
        act(() => {
            const sheet = sheetOf(hook);
            sheet.onConfirm();
            sheet.onConfirm();
        });
        expect(sheetOf(hook).busy).toBe(true);
        await act(async () => {
            sheetOf(hook).onConfirm();
            answer(result("PAUSED"));
        });

        expect(mockPause).toHaveBeenCalledTimes(1);
        expect(sheetOf(hook).busy).toBe(false);
    });

    it("keeps the sheet's words after it closes", () => {
        const hook = renderAction();

        act(() => hook.current.ask(OPEN));
        act(() => sheetOf(hook).onCancel());

        expect(sheetOf(hook)).toMatchObject({ open: false, title: "Pause Keeta orders?", confirmLabel: "Pause Keeta" });
    });
});
