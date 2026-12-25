import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import type {
    CreateWriteOffRequest, WriteOffMonthsTO, WriteOffPickerTO, WriteOffReportEntriesTO, WriteOffTO,
} from "../../domains/management/writeoffs/types";

// Uses the manual mock at __mocks__/client.ts.
jest.mock("./client");

import { authFetch, PreResponseNetworkError } from "./client";
import { createWriteOffReport, deleteWriteOffReport, createWriteOff, deleteWriteOff, fetchMyWriteOffSummary, fetchWriteOffMonths, fetchWriteOffPicker, fetchWriteOffReportEntries } from "./management";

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

const BRANCH = "2e8c35f7-d75e-4442-b496-cbb929842c10";

describe("fetchWriteOffMonths", () => {
    it("GETs the months of the branch", async () => {
        const body: WriteOffMonthsTO = { months: ["2026-12", "2026-11"] };
        mockAuthFetch.mockResolvedValueOnce(jsonResponse(body, 200));

        const result = await fetchWriteOffMonths(BRANCH);

        const [url, init] = mockAuthFetch.mock.calls[0];
        expect(url).toBe(`http://test-api.com/api/write-offs/months?branchId=${BRANCH}`);
        expect(init?.method).toBe("GET");
        expect(result).toEqual(body);
    });

    it("throws HTTP <status> on failure", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 500 }));

        await expect(fetchWriteOffMonths(BRANCH)).rejects.toThrow("HTTP 500");
    });
});

describe("fetchWriteOffReportEntries", () => {
    const NO_QUERY = { page: 0, size: 30, sort: null, inputers: [], reasons: [], item: "" };

    it("GETs one page of the month with no filter or sort params when none is set", async () => {
        const body: WriteOffReportEntriesTO = {
            reportId: 7, month: "2026-12", from: "2026-12-01", to: "2026-12-31", showMoney: false,
            entries: [makeEntry()], entryCosts: {}, page: 0, size: 30, totalElements: 1, hasMore: false,
            totalCost: null, uncostedLines: 0, inputerOptions: [], reasonOptions: [],
        };
        mockAuthFetch.mockResolvedValueOnce(jsonResponse(body, 200));

        const result = await fetchWriteOffReportEntries(BRANCH, "2026-12", NO_QUERY);

        const [url, init] = mockAuthFetch.mock.calls[0];
        expect(url).toBe(`http://test-api.com/api/write-offs/report/entries?branchId=${BRANCH}&month=2026-12&page=0&size=30`);
        expect(init?.method).toBe("GET");
        expect(result).toEqual(body);
    });

    it("repeats inputers and reasons, never comma-joining a name, and sends sort and trimmed item", async () => {
        mockAuthFetch.mockResolvedValueOnce(jsonResponse({}, 200));

        await fetchWriteOffReportEntries(BRANCH, "2026-12", {
            page: 2, size: 30, sort: { column: "cost", dir: "desc" },
            inputers: ["staff-3", "name-Smith, John"], reasons: ["SPOILAGE", "TESTING"], item: " dough ",
        });

        const params = new URL(String(mockAuthFetch.mock.calls[0][0])).searchParams;
        expect(params.get("page")).toBe("2");
        expect(params.get("sort")).toBe("cost");
        expect(params.get("dir")).toBe("desc");
        expect(params.getAll("inputers")).toEqual(["staff-3", "name-Smith, John"]);
        expect(params.getAll("reasons")).toEqual(["SPOILAGE", "TESTING"]);
        expect(params.get("item")).toBe("dough");
    });

    it("throws HTTP <status> on failure", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 403 }));

        await expect(fetchWriteOffReportEntries(BRANCH, "2026-12", NO_QUERY)).rejects.toThrow("HTTP 403");
    });
});

describe("spoilage reports by id", () => {
    it("reads a report by its id alone, without month or branch", async () => {
        mockAuthFetch.mockResolvedValueOnce(jsonResponse({}, 200));

        await fetchWriteOffReportEntries(BRANCH, 12, { page: 0, size: 30, sort: null, inputers: [], reasons: [], item: "" });

        expect(mockAuthFetch.mock.calls[0][0]).toBe("http://test-api.com/api/write-offs/report/entries?reportId=12&page=0&size=30");
    });

    it("DELETEs a report by id and passes the server's refusal on", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
        await deleteWriteOffReport(12);
        expect(mockAuthFetch.mock.calls[0][0]).toBe("http://test-api.com/api/write-offs/reports/12");
        expect(mockAuthFetch.mock.calls[0][1]?.method).toBe("DELETE");

        mockAuthFetch.mockResolvedValueOnce(jsonResponse({ message: "nope" }, 409));
        await expect(deleteWriteOffReport(12)).rejects.toThrow();
    });

    it("POSTs a new report for the branch, never retried", async () => {
        const card = { reportId: 12, month: "2026-12", title: "dec-26-bh (2)", totalCost: null, entryCount: null };
        mockAuthFetch.mockResolvedValueOnce(jsonResponse(card, 200));

        await expect(createWriteOffReport(BRANCH)).resolves.toEqual(card);

        const [url, init, retry] = mockAuthFetch.mock.calls[0];
        expect(url).toBe("http://test-api.com/api/write-offs/reports");
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({ branchId: BRANCH });
        expect(retry).toBeUndefined();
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

describe("fetchMyWriteOffSummary", () => {
    it("GETs the caller's own summary and returns the JSON", async () => {
        const body = { month: "2026-12", entryCount: 7, totalCost: 4.35, uncostedLines: 0 };
        mockAuthFetch.mockResolvedValueOnce(jsonResponse(body, 200));

        const result = await fetchMyWriteOffSummary();

        const [url, init] = mockAuthFetch.mock.calls[0];
        expect(url).toBe("http://test-api.com/api/write-offs/me/summary");
        expect(init?.method).toBe("GET");
        expect(result).toEqual(body);
    });

    it("throws HTTP 403 on failure", async () => {
        mockAuthFetch.mockResolvedValueOnce(jsonResponse({}, 403));

        await expect(fetchMyWriteOffSummary()).rejects.toThrow("HTTP 403");
    });
});
