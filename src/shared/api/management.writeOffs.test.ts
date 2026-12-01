import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import type { CreateWriteOffRequest, WriteOffPageTO, WriteOffPickerTO, WriteOffStaffViewTO, WriteOffTO } from "../../domains/management/writeoffs/types";

// Uses the manual mock at __mocks__/client.ts.
jest.mock("./client");

import { authFetch, PreResponseNetworkError } from "./client";
import { createWriteOff, deleteWriteOff, fetchWriteOffPicker, fetchWriteOffs, fetchWriteOffsByStaff } from "./management";

const mockAuthFetch = jest.mocked(authFetch);

function jsonResponse(body: unknown, status: number): Response {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function makeEntry(): WriteOffTO {
    return {
        id: 9,
        itemType: "PRODUCT",
        itemId: 41,
        itemName: "Mozzarella",
        quantity: 500,
        unit: "GRAMS",
        reason: "SPOILAGE",
        reasonLabel: "Spoilage",
        reasonGroup: "WASTE",
        note: null,
        branchId: "2e8c35f7-d75e-4442-b496-cbb929842c10",
        branchName: "Main",
        staffId: 3,
        inputerName: "Ali",
        source: "MANUAL",
        recordedAt: "2026-12-01T13:05:00",
        createdAt: "2026-12-01T13:05:00",
        costMissingReason: null,
        deletable: true,
    };
}

const REQUEST: CreateWriteOffRequest = {
    itemType: "PRODUCT",
    itemId: 41,
    quantity: 500,
    reason: "SPOILAGE",
    note: null,
    branchId: "2e8c35f7-d75e-4442-b496-cbb929842c10",
};

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

beforeEach(() => {
    mockAuthFetch.mockReset();
});

describe("fetchWriteOffPicker", () => {
    it("GETs the picker endpoint and returns the body", async () => {
        const picker: WriteOffPickerTO = { items: [], reasons: [{ reason: "SPOILAGE", label: "Spoilage", group: "WASTE" }] };
        mockAuthFetch.mockResolvedValueOnce(jsonResponse(picker, 200));

        const result = await fetchWriteOffPicker();

        const [url, init] = mockAuthFetch.mock.calls[0];
        expect(url).toBe("http://test-api.com/api/write-offs/picker");
        expect(init?.method).toBe("GET");
        expect(result).toEqual(picker);
    });

    it("throws HTTP <status> on failure", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 500 }));

        await expect(fetchWriteOffPicker()).rejects.toThrow("HTTP 500");
    });
});

describe("fetchWriteOffs", () => {
    it("GETs the list with page and size query params", async () => {
        const page: WriteOffPageTO = { items: [makeEntry()], page: 1, size: 50, totalElements: 51 };
        mockAuthFetch.mockResolvedValueOnce(jsonResponse(page, 200));

        const result = await fetchWriteOffs(1, 50);

        const [url, init] = mockAuthFetch.mock.calls[0];
        expect(url).toBe("http://test-api.com/api/write-offs?page=1&size=50");
        expect(init?.method).toBe("GET");
        expect(result).toEqual(page);
    });

    it("throws HTTP <status> on failure", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 403 }));

        await expect(fetchWriteOffs(0, 50)).rejects.toThrow("HTTP 403");
    });
});

describe("fetchWriteOffsByStaff", () => {
    const BRANCH = "2e8c35f7-d75e-4442-b496-cbb929842c10";

    it("GETs the by-staff view with only the branch when no range is given", async () => {
        const view: WriteOffStaffViewTO = { from: "2026-12-01", to: "2026-12-01", staff: [] };
        mockAuthFetch.mockResolvedValueOnce(jsonResponse(view, 200));

        const result = await fetchWriteOffsByStaff(BRANCH);

        const [url, init] = mockAuthFetch.mock.calls[0];
        expect(url).toBe(`http://test-api.com/api/write-offs/by-staff?branchId=${BRANCH}`);
        expect(init?.method).toBe("GET");
        expect(result).toEqual(view);
    });

    it("sends from and to when a range is given", async () => {
        mockAuthFetch.mockResolvedValueOnce(jsonResponse({ from: "2026-11-01", to: "2026-11-30", staff: [] }, 200));

        await fetchWriteOffsByStaff(BRANCH, { from: "2026-11-01", to: "2026-11-30" });

        const [url] = mockAuthFetch.mock.calls[0];
        expect(url).toBe(`http://test-api.com/api/write-offs/by-staff?branchId=${BRANCH}&from=2026-11-01&to=2026-11-30`);
    });

    it("throws HTTP <status> on failure", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 403 }));

        await expect(fetchWriteOffsByStaff(BRANCH)).rejects.toThrow("HTTP 403");
    });
});

describe("createWriteOff", () => {
    it("POSTs exactly the request body and returns the created entry", async () => {
        mockAuthFetch.mockResolvedValueOnce(jsonResponse(makeEntry(), 200));

        const result = await createWriteOff(REQUEST);

        const [url, init] = mockAuthFetch.mock.calls[0];
        expect(url).toBe("http://test-api.com/api/write-offs");
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual(REQUEST);
        expect(result.id).toBe(9);
    });

    it("passes no retry options, so a failed POST is never re-sent", async () => {
        mockAuthFetch.mockResolvedValueOnce(jsonResponse(makeEntry(), 200));

        await createWriteOff(REQUEST);

        expect(mockAuthFetch.mock.calls[0][2]).toBeUndefined();
        expect(mockAuthFetch).toHaveBeenCalledTimes(1);
    });

    it("surfaces the server's reason on a 400", async () => {
        mockAuthFetch.mockResolvedValueOnce(jsonResponse({ message: "Quantity must be greater than 0" }, 400));

        await expect(createWriteOff(REQUEST)).rejects.toThrow("Quantity must be greater than 0");
    });

    it("says the item no longer exists on a 404", async () => {
        mockAuthFetch.mockResolvedValueOnce(jsonResponse({ message: "Product not found" }, 404));

        await expect(createWriteOff(REQUEST)).rejects.toThrow("it no longer exists — reload the page");
    });

    it("uses the friendly server-problem wording on a 5xx", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 502 }));

        await expect(createWriteOff(REQUEST)).rejects.toThrow("the server had a problem — try again in a minute");
    });

    it("propagates an offline failure unchanged", async () => {
        const offline = new PreResponseNetworkError(new Error("Failed to fetch"));
        mockAuthFetch.mockRejectedValueOnce(offline);

        await expect(createWriteOff(REQUEST)).rejects.toBe(offline);
        expect(mockAuthFetch).toHaveBeenCalledTimes(1);
    });
});

describe("deleteWriteOff", () => {
    it("DELETEs the entry by id and resolves on 204", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));

        await expect(deleteWriteOff(12)).resolves.toBeUndefined();

        const [url, init] = mockAuthFetch.mock.calls[0];
        expect(url).toBe("http://test-api.com/api/write-offs/12");
        expect(init?.method).toBe("DELETE");
    });

    it("says it is a permission problem on a 403 (business day rolled over)", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 403 }));

        await expect(deleteWriteOff(12)).rejects.toThrow("you don't have permission to change this");
    });

    it("says it no longer exists on a 404 (deleted elsewhere)", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 404 }));

        await expect(deleteWriteOff(12)).rejects.toThrow("it no longer exists — reload the page");
    });
});
