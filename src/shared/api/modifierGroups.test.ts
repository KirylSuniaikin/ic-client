import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { authFetch, BASE_URL } from "./client";
import {
    archiveModifierGroup,
    archiveModifierOption,
    createModifierGroup,
    createModifierOption,
    fetchItemModifiers,
    fetchModifierGroup,
    fetchModifierGroups,
    fetchModifierTargets,
    previewItemModifiersUpdate,
    previewModifierGroupArchive,
    previewModifierGroupUpdate,
    previewModifierOptionArchive,
    previewModifierOptionUpdate,
    reorderModifierGroups,
    reorderModifierOptions,
    restoreModifierGroup,
    restoreModifierOption,
    translateToArabic,
    updateItemModifiers,
    updateModifierGroup,
    updateModifierOption,
    uploadModifierPhoto,
} from "./modifierGroups";
import { MenuAdminApiError, hasErrorCode } from "../../domains/management/menu-editor/types";
import type {
    ItemModifiersRequest,
    ModifierGroupRequest,
    ModifierOptionRequest,
} from "../../domains/management/menu-editor/modifierGroupTypes";
import {
    makeDryRun,
    makeItemModifiers,
    makeItemsUnorderableWarning,
    makeModifierGroup,
    makeModifierGroupSummary,
    makeModifierOption,
    makeModifierTargets,
} from "../../domains/management/menu-editor/modifierGroupFixtures.testutil";

// Uses the manual mock at __mocks__/client.ts, like menuAdmin.test.ts and staffModifiers.test.ts.
jest.mock("./client");

const mockAuthFetch = jest.mocked(authFetch);
const BASE = `${BASE_URL}/modifier-groups`;

const GROUP_REQUEST: ModifierGroupRequest = {
    name: "Sauces",
    nameAr: null,
    kind: "CHOICE",
    min: 0,
    max: null,
    maxPerOption: 1,
    pricing: "ONE_PRICE",
    soldOnOurs: true,
    soldOnKeeta: true,
    enabled: true,
    attachments: [{ target: "CATEGORY", categoryId: 1, itemGroupId: null, sizes: null }],
};
const OPTION_REQUEST: ModifierOptionRequest = {
    name: "Ranch",
    nameAr: null,
    photoId: null,
    clearPhoto: false,
    isNew: false,
    prices: [{ size: null, price: 0.5, keetaPrice: null, offered: true }],
    isDefault: false,
    recipe: [],
};
const ITEM_REQUEST: ItemModifiersRequest = { overrides: [], itemGroupIds: [60] };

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

function contentType(): string | null {
    return new Headers(calledInit().headers).get("Content-Type");
}

async function caught(promise: Promise<unknown>): Promise<unknown> {
    try {
        await promise;
    } catch (error) {
        return error;
    }
    throw new Error("expected the call to reject");
}

describe("modifier group endpoints", () => {
    const group = makeModifierGroup();
    const summaries = [makeModifierGroupSummary()];
    const option = makeModifierOption();
    const dryRun = makeDryRun([makeItemsUnorderableWarning(["Pepperoni"])]);
    const item = makeItemModifiers();

    it.each([
        { label: "fetchModifierGroups(false)", run: () => fetchModifierGroups(false), url: `${BASE}/groups?includeArchived=false`, method: "GET", answer: summaries },
        { label: "fetchModifierGroups(true)", run: () => fetchModifierGroups(true), url: `${BASE}/groups?includeArchived=true`, method: "GET", answer: summaries },
        { label: "fetchModifierGroup", run: () => fetchModifierGroup(60), url: `${BASE}/groups/60`, method: "GET", answer: group },
        { label: "createModifierGroup", run: () => createModifierGroup(GROUP_REQUEST), url: `${BASE}/groups`, method: "POST", body: GROUP_REQUEST, answer: group },
        { label: "updateModifierGroup", run: () => updateModifierGroup(60, GROUP_REQUEST), url: `${BASE}/groups/60`, method: "PUT", body: GROUP_REQUEST, answer: group },
        { label: "previewModifierGroupUpdate", run: () => previewModifierGroupUpdate(60, GROUP_REQUEST), url: `${BASE}/groups/60?dryRun=true`, method: "PUT", body: GROUP_REQUEST, answer: dryRun },
        { label: "archiveModifierGroup", run: () => archiveModifierGroup(60), url: `${BASE}/groups/60/archive`, method: "POST", answer: group },
        { label: "previewModifierGroupArchive", run: () => previewModifierGroupArchive(60), url: `${BASE}/groups/60/archive?dryRun=true`, method: "POST", answer: dryRun },
        { label: "restoreModifierGroup", run: () => restoreModifierGroup(60), url: `${BASE}/groups/60/restore`, method: "POST", answer: group },
        { label: "reorderModifierGroups", run: () => reorderModifierGroups([2, 1]), url: `${BASE}/groups/order`, method: "PUT", body: { ids: [2, 1] }, answer: summaries },
        { label: "createModifierOption", run: () => createModifierOption(60, OPTION_REQUEST), url: `${BASE}/groups/60/options`, method: "POST", body: OPTION_REQUEST, answer: option },
        { label: "updateModifierOption", run: () => updateModifierOption(600, OPTION_REQUEST), url: `${BASE}/options/600`, method: "PUT", body: OPTION_REQUEST, answer: option },
        { label: "previewModifierOptionUpdate", run: () => previewModifierOptionUpdate(600, OPTION_REQUEST), url: `${BASE}/options/600?dryRun=true`, method: "PUT", body: OPTION_REQUEST, answer: dryRun },
        { label: "archiveModifierOption", run: () => archiveModifierOption(600), url: `${BASE}/options/600/archive`, method: "POST", answer: option },
        { label: "previewModifierOptionArchive", run: () => previewModifierOptionArchive(600), url: `${BASE}/options/600/archive?dryRun=true`, method: "POST", answer: dryRun },
        { label: "restoreModifierOption", run: () => restoreModifierOption(600), url: `${BASE}/options/600/restore`, method: "POST", answer: option },
        { label: "reorderModifierOptions", run: () => reorderModifierOptions(60, [3, 1, 2]), url: `${BASE}/groups/60/options/order`, method: "PUT", body: { ids: [3, 1, 2] }, answer: [option] },
        { label: "fetchItemModifiers without a branch", run: () => fetchItemModifiers(10), url: `${BASE}/items/10`, method: "GET", answer: item },
        { label: "fetchItemModifiers with a branch", run: () => fetchItemModifiers(10, "branch a/1"), url: `${BASE}/items/10?branchId=branch%20a%2F1`, method: "GET", answer: item },
        { label: "updateItemModifiers", run: () => updateItemModifiers(10, ITEM_REQUEST), url: `${BASE}/items/10`, method: "PUT", body: ITEM_REQUEST, answer: item },
        { label: "previewItemModifiersUpdate", run: () => previewItemModifiersUpdate(10, ITEM_REQUEST), url: `${BASE}/items/10?dryRun=true`, method: "PUT", body: ITEM_REQUEST, answer: dryRun },
        { label: "fetchModifierTargets", run: () => fetchModifierTargets(), url: `${BASE}/targets`, method: "GET", answer: makeModifierTargets() },
    ])("$label sends $method $url and returns the body", async ({ run, url, method, body, answer }) => {
        mockAuthFetch.mockResolvedValue(json(answer));

        await expect(run()).resolves.toEqual(answer);

        expect(calledUrl()).toBe(url);
        expect(calledInit().method).toBe(method);
        expect(sentBody()).toEqual(body);
        expect(contentType()).toBe(body === undefined ? null : "application/json");
    });

    it("uploads a photo as multipart with a file part and no Content-Type header", async () => {
        const photo = { id: 5, url: "https://cdn/x.png", contentType: "image/png", sizeBytes: 3 };
        mockAuthFetch.mockResolvedValue(json(photo, 201));
        const file = new File(["abc"], "x.png", { type: "image/png" });

        await expect(uploadModifierPhoto(file, false)).resolves.toEqual(photo);

        expect(calledUrl()).toBe(`${BASE}/photos`);
        expect(calledInit().method).toBe("POST");
        const body = calledInit().body;
        expect(body).toBeInstanceOf(FormData);
        expect(body instanceof FormData && body.get("file")).toBeInstanceOf(File);
        expect(contentType()).toBeNull();
    });

    it("translates and returns the translations array, not the wrapper", async () => {
        mockAuthFetch.mockResolvedValue(json({ translations: ["صلصات"] }));

        await expect(translateToArabic(["Sauces"])).resolves.toEqual(["صلصات"]);

        expect(calledUrl()).toBe(`${BASE}/translate`);
        expect(calledInit().method).toBe("POST");
        expect(sentBody()).toEqual({ texts: ["Sauces"] });
        expect(contentType()).toBe("application/json");
    });
});

describe("modifier group refusals", () => {
    it.each([
        { label: "an unknown id", run: () => fetchModifierGroup(9), status: 404, code: null, message: "Modifier group 9 was not found" },
        { label: "a taken name", run: () => createModifierGroup(GROUP_REQUEST), status: 409, code: "NAME_TAKEN", message: "A group named 'Sauces' already exists" },
        { label: "a reorder of a list out of date", run: () => reorderModifierGroups([1]), status: 409, code: "STALE_LIST", message: "The list is out of date; reload and try again" },
        { label: "a locked write", run: () => archiveModifierGroup(1), status: 409, code: "BUILT_IN", message: "'Dough' is built in and cannot be archived" },
        { label: "an archived group", run: () => updateModifierGroup(60, GROUP_REQUEST), status: 409, code: "ARCHIVED", message: "'Sauces' is archived" },
        { label: "an invalid group", run: () => createModifierGroup(GROUP_REQUEST), status: 422, code: "INVALID", message: "Product-pick groups come with combos" },
        { label: "a failed translation", run: () => translateToArabic(["Sauces"]), status: 502, code: "TRANSLATE_FAILED", message: "The translation service did not answer. Type the Arabic name by hand." },
    ])("throws $label as a MenuAdminApiError with its status, code and message", async ({ run, status, code, message }) => {
        mockAuthFetch.mockResolvedValue(json(code === null ? { message } : { message, code }, status));

        const error = await caught(run());

        expect(error).toBeInstanceOf(MenuAdminApiError);
        expect(error).toMatchObject({ status, code, message });
        if (code === "NAME_TAKEN" || code === "STALE_LIST" || code === "BUILT_IN" || code === "ARCHIVED" || code === "INVALID" || code === "TRANSLATE_FAILED") {
            expect(hasErrorCode(error, code)).toBe(true);
        }
    });

    it("names the status when a refusal has no message", async () => {
        mockAuthFetch.mockResolvedValue(new Response("<html>bad gateway</html>", { status: 502 }));

        const error = await caught(translateToArabic(["Sauces"]));

        expect(error).toMatchObject({ name: "MenuAdminApiError", status: 502, code: null, message: "Request failed (HTTP 502)" });
    });

    it("throws a MenuAdminApiError when a success answer cannot be read", async () => {
        mockAuthFetch.mockResolvedValue(new Response("<html>ok</html>", { status: 200 }));

        const error = await caught(fetchModifierGroups(false));

        expect(error).toBeInstanceOf(MenuAdminApiError);
        expect(error).toMatchObject({ status: 200, message: "Request failed (HTTP 200)" });
    });
});
