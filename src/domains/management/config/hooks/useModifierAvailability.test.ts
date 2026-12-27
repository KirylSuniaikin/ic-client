import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { renderHook, waitFor, act } from "@testing-library/react";
import "../../../../shared/i18n";
import {
    fetchStaffKeetaOptions,
    fetchStaffOptionGroups,
    previewStaffOptionAvailability,
    saveStaffOptionAvailability,
    setStaffKeetaOptionEnabled,
} from "../../../../shared/api/staffModifiers";
import { KeetaApiError } from "../../keeta/types";
import type { KeetaStatusChangeTO } from "../../keeta/types";
import { makeShopPush, makeStatusChange } from "../../keeta/keetaCatalogFixtures.testutil";
import {
    makeStaffKeetaGroups,
    makeStaffOptionGroups,
    makeStaffOptionResult,
} from "../modifierAvailabilityFixtures.testutil";
import type { StaffOptionGroupTO } from "../modifierAvailabilityTypes";
import { useModifierAvailability } from "./useModifierAvailability";
import type { ModifierAvailability } from "./useModifierAvailability";

jest.mock("../../../../shared/api/staffModifiers");

describe("useModifierAvailability: inactive", () => {
    it("requests nothing while inactive", () => {
        jest.resetAllMocks();

        const { result } = renderHook(() => useModifierAvailability("branch-a", false));

        expect(result.current.loaded).toBe(false);
        expect(jest.mocked(fetchStaffOptionGroups)).not.toHaveBeenCalled();
        expect(jest.mocked(fetchStaffKeetaOptions)).not.toHaveBeenCalled();
    });
});

const BRANCH = "branch-1";
const mockGroups = jest.mocked(fetchStaffOptionGroups);
const mockOptions = jest.mocked(fetchStaffKeetaOptions);
const mockSaveBatch = jest.mocked(saveStaffOptionAvailability);
const mockPreview = jest.mocked(previewStaffOptionAvailability);
const mockSetOption = jest.mocked(setStaffKeetaOptionEnabled);

beforeEach(() => {
    jest.resetAllMocks();
    mockGroups.mockResolvedValue(makeStaffOptionGroups());
    mockOptions.mockResolvedValue(makeStaffKeetaGroups());
});

async function renderLoaded(): Promise<{ current: ModifierAvailability }> {
    const { result } = renderHook(() => useModifierAvailability(BRANCH));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    return result;
}

function optionNames(result: { current: ModifierAvailability }): string[][] {
    return result.current.optionGroups.map(group => group.options.map(option => option.name));
}

async function saveNow(result: { current: ModifierAvailability }): Promise<{ ok: boolean; texts: string[] }> {
    let outcome = { ok: false, notices: [] as { text: string }[] };
    await act(async () => {
        outcome = await result.current.save();
    });
    return { ok: outcome.ok, texts: outcome.notices.map(notice => notice.text) };
}

function answer(overrides: Partial<KeetaStatusChangeTO>): KeetaStatusChangeTO {
    return makeStatusChange({ enabled: false, ...overrides });
}

function optionRow(result: { current: ModifierAvailability }, id: number) {
    const found = result.current.keetaGroups.flatMap(group => group.options).find(option => option.id === id);
    if (found === undefined) throw new Error(`no option ${id}`);
    return found;
}

describe("useModifierAvailability: loading", () => {
    it("loads the branch's groups and the Keeta-only list in the server's order", async () => {
        const result = await renderLoaded();

        expect(mockGroups).toHaveBeenCalledWith(BRANCH);
        expect(result.current.loadError).toBeNull();
        expect(result.current.optionGroups.map(group => group.groupName)).toEqual(["Extras", "Drizzles"]);
        expect(optionNames(result)).toEqual([["Extra cheese", "Mushrooms"], ["Ranch"]]);
        expect(result.current.keetaGroups.map(group => [group.groupName, group.options.map(option => option.name)])).toEqual([
            ["Extras for Keeta", ["Cutlery", "Napkins"]],
            ["Sauces for Keeta", ["Hot sauce"]],
        ]);
        expect(result.current.dirty).toBe(false);
    });

    it("keeps an off row off and unstaged", async () => {
        const olives: StaffOptionGroupTO[] = [{ groupId: 3, groupName: "Extras", options: [{ optionId: 33, name: "Olives", available: false }] }];
        mockGroups.mockResolvedValue(olives);

        const result = await renderLoaded();

        expect(result.current.optionGroups[0].options[0]).toMatchObject({ enabled: false, originalEnabled: false });
        expect(result.current.dirty).toBe(false);
    });

    it("sets loadError when the groups cannot be read, and still shows the Keeta-only list", async () => {
        mockGroups.mockRejectedValue(new KeetaApiError("Access Denied", 403));

        const result = await renderLoaded();

        expect(result.current.loadError).toBe("Could not load the modifiers: Access Denied");
        expect(result.current.optionGroups).toEqual([]);
        expect(result.current.keetaGroups).toHaveLength(2);
    });

    it("sets loadError when the Keeta-only list cannot be read, and keeps the rows already read", async () => {
        mockOptions.mockRejectedValue(new KeetaApiError("Keeta down", 500));

        const result = await renderLoaded();

        expect(result.current.loadError).toBe("Could not load the modifiers: Keeta down");
        expect(result.current.optionGroups).toHaveLength(2);
    });

    it("reads the groups again for a new branch and the Keeta-only list only once", async () => {
        const { result, rerender } = renderHook(({ branch }) => useModifierAvailability(branch), { initialProps: { branch: "b1" } });
        await waitFor(() => expect(result.current.loaded).toBe(true));
        mockGroups.mockResolvedValue([{ groupId: 9, groupName: "Other branch", options: [{ optionId: 91, name: "Olives", available: true }] }]);

        rerender({ branch: "b2" });
        await waitFor(() => expect(result.current.optionGroups[0].groupName).toBe("Other branch"));

        expect(mockGroups).toHaveBeenNthCalledWith(1, "b1");
        expect(mockGroups).toHaveBeenNthCalledWith(2, "b2");
        expect(mockOptions).toHaveBeenCalledTimes(1);
    });

    it("ignores the answer of a slower earlier read after the branch changed", async () => {
        let releaseFirst: (groups: StaffOptionGroupTO[]) => void = () => undefined;
        mockGroups.mockImplementationOnce(() => new Promise<StaffOptionGroupTO[]>(resolve => { releaseFirst = resolve; }));
        const { result, rerender } = renderHook(({ branch }) => useModifierAvailability(branch), { initialProps: { branch: "b1" } });
        mockGroups.mockResolvedValue([{ groupId: 9, groupName: "Second", options: [{ optionId: 91, name: "Olives", available: true }] }]);

        rerender({ branch: "b2" });
        await waitFor(() => expect(result.current.loaded).toBe(true));
        await act(async () => {
            releaseFirst(makeStaffOptionGroups());
        });

        expect(result.current.optionGroups.map(group => group.groupName)).toEqual(["Second"]);
    });

    it("turns the all-branches switch off when the branch changes", async () => {
        const { result, rerender } = renderHook(({ branch }) => useModifierAvailability(branch), { initialProps: { branch: "b1" } });
        await waitFor(() => expect(result.current.loaded).toBe(true));
        act(() => result.current.setAllBranches(true));
        expect(result.current.allBranches).toBe(true);

        rerender({ branch: "b2" });
        await waitFor(() => expect(result.current.loaded).toBe(true));

        expect(result.current.allBranches).toBe(false);
    });
});

describe("useModifierAvailability: staging", () => {
    it("stages a toggle and un-stages it when toggled back", async () => {
        const result = await renderLoaded();

        act(() => result.current.toggleOption(31));
        expect(result.current.optionGroups[0].options[0]).toMatchObject({ enabled: false, originalEnabled: true });
        expect(result.current.dirty).toBe(true);

        act(() => result.current.toggleOption(31));
        expect(result.current.optionGroups[0].options[0].enabled).toBe(true);
        expect(result.current.dirty).toBe(false);
    });

    it.each([
        ["option of another group", (r: ModifierAvailability) => r.toggleOption(41)],
        ["Keeta-only option", (r: ModifierAvailability) => r.toggleKeetaOption(201)],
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
        act(() => result.current.toggleOption(31));
        act(() => result.current.toggleOption(41));
        act(() => result.current.setAllBranches(true));

        act(() => result.current.discard());

        expect(result.current.dirty).toBe(false);
        expect(result.current.notices).toEqual([]);
        expect(result.current.allBranches).toBe(false);
        expect(result.current.optionGroups[0].options[0].enabled).toBe(true);
        expect(result.current.optionGroups[1].options[0].enabled).toBe(true);
    });

    it("does not become dirty from the all-branches switch alone", async () => {
        const result = await renderLoaded();

        act(() => result.current.setAllBranches(true));

        expect(result.current.dirty).toBe(false);
    });

    it("clears the notices on the next toggle", async () => {
        mockSetOption.mockResolvedValue(answer({ outcome: "SAVED_NOT_PUSHED" }));
        const result = await renderLoaded();
        act(() => result.current.toggleKeetaOption(101));
        await saveNow(result);

        act(() => result.current.toggleOption(31));

        expect(result.current.notices).toEqual([]);
    });
});

describe("useModifierAvailability: preview", () => {
    it("makes no call and answers no warnings when nothing is staged", async () => {
        const result = await renderLoaded();

        const warnings = await result.current.preview();

        expect(warnings).toEqual([]);
        expect(mockPreview).not.toHaveBeenCalled();
    });

    it("sends the staged rows with the branch through the dry run and answers its warnings", async () => {
        const warning = { code: "ITEMS_UNORDERABLE", message: "2 items would become unorderable." };
        mockPreview.mockResolvedValue(makeStaffOptionResult({ warnings: [warning] }));
        const result = await renderLoaded();
        act(() => result.current.toggleOption(31));

        const warnings = await result.current.preview();

        expect(mockPreview).toHaveBeenCalledWith({ branchId: BRANCH, allBranches: false, options: [{ optionId: 31, available: false }] });
        expect(warnings).toEqual([warning]);
        expect(mockSaveBatch).not.toHaveBeenCalled();
    });

    it("propagates a failed dry run", async () => {
        mockPreview.mockRejectedValue(new KeetaApiError("nope", 500));
        const result = await renderLoaded();
        act(() => result.current.toggleOption(31));

        await expect(result.current.preview()).rejects.toThrow("nope");
    });
});

describe("useModifierAvailability: save of group options", () => {
    it("sends nothing when nothing is staged", async () => {
        const result = await renderLoaded();

        const saved = await saveNow(result);

        expect(saved).toEqual({ ok: true, texts: [] });
        expect(mockSaveBatch).not.toHaveBeenCalled();
        expect(mockSetOption).not.toHaveBeenCalled();
    });

    it("sends only the staged rows for the branch in one batch and takes the answer as the new baseline", async () => {
        const after: StaffOptionGroupTO[] = [
            { groupId: 3, groupName: "Extras", options: [{ optionId: 31, name: "Extra cheese", available: false }, { optionId: 32, name: "Mushrooms", available: false }] },
            { groupId: 4, groupName: "Drizzles", options: [{ optionId: 41, name: "Ranch", available: true }] },
        ];
        mockSaveBatch.mockResolvedValue(makeStaffOptionResult({ groups: after }));
        const result = await renderLoaded();
        act(() => result.current.toggleOption(31));

        const saved = await saveNow(result);

        expect(mockSaveBatch).toHaveBeenCalledTimes(1);
        expect(mockSaveBatch).toHaveBeenCalledWith({ branchId: BRANCH, allBranches: false, options: [{ optionId: 31, available: false }] });
        expect(saved.ok).toBe(true);
        expect(result.current.dirty).toBe(false);
        expect(result.current.optionGroups[0].options[0]).toMatchObject({ enabled: false, originalEnabled: false });
        expect(result.current.saving).toBe(false);
    });

    it("sends allBranches true when the switch is on, then turns it off after a clean save", async () => {
        mockSaveBatch.mockResolvedValue(makeStaffOptionResult());
        const result = await renderLoaded();
        act(() => result.current.toggleOption(41));
        act(() => result.current.setAllBranches(true));

        await saveNow(result);

        expect(mockSaveBatch).toHaveBeenCalledWith({ branchId: BRANCH, allBranches: true, options: [{ optionId: 41, available: false }] });
        expect(result.current.allBranches).toBe(false);
    });

    it("keeps the staging, adds an error notice and sends no Keeta-only call when the batch fails", async () => {
        mockSaveBatch.mockRejectedValue(new KeetaApiError("The option 31 was not found", 404));
        const result = await renderLoaded();
        act(() => result.current.toggleOption(31));
        act(() => result.current.toggleKeetaOption(101));

        const saved = await saveNow(result);

        expect(saved).toEqual({ ok: false, texts: ["Could not save the modifiers: The option 31 was not found"] });
        expect(result.current.notices).toMatchObject([{ severity: "error" }]);
        expect(result.current.dirty).toBe(true);
        expect(result.current.optionGroups[0].options[0].enabled).toBe(false);
        expect(mockSetOption).not.toHaveBeenCalled();
    });

    it("turns each requiredGroups entry into a warning naming the products", async () => {
        mockSaveBatch.mockResolvedValue(makeStaffOptionResult({
            requiredGroups: [{
                groupId: 9,
                groupCode: "size",
                groupName: "Size",
                products: [{ id: 1, code: "p1", displayName: "Margherita" }, { id: 2, code: "p2", displayName: null }],
            }],
        }));
        const result = await renderLoaded();
        act(() => result.current.toggleOption(31));

        const saved = await saveNow(result);

        expect(saved.ok).toBe(false);
        expect(saved.texts).toEqual([
            "This is the last option on sale in a required group, so these products go sold out on Keeta: Margherita, p2.",
        ]);
        expect(result.current.notices).toMatchObject([{ severity: "warning" }]);
    });

    it("adds a notice for a post-write warning the dry run did not show, and none for one it did", async () => {
        const shown = { code: "ITEMS_UNORDERABLE", message: "Already shown." };
        const late = { code: "OTHER", message: "A new one." };
        mockPreview.mockResolvedValue(makeStaffOptionResult({ warnings: [shown] }));
        mockSaveBatch.mockResolvedValue(makeStaffOptionResult({ warnings: [shown, late] }));
        const result = await renderLoaded();
        act(() => result.current.toggleOption(31));
        await result.current.preview();

        const saved = await saveNow(result);

        expect(saved.texts).toEqual(["A new one."]);
    });
});

describe("useModifierAvailability: save of Keeta-only options", () => {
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
        mockSaveBatch.mockResolvedValue(makeStaffOptionResult());
        mockSetOption.mockResolvedValue(answer({ outcome: "PUSHED" }));
        const result = await renderLoaded();
        act(() => result.current.toggleKeetaOption(101));
        act(() => result.current.toggleOption(31));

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
