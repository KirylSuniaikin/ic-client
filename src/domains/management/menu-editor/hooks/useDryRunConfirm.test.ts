import { jest, describe, it, expect } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import "../../../../shared/i18n";

import { MenuAdminApiError } from "../types";
import type { WarningTO } from "../types";
import { makeItemsUnorderableWarning } from "../modifierGroupFixtures.testutil";
import { useDryRunConfirm } from "./useDryRunConfirm";

interface Deferred<T> {
    promise: Promise<T>;
    resolve: (value: T) => void;
    reject: (reason: unknown) => void;
}

function deferred<T>(): Deferred<T> {
    let resolve: (value: T) => void = () => undefined;
    let reject: (reason: unknown) => void = () => undefined;
    const promise = new Promise<T>((onResolve, onReject) => {
        resolve = onResolve;
        reject = onReject;
    });
    return { promise, resolve, reject };
}

const WARNING = makeItemsUnorderableWarning(["Margherita"]);

function previewOf(warnings: WarningTO[]): () => Promise<{ warnings: WarningTO[] }> {
    return jest.fn<Promise<{ warnings: WarningTO[] }>, []>(async () => ({ warnings }));
}

describe("useDryRunConfirm", () => {
    it("commits straight away when the preview has no warnings", async () => {
        const { result } = renderHook(() => useDryRunConfirm<string>());
        const commit = jest.fn<Promise<string>, []>(async () => "saved");

        let answer: string | null = null;
        await act(async () => {
            answer = await result.current.run(previewOf([]), commit);
        });

        expect(answer).toBe("saved");
        expect(commit).toHaveBeenCalledTimes(1);
        expect(result.current.open).toBe(false);
        expect(result.current.busy).toBe(false);
        expect(result.current.error).toBeNull();
    });

    it("opens the confirm with the warnings and commits nothing until confirmed", async () => {
        const { result } = renderHook(() => useDryRunConfirm<string>());
        const commit = jest.fn<Promise<string>, []>(async () => "saved");

        let outcome: Promise<string | null> = Promise.resolve(null);
        await act(async () => {
            outcome = result.current.run(previewOf([WARNING]), commit);
        });

        expect(result.current.open).toBe(true);
        expect(result.current.warnings).toEqual([WARNING]);
        expect(commit).not.toHaveBeenCalled();

        await act(async () => {
            result.current.confirm();
        });

        await expect(outcome).resolves.toBe("saved");
        expect(commit).toHaveBeenCalledTimes(1);
        expect(result.current.open).toBe(false);
        expect(result.current.warnings).toEqual([]);
    });

    it("resolves null and commits nothing when cancelled", async () => {
        const { result } = renderHook(() => useDryRunConfirm<string>());
        const commit = jest.fn<Promise<string>, []>(async () => "saved");

        let outcome: Promise<string | null> = Promise.resolve("unset");
        await act(async () => {
            outcome = result.current.run(previewOf([WARNING]), commit);
        });
        await act(async () => {
            result.current.cancel();
        });

        await expect(outcome).resolves.toBeNull();
        expect(commit).not.toHaveBeenCalled();
        expect(result.current.open).toBe(false);
        expect(result.current.error).toBeNull();
    });

    it("surfaces a failed preview as the error and never commits", async () => {
        const { result } = renderHook(() => useDryRunConfirm<string>());
        const commit = jest.fn<Promise<string>, []>(async () => "saved");
        const preview = jest.fn<Promise<{ warnings: WarningTO[] }>, []>(async () => {
            throw new MenuAdminApiError(422, "INVALID", "Check the rule");
        });

        let answer: string | null = "unset";
        await act(async () => {
            answer = await result.current.run(preview, commit);
        });

        expect(answer).toBeNull();
        expect(result.current.error).toBe("Check the rule");
        expect(result.current.open).toBe(false);
        expect(commit).not.toHaveBeenCalled();
    });

    it("surfaces a failed commit as the error and resolves null", async () => {
        const { result } = renderHook(() => useDryRunConfirm<string>());
        const commit = jest.fn<Promise<string>, []>(async () => {
            throw new MenuAdminApiError(409, "NAME_TAKEN", "That name is taken");
        });

        let answer: string | null = "unset";
        await act(async () => {
            answer = await result.current.run(previewOf([]), commit);
        });

        expect(answer).toBeNull();
        expect(result.current.error).toBe("That name is taken");
        expect(result.current.busy).toBe(false);
    });

    it("closes the confirm and shows the refusal when the commit fails after Save anyway", async () => {
        const { result } = renderHook(() => useDryRunConfirm<string>());
        const commit = jest.fn<Promise<string>, []>(async () => {
            throw new MenuAdminApiError(409, "ARCHIVED", "The group is archived");
        });

        let outcome: Promise<string | null> = Promise.resolve("unset");
        await act(async () => {
            outcome = result.current.run(previewOf([WARNING]), commit);
        });
        await act(async () => {
            result.current.confirm();
        });

        await expect(outcome).resolves.toBeNull();
        expect(result.current.open).toBe(false);
        expect(result.current.error).toBe("The group is archived");
    });

    it("clears the earlier error when a new run starts", async () => {
        const { result } = renderHook(() => useDryRunConfirm<string>());
        const failing = jest.fn<Promise<{ warnings: WarningTO[] }>, []>(async () => {
            throw new Error("boom");
        });
        await act(async () => {
            await result.current.run(failing, async () => "saved");
        });
        expect(result.current.error).toBe("boom");

        await act(async () => {
            await result.current.run(previewOf([]), async () => "saved");
        });

        expect(result.current.error).toBeNull();
    });

    it("ignores a second run while the first is busy", async () => {
        const { result } = renderHook(() => useDryRunConfirm<string>());
        const gate = deferred<{ warnings: WarningTO[] }>();
        const firstCommit = jest.fn<Promise<string>, []>(async () => "first");
        const secondPreview = previewOf([]);

        let first: Promise<string | null> = Promise.resolve(null);
        act(() => {
            first = result.current.run(() => gate.promise, firstCommit);
        });
        expect(result.current.busy).toBe(true);
        let second: string | null = "unset";
        await act(async () => {
            second = await result.current.run(secondPreview, async () => "second");
        });
        await act(async () => {
            gate.resolve({ warnings: [] });
            await first;
        });

        expect(second).toBeNull();
        expect(secondPreview).not.toHaveBeenCalled();
        expect(firstCommit).toHaveBeenCalledTimes(1);
    });

    it("ignores a run while a confirm is open", async () => {
        const { result } = renderHook(() => useDryRunConfirm<string>());
        await act(async () => {
            void result.current.run(previewOf([WARNING]), async () => "saved");
        });
        const otherPreview = previewOf([]);

        let answer: string | null = "unset";
        await act(async () => {
            answer = await result.current.run(otherPreview, async () => "other");
        });

        expect(answer).toBeNull();
        expect(otherPreview).not.toHaveBeenCalled();
    });

    it("sets nothing after unmount and resolves a waiting run with null", async () => {
        const { result, unmount } = renderHook(() => useDryRunConfirm<string>());
        const errors = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const gate = deferred<{ warnings: WarningTO[] }>();
        const commit = jest.fn<Promise<string>, []>(async () => "saved");

        let outcome: Promise<string | null> = Promise.resolve("unset");
        act(() => {
            outcome = result.current.run(() => gate.promise, commit);
        });
        unmount();
        await act(async () => {
            gate.resolve({ warnings: [WARNING] });
            await outcome;
        });

        await expect(outcome).resolves.toBeNull();
        expect(commit).not.toHaveBeenCalled();
        expect(errors).not.toHaveBeenCalled();
        errors.mockRestore();
    });

    it("resolves a run that waits on a confirm with null when the sheet is unmounted", async () => {
        const { result, unmount } = renderHook(() => useDryRunConfirm<string>());
        let outcome: Promise<string | null> = Promise.resolve("unset");
        await act(async () => {
            outcome = result.current.run(previewOf([WARNING]), async () => "saved");
        });

        unmount();

        await expect(outcome).resolves.toBeNull();
    });
});
