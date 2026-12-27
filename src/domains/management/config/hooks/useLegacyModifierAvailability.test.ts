import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { renderHook, waitFor, act } from "@testing-library/react";
import "../../../../shared/i18n";
import {
    fetchStaffAddonAvailability,
    fetchStaffKeetaOptions,
    saveStaffAddonAvailability,
    setStaffKeetaOptionEnabled,
} from "../../../../shared/api/staffModifiers";
import { KeetaApiError } from "../../keeta/types";
import type { KeetaStatusChangeTO } from "../../keeta/types";
import { makeShopPush, makeStatusChange } from "../../keeta/keetaCatalogFixtures.testutil";
import {
    makeStaffAddonResult,
    makeStaffAddons,
    makeStaffDrizzle,
    makeStaffExtra,
    makeStaffKeetaGroups,
} from "../modifierAvailabilityFixtures.testutil";
import { useLegacyModifierAvailability } from "./useLegacyModifierAvailability";
import type { LegacyModifierAvailability } from "./useLegacyModifierAvailability";

jest.mock("../../../../shared/api/staffModifiers");

const mockAddons = jest.mocked(fetchStaffAddonAvailability);
const mockOptions = jest.mocked(fetchStaffKeetaOptions);
const mockSaveBatch = jest.mocked(saveStaffAddonAvailability);
const mockSetOption = jest.mocked(setStaffKeetaOptionEnabled);

beforeEach(() => {
    jest.resetAllMocks();
    mockAddons.mockResolvedValue(makeStaffAddons());
    mockOptions.mockResolvedValue(makeStaffKeetaGroups());
});

async function renderLoaded(): Promise<{ current: LegacyModifierAvailability }> {
    const { result } = renderHook(() => useLegacyModifierAvailability());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    return result;
}

async function saveNow(result: { current: LegacyModifierAvailability }): Promise<{ ok: boolean; texts: string[] }> {
    let outcome = { ok: false, notices: [] as { text: string }[] };
    await act(async () => {
        outcome = await result.current.save();
    });
    return { ok: outcome.ok, texts: outcome.notices.map(notice => notice.text) };
}

function answer(overrides: Partial<KeetaStatusChangeTO>): KeetaStatusChangeTO {
    return makeStatusChange({ enabled: false, ...overrides });
}

function optionRow(result: { current: LegacyModifierAvailability }, id: number) {
    const found = result.current.keetaGroups.flatMap(group => group.options).find(option => option.id === id);
    if (found === undefined) throw new Error(`no option ${id}`);
    return found;
}

describe("useLegacyModifierAvailability: loading", () => {
    it("requests nothing while inactive, then reads once it is switched on", async () => {
        const { result, rerender } = renderHook(({ active }: { active: boolean }) => useLegacyModifierAvailability(active), {
            initialProps: { active: false },
        });

        expect(result.current.loaded).toBe(false);
        expect(mockAddons).not.toHaveBeenCalled();
        expect(mockOptions).not.toHaveBeenCalled();

        rerender({ active: true });

        await waitFor(() => expect(result.current.loaded).toBe(true));
        expect(mockAddons).toHaveBeenCalledTimes(1);
        expect(mockOptions).toHaveBeenCalledTimes(1);
    });

    it("loads both lists in the server's order and groups the Keeta-only options", async () => {
        const result = await renderLoaded();

        expect(result.current.loadError).toBeNull();
        expect(result.current.extras.map(extra => extra.name)).toEqual(["Extra cheese", "Mushrooms"]);
        expect(result.current.drizzles.map(drizzle => drizzle.name)).toEqual(["Ranch", "Garlic"]);
        expect(result.current.keetaGroups.map(group => [group.groupName, group.options.map(option => option.name)])).toEqual([
            ["Extras for Keeta", ["Cutlery", "Napkins"]],
            ["Sauces for Keeta", ["Hot sauce"]],
        ]);
        expect(result.current.dirty).toBe(false);
    });

    it("keeps an off row off and unstaged", async () => {
        mockAddons.mockResolvedValue(makeStaffAddons({ extras: [makeStaffExtra({ groupId: 3, name: "Olives", available: false })] }));

        const result = await renderLoaded();

        expect(result.current.extras[0]).toMatchObject({ enabled: false, originalEnabled: false });
        expect(result.current.dirty).toBe(false);
    });

    it("sets loadError when a list cannot be read, and still shows the other", async () => {
        mockAddons.mockRejectedValue(new KeetaApiError("Access Denied", 403));

        const result = await renderLoaded();

        expect(result.current.loadError).toBe("Could not load the modifiers: Access Denied");
        expect(result.current.extras).toEqual([]);
        expect(result.current.keetaGroups).toHaveLength(2);
    });
});

describe("useLegacyModifierAvailability: staging", () => {
    it("stages a toggle and un-stages it when toggled back", async () => {
        const result = await renderLoaded();

        act(() => result.current.toggleExtra(1));
        expect(result.current.extras[0]).toMatchObject({ enabled: false, originalEnabled: true });
        expect(result.current.dirty).toBe(true);

        act(() => result.current.toggleExtra(1));
        expect(result.current.extras[0].enabled).toBe(true);
        expect(result.current.dirty).toBe(false);
    });

    it.each([
        ["drizzle", (r: LegacyModifierAvailability) => r.toggleDrizzle(11)],
        ["Keeta-only option", (r: LegacyModifierAvailability) => r.toggleKeetaOption(201)],
    ])("makes a %s toggle dirty", async (_name, toggle) => {
        const result = await renderLoaded();

        act(() => toggle(result.current));

        expect(result.current.dirty).toBe(true);
    });

    it("discard restores the baselines and clears the notices", async () => {
        mockSetOption.mockResolvedValue(answer({ outcome: "SAVED_NOT_PUSHED" }));
        const result = await renderLoaded();
        act(() => result.current.toggleKeetaOption(101));
        await saveNow(result);
        expect(result.current.notices).toHaveLength(1);
        act(() => result.current.toggleExtra(2));
        act(() => result.current.toggleDrizzle(12));

        act(() => result.current.discard());

        expect(result.current.dirty).toBe(false);
        expect(result.current.notices).toEqual([]);
        expect(result.current.extras.every(extra => extra.enabled)).toBe(true);
        expect(result.current.drizzles.every(drizzle => drizzle.enabled)).toBe(true);
    });

    it("clears the notices on the next toggle", async () => {
        mockSetOption.mockResolvedValue(answer({ outcome: "SAVED_NOT_PUSHED" }));
        const result = await renderLoaded();
        act(() => result.current.toggleKeetaOption(101));
        await saveNow(result);

        act(() => result.current.toggleExtra(1));

        expect(result.current.notices).toEqual([]);
    });
});

describe("useLegacyModifierAvailability: save of extras and drizzles", () => {
    it("sends nothing when nothing is staged", async () => {
        const result = await renderLoaded();

        const saved = await saveNow(result);

        expect(saved).toEqual({ ok: true, texts: [] });
        expect(mockSaveBatch).not.toHaveBeenCalled();
        expect(mockSetOption).not.toHaveBeenCalled();
    });

    it("sends only the changed extras and drizzles in one batch and takes the answer as the new baseline", async () => {
        mockSaveBatch.mockResolvedValue(makeStaffAddonResult({
            extras: [makeStaffExtra({ groupId: 1, name: "Extra cheese", available: false }), makeStaffExtra({ groupId: 2, name: "Mushrooms" })],
            drizzles: [makeStaffDrizzle({ id: 11, name: "Ranch" }), makeStaffDrizzle({ id: 12, name: "Garlic", available: false })],
        }));
        const result = await renderLoaded();
        act(() => result.current.toggleExtra(1));
        act(() => result.current.toggleDrizzle(12));

        const saved = await saveNow(result);

        expect(mockSaveBatch).toHaveBeenCalledTimes(1);
        expect(mockSaveBatch).toHaveBeenCalledWith({
            extras: [{ groupId: 1, available: false }],
            drizzles: [{ id: 12, available: false }],
        });
        expect(saved.ok).toBe(true);
        expect(result.current.dirty).toBe(false);
        expect(result.current.extras[0]).toMatchObject({ enabled: false, originalEnabled: false });
        expect(result.current.saving).toBe(false);
    });

    it("sends an empty list for the kind that did not change", async () => {
        mockSaveBatch.mockResolvedValue(makeStaffAddonResult());
        const result = await renderLoaded();
        act(() => result.current.toggleDrizzle(11));

        await saveNow(result);

        expect(mockSaveBatch).toHaveBeenCalledWith({ extras: [], drizzles: [{ id: 11, available: false }] });
    });

    it("keeps the staging, adds an error notice and sends no Keeta-only call when the batch fails", async () => {
        mockSaveBatch.mockRejectedValue(new KeetaApiError("The extra 1 was not found", 404));
        const result = await renderLoaded();
        act(() => result.current.toggleExtra(1));
        act(() => result.current.toggleKeetaOption(101));

        const saved = await saveNow(result);

        expect(saved).toEqual({ ok: false, texts: ["Could not save the modifiers: The extra 1 was not found"] });
        expect(result.current.notices).toMatchObject([{ severity: "error" }]);
        expect(result.current.dirty).toBe(true);
        expect(result.current.extras[0].enabled).toBe(false);
        expect(mockSetOption).not.toHaveBeenCalled();
    });

    it("turns each requiredGroups entry into a warning naming the products", async () => {
        mockSaveBatch.mockResolvedValue(makeStaffAddonResult({
            requiredGroups: [{
                groupId: 9,
                groupCode: "size",
                groupName: "Size",
                products: [{ id: 1, code: "p1", displayName: "Margherita" }, { id: 2, code: "p2", displayName: null }],
            }],
        }));
        const result = await renderLoaded();
        act(() => result.current.toggleExtra(1));

        const saved = await saveNow(result);

        expect(saved.ok).toBe(false);
        expect(saved.texts).toEqual([
            "This is the last option on sale in a required group, so these products go sold out on Keeta: Margherita, p2.",
        ]);
        expect(result.current.notices).toMatchObject([{ severity: "warning" }]);
    });
});

describe("useLegacyModifierAvailability: save of Keeta-only options", () => {
    it("takes a PUSHED answer as the new baseline with no notice", async () => {
        mockSetOption.mockResolvedValue(answer({ outcome: "PUSHED", enabled: false }));
        const result = await renderLoaded();
        act(() => result.current.toggleKeetaOption(101));

        const saved = await saveNow(result);

        expect(mockSetOption).toHaveBeenCalledWith(101, false);
        expect(saved).toEqual({ ok: true, texts: [] });
        expect(optionRow(result, 101)).toMatchObject({ enabled: false, originalEnabled: false });
        expect(result.current.dirty).toBe(false);
    });

    it.each([
        ["SAVED_NOT_PUSHED", {}],
        ["PARTIAL", { shops: [makeShopPush({ outcome: "PUSHED" }), makeShopPush({ shopId: 8, shopName: "Riffa", outcome: "UNREACHABLE" })] }],
    ] as const)("warns on %s and keeps the saved value as the baseline", async (outcome, extra) => {
        mockSetOption.mockResolvedValue(answer({ outcome, ...extra }));
        const result = await renderLoaded();
        act(() => result.current.toggleKeetaOption(101));

        const saved = await saveNow(result);

        expect(saved.ok).toBe(false);
        expect(result.current.notices).toMatchObject([{ severity: "warning" }]);
        expect(saved.texts[0].startsWith("Cutlery: ")).toBe(true);
        expect(optionRow(result, 101)).toMatchObject({ enabled: false, originalEnabled: false });
    });

    it("warns with the required-group sentence on a PUSHED answer that carries one", async () => {
        mockSetOption.mockResolvedValue(answer({
            outcome: "PUSHED",
            requiredGroup: { groupId: 9, groupCode: "g", groupName: "G", products: [{ id: 1, code: "p1", displayName: "Margherita" }] },
        }));
        const result = await renderLoaded();
        act(() => result.current.toggleKeetaOption(101));

        const saved = await saveNow(result);

        expect(saved.texts).toEqual([
            "Cutlery: This is the last option on sale in a required group, so these products go sold out on Keeta: Margherita.",
        ]);
        expect(result.current.notices).toMatchObject([{ severity: "warning" }]);
    });

    it.each(["FAILED", "BUSY", "NOT_CONNECTED"] as const)("keeps the row staged and shows an error on %s", async outcome => {
        mockSetOption.mockResolvedValue(answer({ outcome, shops: [makeShopPush({ outcome: "REFUSED", keetaMessage: "no" })] }));
        const result = await renderLoaded();
        act(() => result.current.toggleKeetaOption(101));

        const saved = await saveNow(result);

        expect(saved.ok).toBe(false);
        expect(result.current.notices).toMatchObject([{ severity: "error" }]);
        expect(optionRow(result, 101)).toMatchObject({ enabled: false, originalEnabled: true });
        expect(result.current.dirty).toBe(true);
    });

    it("falls back to the backend's message for an outcome it does not know", async () => {
        mockSetOption.mockResolvedValue(answer({ outcome: "SOMETHING_NEW" as KeetaStatusChangeTO["outcome"], message: "Odd answer" }));
        const result = await renderLoaded();
        act(() => result.current.toggleKeetaOption(101));

        const saved = await saveNow(result);

        expect(saved.texts).toEqual(["Cutlery: Odd answer"]);
        expect(optionRow(result, 101).originalEnabled).toBe(true);
    });

    it("leaves the row staged and shows the message when the call throws a 404", async () => {
        mockSetOption.mockRejectedValue(new KeetaApiError("The option 101 was not found", 404));
        const result = await renderLoaded();
        act(() => result.current.toggleKeetaOption(101));

        const saved = await saveNow(result);

        expect(saved).toEqual({ ok: false, texts: ["Cutlery: The option 101 was not found"] });
        expect(result.current.notices).toMatchObject([{ severity: "error" }]);
        expect(optionRow(result, 101)).toMatchObject({ enabled: false, originalEnabled: true });
    });

    it("calls the options one after another in list order and continues past a failure", async () => {
        const order: string[] = [];
        let releaseFirst: () => void = () => undefined;
        mockSetOption.mockImplementation(async (id: number) => {
            order.push(`start-${id}`);
            if (id === 101) await new Promise<void>(resolve => { releaseFirst = resolve; });
            order.push(`end-${id}`);
            if (id === 101) throw new KeetaApiError("boom", 500);
            return answer({ outcome: "PUSHED" });
        });
        const result = await renderLoaded();
        act(() => result.current.toggleKeetaOption(201));
        act(() => result.current.toggleKeetaOption(101));
        act(() => result.current.toggleKeetaOption(102));

        let pending: Promise<unknown> = Promise.resolve();
        act(() => {
            pending = result.current.save();
        });
        await waitFor(() => expect(order).toEqual(["start-101"]));
        await act(async () => {
            releaseFirst();
            await pending;
        });

        expect(order).toEqual(["start-101", "end-101", "start-102", "end-102", "start-201", "end-201"]);
        expect(optionRow(result, 101).originalEnabled).toBe(true);
        expect(optionRow(result, 102).originalEnabled).toBe(false);
        expect(optionRow(result, 201).originalEnabled).toBe(false);
    });

    it("runs the batch before the Keeta-only calls", async () => {
        mockSaveBatch.mockResolvedValue(makeStaffAddonResult());
        mockSetOption.mockResolvedValue(answer({ outcome: "PUSHED" }));
        const result = await renderLoaded();
        act(() => result.current.toggleKeetaOption(101));
        act(() => result.current.toggleExtra(1));

        await saveNow(result);

        expect(mockSaveBatch.mock.invocationCallOrder[0]).toBeLessThan(mockSetOption.mock.invocationCallOrder[0]);
    });

    it("ignores a second save while one is running", async () => {
        let release: () => void = () => undefined;
        mockSetOption.mockImplementation(() => new Promise<KeetaStatusChangeTO>(resolve => {
            release = () => resolve(answer({ outcome: "PUSHED" }));
        }));
        const result = await renderLoaded();
        act(() => result.current.toggleKeetaOption(101));

        let first: Promise<unknown> = Promise.resolve();
        act(() => {
            first = result.current.save();
        });
        await waitFor(() => expect(result.current.saving).toBe(true));
        let second = { ok: true };
        await act(async () => {
            second = await result.current.save();
        });
        await act(async () => {
            release();
            await first;
        });

        expect(second.ok).toBe(false);
        expect(mockSetOption).toHaveBeenCalledTimes(1);
    });
});
