import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { authFetch, BASE_URL } from "./client";
import {
    fetchModifierGroupsFeature,
    fetchStaffAddonAvailability,
    fetchStaffKeetaOptions,
    fetchStaffOptionGroups,
    previewStaffOptionAvailability,
    saveStaffAddonAvailability,
    saveStaffOptionAvailability,
    setStaffKeetaOptionEnabled,
} from "./staffModifiers";
import { KeetaApiError } from "../../domains/management/keeta/types";
import { makeStatusChange } from "../../domains/management/keeta/keetaCatalogFixtures.testutil";
import {
    makeStaffAddonResult,
    makeStaffAddons,
    makeStaffKeetaGroups,
    makeStaffOptionGroups,
    makeStaffOptionResult,
} from "../../domains/management/config/modifierAvailabilityFixtures.testutil";

// Uses the manual mock at __mocks__/client.ts, like keeta.test.ts and menuAdmin.test.ts.
jest.mock("./client");

const mockAuthFetch = jest.mocked(authFetch);
const BASE = `${BASE_URL}/modifier-availability`;

beforeEach(() => {
    mockAuthFetch.mockReset();
});

function json(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function calledUrl(): string {
    return mockAuthFetch.mock.calls[0][0];
}

function calledInit(): RequestInit {
    return mockAuthFetch.mock.calls[0][1] ?? {};
}

function sentBody(): unknown {
    const body = calledInit().body;
    return body === undefined ? undefined : JSON.parse(String(body));
}

async function caught(promise: Promise<unknown>): Promise<unknown> {
    try {
        await promise;
    } catch (error) {
        return error;
    }
    throw new Error("expected the call to reject");
}

describe("staff addon availability", () => {
    it("GETs the addons and returns the body", async () => {
        const addons = makeStaffAddons();
        mockAuthFetch.mockResolvedValue(json(addons));

        await expect(fetchStaffAddonAvailability()).resolves.toEqual(addons);

        expect(calledUrl()).toBe(`${BASE}/addons`);
        expect(calledInit().method).toBe("GET");
    });

    it("PUTs the batch as JSON and returns the result", async () => {
        const result = makeStaffAddonResult();
        mockAuthFetch.mockResolvedValue(json(result));
        const request = { extras: [{ groupId: 1, available: false }], drizzles: [{ id: 11, available: true }] };

        await expect(saveStaffAddonAvailability(request)).resolves.toEqual(result);

        expect(calledUrl()).toBe(`${BASE}/addons`);
        expect(calledInit().method).toBe("PUT");
        expect(new Headers(calledInit().headers).get("Content-Type")).toBe("application/json");
        expect(sentBody()).toEqual(request);
    });

    it.each([
        [403, "Forbidden"],
        [404, "The extra 9 was not found"],
        [409, "The extra 'Cheese' is archived"],
        [422, "Send at least one extra or drizzle"],
    ])("throws a %i refusal of the batch with the server's message", async (status, message) => {
        mockAuthFetch.mockResolvedValue(json({ message }, status));

        const error = await caught(saveStaffAddonAvailability({ extras: [], drizzles: [] }));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message, status });
    });

    it("throws a failed read as a KeetaApiError", async () => {
        mockAuthFetch.mockResolvedValue(json({ message: "Access Denied" }, 403));

        const error = await caught(fetchStaffAddonAvailability());

        expect(error).toMatchObject({ message: "Access Denied", status: 403 });
    });
});

describe("staff option availability", () => {
    const request = { branchId: "b 1", allBranches: false, options: [{ optionId: 31, available: false }] };

    it("GETs the option groups of a branch with the id URL-encoded", async () => {
        const groups = makeStaffOptionGroups();
        mockAuthFetch.mockResolvedValue(json(groups));

        await expect(fetchStaffOptionGroups("b 1")).resolves.toEqual(groups);

        expect(calledUrl()).toBe(`${BASE}/options?branchId=b%201`);
        expect(calledInit().method).toBe("GET");
    });

    it.each([
        ["saves", saveStaffOptionAvailability, `${BASE}/options`],
        ["previews", previewStaffOptionAvailability, `${BASE}/options?dryRun=true`],
    ])("%s with a JSON PUT and returns the result", async (_label, call, url) => {
        const result = makeStaffOptionResult();
        mockAuthFetch.mockResolvedValue(json(result));

        await expect(call(request)).resolves.toEqual(result);

        expect(calledUrl()).toBe(url);
        expect(calledInit().method).toBe("PUT");
        expect(new Headers(calledInit().headers).get("Content-Type")).toBe("application/json");
        expect(sentBody()).toEqual(request);
    });

    it.each([
        [404, "The option 9 was not found"],
        [409, "The option 'Cheese' is archived"],
        [422, "Send at least one option"],
    ])("throws a %i refusal as a KeetaApiError carrying message and status", async (status, message) => {
        mockAuthFetch.mockResolvedValue(json({ message }, status));

        const error = await caught(saveStaffOptionAvailability(request));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message, status });
    });

    it("throws a failed read as a KeetaApiError", async () => {
        mockAuthFetch.mockResolvedValue(json({ message: "Forbidden" }, 403));

        const error = await caught(fetchStaffOptionGroups("b"));

        expect(error).toMatchObject({ message: "Forbidden", status: 403 });
    });
});

describe("the modifier groups flag", () => {
    it.each([true, false])("GETs the feature and returns enabled %s", async enabled => {
        mockAuthFetch.mockResolvedValue(json({ enabled }));

        await expect(fetchModifierGroupsFeature()).resolves.toEqual({ enabled });

        expect(calledUrl()).toBe(`${BASE}/feature`);
        expect(calledInit().method).toBe("GET");
    });

    it("throws a 404 from a backend without the endpoint", async () => {
        mockAuthFetch.mockResolvedValue(json({ message: "Not Found" }, 404));

        const error = await caught(fetchModifierGroupsFeature());

        expect(error).toMatchObject({ status: 404 });
    });
});

describe("staff Keeta-only options", () => {
    it("GETs the option groups", async () => {
        const groups = makeStaffKeetaGroups();
        mockAuthFetch.mockResolvedValue(json(groups));

        await expect(fetchStaffKeetaOptions()).resolves.toEqual(groups);

        expect(calledUrl()).toBe(`${BASE}/keeta-options`);
        expect(calledInit().method).toBe("GET");
    });

    it("PUTs { enabled } to the option and returns the 200 body", async () => {
        const change = makeStatusChange({ outcome: "PUSHED", enabled: false });
        mockAuthFetch.mockResolvedValue(json(change));

        await expect(setStaffKeetaOptionEnabled(101, false)).resolves.toEqual(change);

        expect(calledUrl()).toBe(`${BASE}/keeta-options/101`);
        expect(calledInit().method).toBe("PUT");
        expect(new Headers(calledInit().headers).get("Content-Type")).toBe("application/json");
        expect(sentBody()).toEqual({ enabled: false });
    });

    it.each([
        [409, "BUSY" as const],
        [409, "NOT_CONNECTED" as const],
        [502, "FAILED" as const],
    ])("returns the %i outcome body %s instead of throwing", async (status, outcome) => {
        const change = makeStatusChange({ outcome });
        mockAuthFetch.mockResolvedValue(json(change, status));

        await expect(setStaffKeetaOptionEnabled(101, true)).resolves.toEqual(change);
    });

    it.each([
        [400, "enabled is required"],
        [403, "Forbidden"],
        [404, "The option 7 was not found"],
    ])("throws a %i with no outcome as a KeetaApiError carrying the message", async (status, message) => {
        mockAuthFetch.mockResolvedValue(json({ message }, status));

        const error = await caught(setStaffKeetaOptionEnabled(7, true));

        expect(error).toBeInstanceOf(KeetaApiError);
        expect(error).toMatchObject({ message, status });
    });
});
