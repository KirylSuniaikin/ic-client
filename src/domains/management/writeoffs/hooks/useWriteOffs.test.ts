import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import { renderHook, waitFor } from "@testing-library/react";
import type { CreateWriteOffRequest, WriteOffPickerTO } from "../types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts
jest.mock("../../../../shared/api/management");

import { createWriteOff, deleteWriteOff, fetchWriteOffPicker } from "../../../../shared/api/management";
import { useWriteOffs } from "./useWriteOffs";

const mockFetchPicker = jest.mocked(fetchWriteOffPicker);
const mockCreate = jest.mocked(createWriteOff);
const mockDelete = jest.mocked(deleteWriteOff);

function makePicker(): WriteOffPickerTO {
    return {
        items: [{ itemType: "PRODUCT", itemId: 41, displayName: "Mozzarella", category: null, unit: "GRAMS" }],
        reasons: [{ reason: "SPOILAGE", label: "Spoilage", group: "WASTE" }],
    };
}

const REQUEST: CreateWriteOffRequest = {
    itemType: "PRODUCT",
    itemId: 41,
    quantity: 500,
    reason: "SPOILAGE",
    note: null,
    branchId: "branch-1",
};

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("useWriteOffs", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("should_not_fetch_when_closed", () => {
        renderHook(() => useWriteOffs(false));

        expect(mockFetchPicker).not.toHaveBeenCalled();
    });

    it("should_load_the_picker_when_opened", async () => {
        mockFetchPicker.mockResolvedValue(makePicker());

        const { result } = renderHook(() => useWriteOffs(true));
        await waitFor(() => expect(result.current.picker).toEqual(makePicker()));

        expect(result.current.error).toBeNull();
    });

    it("should_report_a_prefixed_error_when_the_picker_fails", async () => {
        mockFetchPicker.mockRejectedValue(new Error("HTTP 500"));

        const { result } = renderHook(() => useWriteOffs(true));
        await waitFor(() => expect(result.current.error).toBe("Could not load the item list: HTTP 500"));

        expect(result.current.picker).toBeNull();
    });

    it("should_drop_the_picker_when_closed", async () => {
        mockFetchPicker.mockResolvedValue(makePicker());
        const hook = renderHook(({ open }: { open: boolean }) => useWriteOffs(open), { initialProps: { open: true } });
        await waitFor(() => expect(hook.result.current.picker).not.toBeNull());

        hook.rerender({ open: false });

        await waitFor(() => expect(hook.result.current.picker).toBeNull());
    });

    it("should_pass_create_and_remove_through_and_reject_on_failure", async () => {
        mockFetchPicker.mockResolvedValue(makePicker());
        mockCreate.mockRejectedValue(new Error("nope"));
        mockDelete.mockResolvedValue(undefined);
        const { result } = renderHook(() => useWriteOffs(true));

        await expect(result.current.create(REQUEST)).rejects.toThrow("nope");
        await expect(result.current.remove(5)).resolves.toBeUndefined();

        expect(mockCreate).toHaveBeenCalledWith(REQUEST);
        expect(mockDelete).toHaveBeenCalledWith(5);
    });
});
