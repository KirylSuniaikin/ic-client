import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import {
    archiveModifierGroup,
    createModifierGroup,
    fetchModifierGroup,
    previewModifierGroupArchive,
    previewModifierGroupUpdate,
    reorderModifierOptions,
    restoreModifierGroup,
    updateModifierGroup,
} from "../../../../shared/api/modifierGroups";
import { MenuNoticeContext } from "../context/MenuNoticeContext";
import type { MenuNotice } from "../context/MenuNoticeContext";
import {
    CONVERTED_GROUPS,
    makeDryRun,
    makeItemsUnorderableWarning,
    makeModifierGroup,
    makeModifierOption,
    makeModifierTargets,
} from "../modifierGroupFixtures.testutil";
import type { ModifierGroupSummaryTO } from "../modifierGroupTypes";
import { MenuAdminApiError } from "../types";
import { useModifierGroupForm } from "./useModifierGroupForm";

jest.mock("../../../../shared/api/modifierGroups");

const mockFetch = jest.mocked(fetchModifierGroup);
const mockCreate = jest.mocked(createModifierGroup);
const mockUpdate = jest.mocked(updateModifierGroup);
const mockPreview = jest.mocked(previewModifierGroupUpdate);
const mockArchive = jest.mocked(archiveModifierGroup);
const mockPreviewArchive = jest.mocked(previewModifierGroupArchive);
const mockRestore = jest.mocked(restoreModifierGroup);
const mockReorder = jest.mocked(reorderModifierOptions);

const RANCH = makeModifierOption({ id: 601, name: "Ranch", position: 10 });
const BBQ = makeModifierOption({ id: 602, name: "BBQ", position: 20 });
const OLD = makeModifierOption({ id: 609, name: "Old", position: 30, archived: true });
const STORED = makeModifierGroup({ id: 60, name: "Sauces", options: [BBQ, OLD, RANCH] });

function setup(groupId: number | null, targets = makeModifierTargets()) {
    const onDone = jest.fn<void, []>();
    const patch = jest.fn<void, [ModifierGroupSummaryTO]>();
    const notices: MenuNotice[] = [];
    const wrapper = ({ children }: { children: React.ReactNode }): React.JSX.Element =>
        React.createElement(MenuNoticeContext.Provider, { value: (notice: MenuNotice): void => void notices.push(notice) }, children);
    const view = renderHook(() => useModifierGroupForm({ groupId, list: { patch }, targets, onDone }), { wrapper });
    return { ...view, onDone, patch, notices };
}

beforeEach(() => {
    mockFetch.mockResolvedValue(STORED);
});

describe("useModifierGroupForm: reading", () => {
    it("starts a new group ready, with the defaults and no read", () => {
        const { result } = setup(null);

        expect(result.current.status).toBe("ready");
        expect(result.current.creating).toBe(true);
        expect(result.current.draft.required).toBe(false);
        expect(mockFetch).not.toHaveBeenCalled();
    });

    it("reads an existing group, fills the draft, and lists live options before archived ones", async () => {
        const { result } = setup(60);
        expect(result.current.status).toBe("loading");

        await waitFor(() => expect(result.current.status).toBe("ready"));

        expect(mockFetch).toHaveBeenCalledWith(60);
        expect(result.current.draft.name).toBe("Sauces");
        expect(result.current.options.map(option => option.id)).toEqual([601, 602, 609]);
    });

    it("shows the refusal of a failed read, blocks Save, and a retry reads again", async () => {
        mockFetch.mockRejectedValueOnce(new MenuAdminApiError(404, null, "Group not found"));
        const { result } = setup(60);

        await waitFor(() => expect(result.current.status).toBe("error"));
        expect(result.current.loadError).toBe("Group not found");
        await act(async () => {
            await result.current.submit();
        });
        expect(mockPreview).not.toHaveBeenCalled();

        act(() => result.current.reloadGroup());
        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(result.current.loadError).toBeNull();
    });

    it("turns on the size toggles of a category that applies to every size once the targets are read", async () => {
        mockFetch.mockResolvedValue(makeModifierGroup({ id: 60, attachments: [{ target: "CATEGORY", categoryId: 1, itemGroupId: null, name: "Pizzas", sizes: null }] }));
        const { result } = setup(60);

        await waitFor(() => expect(result.current.draft.attachments[0]?.categorySizes).toBe("SML"));
        expect(result.current.draft.attachments[0].sizes).toEqual(["S", "M", "L"]);
    });
});

describe("useModifierGroupForm: creating", () => {
    it("creates with kind CHOICE, patches the list, notifies and closes", async () => {
        const created = makeModifierGroup({ id: 70, name: "Toppings", warnings: [makeItemsUnorderableWarning(["Pepperoni"])] });
        mockCreate.mockResolvedValue(created);
        const { result, patch, onDone, notices } = setup(null);

        act(() => result.current.setText("name", " Toppings "));
        await act(async () => {
            await result.current.submit();
        });

        expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ name: "Toppings", kind: "CHOICE", min: 0, max: null, maxPerOption: 1, pricing: "ONE_PRICE" }));
        expect(mockPreview).not.toHaveBeenCalled();
        const [patched] = patch.mock.calls[0];
        expect(patched.id).toBe(70);
        expect(Object.keys(patched)).not.toContain("options");
        expect(Object.keys(patched)).not.toContain("warnings");
        expect(notices).toEqual([{ kind: "created", name: "Toppings", warnings: ["These items can no longer be ordered: Pepperoni"] }]);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("sends nothing while the name is blank, and shows the error only after the first Save", async () => {
        const { result } = setup(null);
        expect(result.current.attempted).toBe(false);

        await act(async () => {
            await result.current.submit();
        });

        expect(mockCreate).not.toHaveBeenCalled();
        expect(result.current.attempted).toBe(true);
        expect(result.current.errors.name).toBe("required");
    });

    it("maps a picked category with sizes and drops the sizes when all three stay on", async () => {
        mockCreate.mockResolvedValue(makeModifierGroup({ id: 70 }));
        const { result } = setup(null);

        act(() => result.current.setText("name", "Toppings"));
        act(() => result.current.addCategory(1));
        act(() => result.current.toggleSize(0, "M"));
        await act(async () => {
            await result.current.submit();
        });

        expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ attachments: [{ target: "CATEGORY", categoryId: 1, itemGroupId: null, sizes: ["S", "L"] }] }));
    });

    it.each([
        ["NAME_TAKEN", "nameServerError"],
        ["INVALID", "error"],
        ["BUILT_IN", "error"],
        ["ARCHIVED", "error"],
    ] as const)("keeps the draft and shows a %s refusal in %s", async (code, field) => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(code === "NAME_TAKEN" ? 409 : 422, code, `Server says ${code}`));
        const { result, onDone } = setup(null);

        act(() => result.current.setText("name", "Toppings"));
        await act(async () => {
            await result.current.submit();
        });

        expect(result.current[field]).toBe(`Server says ${code}`);
        expect(result.current.draft.name).toBe("Toppings");
        expect(result.current.submitting).toBe(false);
        expect(onDone).not.toHaveBeenCalled();
    });
});

describe("useModifierGroupForm: updating", () => {
    it("previews first, and saves straight away when the server has no warning", async () => {
        mockPreview.mockResolvedValue(makeDryRun());
        mockUpdate.mockResolvedValue({ ...STORED, name: "Sauces 2" });
        const { result, patch, onDone, notices } = setup(60);
        await waitFor(() => expect(result.current.status).toBe("ready"));

        await act(async () => {
            await result.current.submit();
        });

        expect(mockPreview).toHaveBeenCalledWith(60, expect.objectContaining({ kind: "CHOICE" }));
        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(result.current.warnConfirm.open).toBe(false);
        expect(patch).toHaveBeenCalledTimes(1);
        expect(notices).toEqual([{ kind: "saved", name: "Sauces 2", warnings: [] }]);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("sends the stored kind back on a locked group", async () => {
        mockFetch.mockResolvedValue({ ...CONVERTED_GROUPS[0], options: [], warnings: [] });
        mockPreview.mockResolvedValue(makeDryRun());
        mockUpdate.mockResolvedValue({ ...CONVERTED_GROUPS[0], options: [], warnings: [] });
        const { result } = setup(1);
        await waitFor(() => expect(result.current.status).toBe("ready"));

        await act(async () => {
            await result.current.submit();
        });

        expect(mockUpdate).toHaveBeenCalledWith(1, expect.objectContaining({ kind: "SYSTEM", min: 1, max: 1 }));
    });

    it("waits at a warning, writes nothing on Go back, and keeps the draft", async () => {
        mockPreview.mockResolvedValue(makeDryRun([makeItemsUnorderableWarning(["Pepperoni"])]));
        const { result, onDone } = setup(60);
        await waitFor(() => expect(result.current.status).toBe("ready"));
        act(() => result.current.setText("name", "Renamed"));

        let finished: Promise<void> = Promise.resolve();
        await act(async () => {
            finished = result.current.submit();
        });
        await waitFor(() => expect(result.current.warnConfirm.open).toBe(true));
        expect(result.current.warnConfirm.warnings[0].message).toBe("These items can no longer be ordered: Pepperoni");
        expect(mockUpdate).not.toHaveBeenCalled();

        act(() => result.current.warnConfirm.cancel());
        await act(async () => {
            await finished;
        });

        expect(mockUpdate).not.toHaveBeenCalled();
        expect(result.current.draft.name).toBe("Renamed");
        expect(result.current.submitting).toBe(false);
        expect(onDone).not.toHaveBeenCalled();
    });

    it("writes only after Save anyway", async () => {
        mockPreview.mockResolvedValue(makeDryRun([makeItemsUnorderableWarning(["Pepperoni"])]));
        mockUpdate.mockResolvedValue(STORED);
        const { result, onDone } = setup(60);
        await waitFor(() => expect(result.current.status).toBe("ready"));

        let finished: Promise<void> = Promise.resolve();
        await act(async () => {
            finished = result.current.submit();
        });
        await waitFor(() => expect(result.current.warnConfirm.open).toBe(true));
        act(() => result.current.warnConfirm.confirm());
        await act(async () => {
            await finished;
        });

        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("never writes when the dry run itself is refused, and shows the refusal", async () => {
        mockPreview.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "Max below min"));
        const { result } = setup(60);
        await waitFor(() => expect(result.current.status).toBe("ready"));

        await act(async () => {
            await result.current.submit();
        });

        expect(mockUpdate).not.toHaveBeenCalled();
        expect(result.current.error).toBe("Max below min");
    });

    it("puts a taken name on the name field, from the preview or the write", async () => {
        mockPreview.mockResolvedValue(makeDryRun());
        mockUpdate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "A group called that exists"));
        const { result } = setup(60);
        await waitFor(() => expect(result.current.status).toBe("ready"));

        await act(async () => {
            await result.current.submit();
        });

        expect(result.current.nameServerError).toBe("A group called that exists");
        expect(result.current.error).toBeNull();
        act(() => result.current.setText("name", "Other"));
        expect(result.current.nameServerError).toBeNull();
    });

    it("does not save an archived group", async () => {
        mockFetch.mockResolvedValue({ ...STORED, archived: true });
        const { result } = setup(60);
        await waitFor(() => expect(result.current.readOnly).toBe(true));

        await act(async () => {
            await result.current.submit();
        });

        expect(mockPreview).not.toHaveBeenCalled();
    });
});

describe("useModifierGroupForm: archive and restore", () => {
    it("dry-runs the archive, keeps the warning sentences, and archives on confirm", async () => {
        mockPreviewArchive.mockResolvedValue(makeDryRun([makeItemsUnorderableWarning(["Pepperoni"])]));
        mockArchive.mockResolvedValue({ ...STORED, archived: true });
        const { result, patch, onDone, notices } = setup(60);
        await waitFor(() => expect(result.current.status).toBe("ready"));

        await act(async () => {
            await result.current.askArchive();
        });
        expect(result.current.confirming).toBe("archive");
        expect(result.current.archiveWarnings).toEqual(["These items can no longer be ordered: Pepperoni"]);
        expect(mockArchive).not.toHaveBeenCalled();

        await act(async () => {
            await result.current.confirmAction();
        });

        expect(mockArchive).toHaveBeenCalledWith(60);
        expect(patch).toHaveBeenCalledTimes(1);
        expect(notices[0]).toMatchObject({ kind: "archived", name: "Sauces" });
        expect(onDone).toHaveBeenCalledTimes(1);
    });

    it("asks nothing when the archive dry run fails", async () => {
        mockPreviewArchive.mockRejectedValue(new MenuAdminApiError(409, "BUILT_IN", "Built in"));
        const { result } = setup(60);
        await waitFor(() => expect(result.current.status).toBe("ready"));

        await act(async () => {
            await result.current.askArchive();
        });

        expect(result.current.confirming).toBeNull();
        expect(result.current.error).toBe("Built in");
    });

    it("keeps the confirm open with the refusal when the restore hits a taken name", async () => {
        mockFetch.mockResolvedValue({ ...STORED, archived: true });
        mockRestore.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "A live group has that name"));
        const { result, onDone } = setup(60);
        await waitFor(() => expect(result.current.readOnly).toBe(true));

        act(() => result.current.askRestore());
        await act(async () => {
            await result.current.confirmAction();
        });

        expect(result.current.confirming).toBe("restore");
        expect(result.current.actionError).toBe("A live group has that name");
        expect(onDone).not.toHaveBeenCalled();
    });

    it("restores, notifies and closes", async () => {
        mockFetch.mockResolvedValue({ ...STORED, archived: true });
        mockRestore.mockResolvedValue(STORED);
        const { result, notices, onDone } = setup(60);
        await waitFor(() => expect(result.current.readOnly).toBe(true));

        act(() => result.current.askRestore());
        await act(async () => {
            await result.current.confirmAction();
        });

        expect(notices[0]).toMatchObject({ kind: "restored", name: "Sauces" });
        expect(onDone).toHaveBeenCalledTimes(1);
    });
});

describe("useModifierGroupForm: reordering the options", () => {
    it("replaces the live options with the answer and keeps the archived ones", async () => {
        mockReorder.mockResolvedValue([{ ...BBQ, position: 10 }, { ...RANCH, position: 20 }]);
        const { result } = setup(60);
        await waitFor(() => expect(result.current.status).toBe("ready"));

        await act(async () => {
            await result.current.reorderOptions([602, 601]);
        });

        expect(mockReorder).toHaveBeenCalledWith(60, [602, 601]);
        expect(result.current.options.map(option => option.id)).toEqual([602, 601, 609]);
    });

    it("rethrows the refusal, and reads the group again on STALE_LIST", async () => {
        mockReorder.mockRejectedValue(new MenuAdminApiError(409, "STALE_LIST", "The list changed"));
        const { result } = setup(60);
        await waitFor(() => expect(result.current.status).toBe("ready"));

        await act(async () => {
            await expect(result.current.reorderOptions([602, 601])).rejects.toThrow("The list changed");
        });

        await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    });

    it("keeps the draft and the ready status when STALE_LIST re-reads the options", async () => {
        mockReorder.mockRejectedValue(new MenuAdminApiError(409, "STALE_LIST", "The list changed"));
        mockFetch.mockResolvedValueOnce(STORED).mockResolvedValueOnce({ ...STORED, options: [{ ...RANCH, position: 5 }] });
        const { result } = setup(60);
        await waitFor(() => expect(result.current.status).toBe("ready"));
        act(() => result.current.setText("name", "Typed"));

        await act(async () => {
            await expect(result.current.reorderOptions([602, 601])).rejects.toThrow("The list changed");
        });

        expect(result.current.status).toBe("ready");
        expect(result.current.draft.name).toBe("Typed");
        expect(result.current.options.map(option => option.id)).toEqual([601]);
    });

    it("ignores Save while an option reorder is in flight", async () => {
        let finish: (options: typeof STORED.options) => void = () => undefined;
        mockReorder.mockReturnValue(new Promise(resolve => { finish = resolve; }));
        mockPreview.mockResolvedValue({ warnings: [] });
        mockUpdate.mockResolvedValue(STORED);
        const { result } = setup(60);
        await waitFor(() => expect(result.current.status).toBe("ready"));

        let pending: Promise<void> = Promise.resolve();
        act(() => {
            pending = result.current.reorderOptions([602, 601]);
        });
        expect(result.current.reorderPending).toBe(true);
        await act(async () => {
            await result.current.submit();
        });
        expect(mockPreview).not.toHaveBeenCalled();

        await act(async () => {
            finish([RANCH, BBQ]);
            await pending;
        });
        expect(result.current.reorderPending).toBe(false);
    });
});

describe("useModifierGroupForm: adopting an option the option sheet wrote", () => {
    it("adds a new option last and patches the panel's option count", async () => {
        const { result, patch } = setup(60);
        await waitFor(() => expect(result.current.status).toBe("ready"));
        const added = makeModifierOption({ id: 603, name: "Garlic", position: 30 });

        act(() => result.current.adoptOption(added));

        expect(result.current.options.map(option => option.id)).toEqual([601, 602, 603, 609]);
        expect(patch).toHaveBeenCalledWith(expect.objectContaining({ id: 60, optionCount: 3 }));
        expect(result.current.group?.optionCount).toBe(3);
    });

    it("replaces an updated option in place, keeping the unsaved draft", async () => {
        const { result, patch } = setup(60);
        await waitFor(() => expect(result.current.status).toBe("ready"));
        act(() => result.current.setText("name", "Typed"));

        act(() => result.current.adoptOption({ ...RANCH, name: "Ranch 2" }));

        expect(result.current.options.find(option => option.id === 601)?.name).toBe("Ranch 2");
        expect(result.current.draft.name).toBe("Typed");
        expect(patch).toHaveBeenCalledWith(expect.objectContaining({ optionCount: 2 }));
    });

    it("moves an archived option behind the live ones and lowers the count", async () => {
        const { result, patch } = setup(60);
        await waitFor(() => expect(result.current.status).toBe("ready"));

        act(() => result.current.adoptOption({ ...RANCH, archived: true }));

        expect(result.current.options.map(option => option.id)).toEqual([602, 601, 609]);
        expect(patch).toHaveBeenCalledWith(expect.objectContaining({ optionCount: 1 }));
    });
});
