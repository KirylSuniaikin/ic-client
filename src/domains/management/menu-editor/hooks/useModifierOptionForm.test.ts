import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, renderHook } from "@testing-library/react";
import "../../../../shared/i18n";

import {
    archiveModifierOption,
    createModifierOption,
    previewModifierOptionArchive,
    previewModifierOptionUpdate,
    restoreModifierOption,
    updateModifierOption,
    uploadModifierPhoto,
} from "../../../../shared/api/modifierGroups";
import { MenuNoticeContext } from "../context/MenuNoticeContext";
import type { MenuNotice } from "../context/MenuNoticeContext";
import { makeDryRun, makeItemsUnorderableWarning, makeModifierOption, onePrice } from "../modifierGroupFixtures.testutil";
import type { ModifierOptionTO } from "../modifierGroupTypes";
import { MenuAdminApiError } from "../types";
import type { OptionGroupContext } from "../utils/modifierOptionDraft";
import { useModifierOptionForm } from "./useModifierOptionForm";

jest.mock("../../../../shared/api/modifierGroups");

const mockCreate = jest.mocked(createModifierOption);
const mockUpdate = jest.mocked(updateModifierOption);
const mockPreview = jest.mocked(previewModifierOptionUpdate);
const mockArchive = jest.mocked(archiveModifierOption);
const mockPreviewArchive = jest.mocked(previewModifierOptionArchive);
const mockRestore = jest.mocked(restoreModifierOption);
const mockUpload = jest.mocked(uploadModifierPhoto);

const CONTEXT: OptionGroupContext = {
    pricing: "ONE_PRICE",
    max: null,
    otherDefaults: 0,
    locked: { options: false, rule: false, pricing: true, archive: false },
    kind: "CHOICE",
};
const RANCH = makeModifierOption({
    id: 601,
    name: "Ranch",
    recipe: [{ componentId: 7, componentName: "Cheese", unit: "GRAMS", amounts: [{ size: null, amount: 12.5 }] }],
});

function setup(option: ModifierOptionTO | null, context: OptionGroupContext = CONTEXT) {
    const onDone = jest.fn<void, []>();
    const onSaved = jest.fn<void, [ModifierOptionTO]>();
    const notices: MenuNotice[] = [];
    const wrapper = ({ children }: { children: React.ReactNode }): React.JSX.Element =>
        React.createElement(MenuNoticeContext.Provider, { value: (notice: MenuNotice): void => void notices.push(notice) }, children);
    const view = renderHook(() => useModifierOptionForm({ groupId: 60, option, context, onSaved, onDone }), { wrapper });
    return { ...view, onDone, onSaved, notices };
}

async function submit(result: { current: { submit: () => Promise<void> } }): Promise<void> {
    await act(async () => {
        await result.current.submit();
    });
}

beforeEach(() => {
    mockPreview.mockResolvedValue(makeDryRun());
});

describe("useModifierOptionForm: a new option", () => {
    it("starts empty with the pricing mode's defaults", () => {
        const { result } = setup(null, { ...CONTEXT, pricing: "PER_SIZE" });

        expect(result.current.creating).toBe(true);
        expect(result.current.draft.prices.map(row => [row.size, row.offered])).toEqual([["S", true], ["M", true], ["L", true]]);
    });

    it("sends nothing while the draft has errors, and shows 'required' only after the first Save", async () => {
        const { result } = setup(null);
        expect(result.current.errors.name).toBe("required");
        expect(result.current.attempted).toBe(false);

        await submit(result);

        expect(mockCreate).not.toHaveBeenCalled();
        expect(result.current.attempted).toBe(true);
    });

    it("creates in the group with no dry run, hands the answer over, notifies and closes", async () => {
        const created = makeModifierOption({ id: 650, name: "Pesto" });
        mockCreate.mockResolvedValue(created);
        const { result, onDone, onSaved, notices } = setup(null);
        act(() => {
            result.current.setText("name", "  Pesto ");
            result.current.setPriceField(null, "price", "0,5");
        });

        await submit(result);

        expect(mockPreview).not.toHaveBeenCalled();
        expect(mockCreate).toHaveBeenCalledWith(60, expect.objectContaining({ name: "Pesto", prices: [{ size: null, price: 0.5, keetaPrice: null, offered: true }] }));
        expect(onSaved).toHaveBeenCalledWith(created);
        expect(notices).toEqual([{ kind: "created", name: "Pesto", warnings: [] }]);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("puts a taken name on the name field and keeps the sheet open", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "An option named 'Ranch' already exists"));
        const { result, onDone } = setup(null);
        act(() => {
            result.current.setText("name", "Ranch");
            result.current.setPriceField(null, "price", "1");
        });

        await submit(result);

        expect(result.current.nameServerError).toBe("An option named 'Ranch' already exists");
        expect(result.current.error).toBeNull();
        expect(result.current.submitting).toBe(false);
        expect(onDone).not.toHaveBeenCalled();
    });

    it.each([
        ["ARCHIVED", 409],
        ["BUILT_IN", 409],
        ["INVALID", 422],
    ] as const)("shows a %s refusal on the form and keeps the draft", async (code, status) => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(status, code, `refused: ${code}`));
        const { result, onDone } = setup(null);
        act(() => {
            result.current.setText("name", "Pesto");
            result.current.setPriceField(null, "price", "1");
        });

        await submit(result);

        expect(result.current.error).toBe(`refused: ${code}`);
        expect(result.current.nameServerError).toBeNull();
        expect(result.current.draft.name).toBe("Pesto");
        expect(onDone).not.toHaveBeenCalled();
    });

    it("clears a stale name refusal when the name changes", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "taken"));
        const { result } = setup(null);
        act(() => {
            result.current.setText("name", "Ranch");
            result.current.setPriceField(null, "price", "1");
        });
        await submit(result);

        act(() => result.current.setText("name", "Ranch 2"));

        expect(result.current.nameServerError).toBeNull();
    });
});

describe("useModifierOptionForm: editing", () => {
    it("fills the draft from the option", () => {
        const { result } = setup(RANCH);

        expect(result.current.creating).toBe(false);
        expect(result.current.draft.name).toBe("Ranch");
        expect(result.current.draft.prices[0]).toMatchObject({ price: "0.5", keetaPrice: "0.5", storedKeetaPrice: 0.5 });
    });

    it("dry-runs, then writes with no confirm when the server has no warning, sending the stored recipe back", async () => {
        const saved = { ...RANCH, name: "Ranch 2" };
        mockUpdate.mockResolvedValue(saved);
        const { result, onDone, onSaved, notices } = setup(RANCH);
        act(() => result.current.setText("name", "Ranch 2"));

        await submit(result);

        expect(mockPreview).toHaveBeenCalledWith(601, expect.objectContaining({ name: "Ranch 2" }));
        expect(mockUpdate).toHaveBeenCalledWith(601, expect.objectContaining({ recipe: [{ componentId: 7, amounts: [{ size: null, amount: 12.5 }] }] }));
        expect(mockPreview.mock.invocationCallOrder[0]).toBeLessThan(mockUpdate.mock.invocationCallOrder[0]);
        expect(result.current.warnConfirm.open).toBe(false);
        expect(onSaved).toHaveBeenCalledWith(saved);
        expect(notices).toEqual([{ kind: "saved", name: "Ranch 2", warnings: [] }]);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("waits at a warning, writes nothing on Go back, and keeps the draft", async () => {
        mockPreview.mockResolvedValue(makeDryRun([makeItemsUnorderableWarning(["Pepperoni"])]));
        const { result, onDone } = setup(RANCH);
        act(() => result.current.setFlag("isNew", true));
        let pending: Promise<void> = Promise.resolve();

        await act(async () => {
            pending = result.current.submit();
        });
        expect(result.current.warnConfirm.open).toBe(true);
        expect(result.current.warnConfirm.warnings[0].message).toBe("These items can no longer be ordered: Pepperoni");
        expect(mockUpdate).not.toHaveBeenCalled();
        await act(async () => {
            result.current.warnConfirm.cancel();
            await pending;
        });

        expect(mockUpdate).not.toHaveBeenCalled();
        expect(onDone).not.toHaveBeenCalled();
        expect(result.current.draft.isNew).toBe(true);
        expect(result.current.submitting).toBe(false);
    });

    it("writes only after Save anyway", async () => {
        mockPreview.mockResolvedValue(makeDryRun([makeItemsUnorderableWarning(["Pepperoni"])]));
        mockUpdate.mockResolvedValue(RANCH);
        const { result, onDone, onSaved } = setup(RANCH);
        let pending: Promise<void> = Promise.resolve();

        await act(async () => {
            pending = result.current.submit();
        });
        await act(async () => {
            result.current.warnConfirm.confirm();
            await pending;
        });

        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(onSaved).toHaveBeenCalledWith(RANCH);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("never writes when the dry run itself is refused, and shows the refusal", async () => {
        mockPreview.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "Bad figure"));
        const { result, onDone } = setup(RANCH);

        await submit(result);

        expect(mockUpdate).not.toHaveBeenCalled();
        expect(result.current.error).toBe("Bad figure");
        expect(onDone).not.toHaveBeenCalled();
        expect(result.current.submitting).toBe(false);
    });

    it("puts a taken name from the write on the name field", async () => {
        mockUpdate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "taken"));
        const { result } = setup(RANCH);

        await submit(result);

        expect(result.current.nameServerError).toBe("taken");
        expect(result.current.error).toBeNull();
    });

    it("refuses a Keeta price emptied once it is stored", async () => {
        const { result } = setup(RANCH);
        act(() => result.current.setPriceField(null, "keetaPrice", ""));

        await submit(result);

        expect(result.current.errors.prices[0].keetaPrice).toBe("required");
        expect(mockPreview).not.toHaveBeenCalled();
    });

    it("does not save an archived option", async () => {
        const { result } = setup({ ...RANCH, archived: true });

        await submit(result);

        expect(result.current.readOnly).toBe(true);
        expect(mockPreview).not.toHaveBeenCalled();
    });

    it("sends the stored values of a locked option's locked fields, with only the name changed", async () => {
        const dough = makeModifierOption({ id: 5, name: "Thin", isDefault: false, systemFlag: "THIN", prices: onePrice(0) });
        mockUpdate.mockResolvedValue({ ...dough, name: "Thin crust" });
        const { result } = setup(dough, { ...CONTEXT, kind: "SYSTEM", max: 1, locked: { options: true, rule: true, pricing: true, archive: true } });
        act(() => result.current.setText("name", "Thin crust"));

        await submit(result);

        expect(mockUpdate).toHaveBeenCalledWith(5, expect.objectContaining({ name: "Thin crust", isDefault: false, prices: [{ size: null, price: 0, keetaPrice: null, offered: true }] }));
    });
});

describe("useModifierOptionForm: the photo", () => {
    it("uploads through the modifier-groups route and sends the id with the save", async () => {
        mockUpload.mockResolvedValue({ id: 41, url: "https://x/41.jpg", contentType: "image/jpeg", sizeBytes: 1, width: null, height: null, warnings: [] });
        mockUpdate.mockResolvedValue(RANCH);
        const { result } = setup(RANCH);
        const file = new File(["b"], "a.jpg", { type: "image/jpeg" });

        await act(async () => {
            await result.current.uploadPhoto(file);
        });
        await submit(result);

        expect(mockUpload).toHaveBeenCalledWith(file);
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: 41, clearPhoto: false });
    });

    it("sends clearPhoto when the stored photo is removed", async () => {
        mockUpdate.mockResolvedValue(RANCH);
        const { result } = setup({ ...RANCH, photo: "https://x/stored.jpg", photoId: 3 });
        act(() => result.current.removePhoto());

        await submit(result);

        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: true });
    });

    it("rejects with the refusal and keeps the draft photo as it was", async () => {
        mockUpload.mockRejectedValue(new MenuAdminApiError(409, "PHOTO_HOSTING_OFF", "Photo hosting is not set up"));
        const { result } = setup(RANCH);

        await act(async () => {
            await expect(result.current.uploadPhoto(new File(["b"], "a.jpg"))).rejects.toThrow("Photo hosting is not set up");
        });

        expect(result.current.draft.photo).toEqual({ photoId: null, url: null, clear: false });
    });
});

describe("useModifierOptionForm: archive and restore", () => {
    it("dry-runs the archive, keeps the warning sentences, and archives on confirm", async () => {
        mockPreviewArchive.mockResolvedValue(makeDryRun([makeItemsUnorderableWarning(["Pepperoni"])]));
        const archived = { ...RANCH, archived: true };
        mockArchive.mockResolvedValue(archived);
        const { result, onDone, onSaved, notices } = setup(RANCH);

        await act(async () => {
            await result.current.askArchive();
        });
        expect(result.current.confirming).toBe("archive");
        expect(result.current.archiveWarnings).toEqual(["These items can no longer be ordered: Pepperoni"]);
        expect(mockArchive).not.toHaveBeenCalled();
        await act(async () => {
            await result.current.confirmAction();
        });

        expect(mockArchive).toHaveBeenCalledWith(601);
        expect(onSaved).toHaveBeenCalledWith(archived);
        expect(notices).toEqual([{ kind: "archived", name: "Ranch", warnings: [] }]);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("asks nothing when the archive dry run fails, and shows the refusal", async () => {
        mockPreviewArchive.mockRejectedValue(new MenuAdminApiError(409, "BUILT_IN", "Built-in options cannot be archived"));
        const { result } = setup(RANCH);

        await act(async () => {
            await result.current.askArchive();
        });

        expect(result.current.confirming).toBeNull();
        expect(result.current.error).toBe("Built-in options cannot be archived");
        expect(mockArchive).not.toHaveBeenCalled();
    });

    it("keeps the confirm open with the refusal when the restore hits a taken name", async () => {
        mockRestore.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "An option named 'Ranch' already exists"));
        const { result, onDone } = setup({ ...RANCH, archived: true });

        act(() => result.current.askRestore());
        await act(async () => {
            await result.current.confirmAction();
        });

        expect(result.current.confirming).toBe("restore");
        expect(result.current.actionError).toBe("An option named 'Ranch' already exists");
        expect(result.current.submitting).toBe(false);
        expect(onDone).not.toHaveBeenCalled();
    });

    it("restores without a dry run, notifies and closes", async () => {
        const restored = { ...RANCH, archived: false };
        mockRestore.mockResolvedValue(restored);
        const { result, onDone, onSaved, notices } = setup({ ...RANCH, archived: true });

        act(() => result.current.askRestore());
        await act(async () => {
            await result.current.confirmAction();
        });

        expect(mockPreviewArchive).not.toHaveBeenCalled();
        expect(onSaved).toHaveBeenCalledWith(restored);
        expect(notices).toEqual([{ kind: "restored", name: "Ranch", warnings: [] }]);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("cancels the confirm and clears its refusal", async () => {
        mockRestore.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "taken"));
        const { result } = setup({ ...RANCH, archived: true });
        act(() => result.current.askRestore());
        await act(async () => {
            await result.current.confirmAction();
        });

        act(() => result.current.cancelConfirm());

        expect(result.current.confirming).toBeNull();
        expect(result.current.actionError).toBeNull();
    });
});
