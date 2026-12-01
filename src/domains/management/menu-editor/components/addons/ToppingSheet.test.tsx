import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../../../../shared/i18n";

import { ToppingSheet } from "./ToppingSheet";
import { useAddons } from "../../hooks/useAddons";
import {
    archiveTopping,
    createTopping,
    restoreTopping,
    updateTopping,
    uploadMenuPhoto,
} from "../../../../../shared/api/menuAdmin";
import { MenuNoticeProvider } from "../../context/MenuNoticeContext";
import { MenuAdminApiError } from "../../types";
import type { ToppingRequest, ToppingTO } from "../../types";
import { OWN_MENU_PHOTO_PATH } from "../../../../../shared/utils/imageMap";
import { makeMenuPhoto, makeTopping } from "../../menuEditorFixtures.testutil";

jest.mock("../../../../../shared/api/menuAdmin");

const mockCreate = jest.mocked(createTopping);
const mockUpdate = jest.mocked(updateTopping);
const mockArchive = jest.mocked(archiveTopping);
const mockRestore = jest.mocked(restoreTopping);
const mockUpload = jest.mocked(uploadMenuPhoto);

const OWN_PHOTO = `https://api.example.com${OWN_MENU_PHOTO_PATH}12.jpg`;
const LEGACY_LINK = "https://i.postimg.cc/abc123/old-ranch.jpg";

const STORED = makeTopping({
    id: 30,
    name: "Ranch Drizzle",
    nameAr: "صوص رانش",
    photo: null,
    price: 0.3,
    keetaPrice: 0.35,
    available: true,
    position: 1,
});
const ARCHIVED: ToppingTO = { ...STORED, archived: true };

const STORED_REQUEST: ToppingRequest = {
    name: "Ranch Drizzle",
    nameAr: "صوص رانش",
    price: 0.3,
    keetaPrice: 0.35,
    available: true,
    photoId: null,
    clearPhoto: false,
};

function Harness({ topping, onClose }: { topping: ToppingTO | null; onClose: () => void }): React.JSX.Element {
    const addons = useAddons();
    return (
        <MenuNoticeProvider>
            <ToppingSheet open topping={topping} addons={addons} onClose={onClose} />
        </MenuNoticeProvider>
    );
}

function renderSheet(topping: ToppingTO | null = null) {
    const onClose = jest.fn<void, []>();
    render(<Harness topping={topping} onClose={onClose} />);
    return { onClose };
}

function field(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function change(testId: string, value: string): void {
    fireEvent.change(field(testId), { target: { value } });
}

function save(): void {
    fireEvent.click(screen.getByTestId("menu-drizzle-save"));
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

/** The helper text a field points to with aria-describedby (MUI links the two); empty when it has none. */
function helperTextOf(testId: string): string {
    const describedBy = field(testId).getAttribute("aria-describedby");
    if (describedBy === null) return "";
    return screen.getByText(/./, { selector: `[id="${describedBy}"]` }).textContent ?? "";
}

function buttonDisabled(testId: string): boolean {
    return screen.getByTestId(testId).hasAttribute("disabled");
}

function chooseFile(file: File): void {
    fireEvent.change(screen.getByTestId("menu-drizzle-photo-input"), { target: { files: [file] } });
}

function fillNewDrizzle(): void {
    change("menu-drizzle-name", "  Garlic   Drizzle ");
    change("menu-drizzle-price", "0,3");
    change("menu-drizzle-keeta", "0.35");
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

beforeEach(() => {
    mockCreate.mockImplementation(async request => makeTopping({ id: 35, name: request.name, nameAr: request.nameAr, position: 9 }));
    mockUpdate.mockImplementation(async (id, request) => makeTopping({ id, name: request.name, nameAr: request.nameAr }));
    mockArchive.mockImplementation(async id => ({ ...STORED, id, archived: true }));
    mockRestore.mockImplementation(async id => ({ ...STORED, id, archived: false }));
    mockUpload.mockResolvedValue(makeMenuPhoto({ id: 41, url: `https://api.example.com${OWN_MENU_PHOTO_PATH}41.jpg` }));
});

describe("ToppingSheet: a new drizzle", () => {
    it("opens empty and not offered, and says new drizzles start that way (D1)", () => {
        renderSheet();

        expect(textOf("menu-drizzle-sheet")).toContain("Add drizzle");
        expect(field("menu-drizzle-name").value).toBe("");
        expect(field("menu-drizzle-name-ar").value).toBe("");
        expect(field("menu-drizzle-price").value).toBe("");
        expect(field("menu-drizzle-keeta").value).toBe("");
        expect(field("menu-drizzle-offered").checked).toBe(false);
        expect(textOf("menu-drizzle-offered-hint")).toBe("Customers see it only while it is offered.");
    });

    it("has neither Archive nor Restore", () => {
        renderSheet();

        expect(screen.queryByTestId("menu-drizzle-archive")).toBeNull();
        expect(screen.queryByTestId("menu-drizzle-restore")).toBeNull();
    });

    it("offers the switch to assistive technology as Offered to customers", () => {
        renderSheet();

        expect(screen.getByRole("switch", { name: "Offered to customers" })).toBe(field("menu-drizzle-offered"));
    });

    it("types the Arabic name right to left, and has no rename warning at all", () => {
        renderSheet(STORED);

        expect(field("menu-drizzle-name-ar").getAttribute("dir")).toBe("rtl");
        change("menu-drizzle-name", "Ranch Dressing");

        expect(screen.queryByTestId("menu-drizzle-rename-warning")).toBeNull();
        expect(textOf("menu-drizzle-sheet")).not.toContain("Past orders and receipts show the new name.");
    });

    it("sends the exact request: the name cleaned, a comma read as the point, not offered", async () => {
        const { onClose } = renderSheet();
        fillNewDrizzle();
        change("menu-drizzle-name-ar", " ثوم ");

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(mockCreate).toHaveBeenCalledWith({
            name: "Garlic Drizzle",
            nameAr: "ثوم",
            price: 0.3,
            keetaPrice: 0.35,
            available: false,
            photoId: null,
            clearPhoto: false,
        });
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("sends a blank Arabic name as null, and the drizzle as offered when the owner switched it on", async () => {
        const { onClose } = renderSheet();
        fillNewDrizzle();
        fireEvent.click(field("menu-drizzle-offered"));

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockCreate.mock.calls[0][0]).toMatchObject({ nameAr: null, available: true });
    });

    it("sends nothing and says what to fix when Save is pressed on an empty form (D3)", () => {
        const { onClose } = renderSheet();

        save();

        expect(mockCreate).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        expect(textOf("menu-drizzle-fix")).toBe("Fix the highlighted fields first.");
        expect(helperTextOf("menu-drizzle-name")).toBe("Required.");
        expect(helperTextOf("menu-drizzle-price")).toBe("Required.");
        expect(helperTextOf("menu-drizzle-keeta")).toBe("Required.");
        expect(screen.queryByTestId("menu-drizzle-error")).toBeNull();
    });

    it("does not call a field required before Save was pressed, but flags a malformed figure as it is typed", () => {
        renderSheet();

        expect(helperTextOf("menu-drizzle-price")).toBe("");
        change("menu-drizzle-price", "abc");
        change("menu-drizzle-keeta", "-1");

        expect(helperTextOf("menu-drizzle-price")).toBe("Enter a number, such as 3.5.");
        expect(helperTextOf("menu-drizzle-keeta")).toBe("Cannot be below 0.");
        expect(screen.queryByTestId("menu-drizzle-fix")).toBeNull();
    });

    it("refuses a third decimal in both prices as they are typed", () => {
        renderSheet();

        change("menu-drizzle-price", "0.305");
        change("menu-drizzle-keeta", "0.355");

        expect(helperTextOf("menu-drizzle-price")).toBe("Use at most 2 decimals.");
        expect(helperTextOf("menu-drizzle-keeta")).toBe("Use at most 2 decimals.");
    });

    it("refuses a name of more than 255 characters as it is typed", () => {
        renderSheet();

        change("menu-drizzle-name", "x".repeat(256));

        expect(helperTextOf("menu-drizzle-name")).toBe("Use at most 255 characters.");
    });

    it("saves once the errors are fixed", async () => {
        const { onClose } = renderSheet();
        save();
        expect(mockCreate).not.toHaveBeenCalled();

        fillNewDrizzle();
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("menu-drizzle-fix")).toBeNull();
        expect(await screen.findByText(/created$/)).toBeTruthy();
    });
});

describe("ToppingSheet: a stored drizzle", () => {
    it("opens on its stored values, without the new-drizzle hint, and offers Archive", () => {
        renderSheet(STORED);

        expect(textOf("menu-drizzle-sheet")).toContain("Edit drizzle");
        expect(field("menu-drizzle-name").value).toBe("Ranch Drizzle");
        expect(field("menu-drizzle-name-ar").value).toBe("صوص رانش");
        expect(field("menu-drizzle-price").value).toBe("0.3");
        expect(field("menu-drizzle-keeta").value).toBe("0.35");
        expect(field("menu-drizzle-offered").checked).toBe(true);
        expect(screen.queryByTestId("menu-drizzle-offered-hint")).toBeNull();
        expect(screen.getByTestId("menu-drizzle-archive")).toBeTruthy();
        expect(screen.queryByTestId("menu-drizzle-restore")).toBeNull();
    });

    it("sends the whole drizzle when it is saved unchanged", async () => {
        const { onClose } = renderSheet(STORED);

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(mockUpdate).toHaveBeenCalledWith(30, STORED_REQUEST);
        expect(mockCreate).not.toHaveBeenCalled();
        expect(await screen.findByText("Ranch Drizzle saved")).toBeTruthy();
    });

    it("sends an edited price and the switch as changed", async () => {
        const { onClose } = renderSheet(STORED);

        change("menu-drizzle-price", "0,45");
        fireEvent.click(field("menu-drizzle-offered"));
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate).toHaveBeenCalledWith(30, { ...STORED_REQUEST, price: 0.45, available: false });
    });

    it("will not let a stored Keeta price be emptied: the server would read null as leave it", () => {
        renderSheet(STORED);

        change("menu-drizzle-keeta", "");
        save();

        expect(helperTextOf("menu-drizzle-keeta")).toBe("Required.");
        expect(textOf("menu-drizzle-fix")).toBe("Fix the highlighted fields first.");
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("lets a drizzle that never had a Keeta price stay without one, and sends null", async () => {
        const { onClose } = renderSheet({ ...STORED, keetaPrice: null });

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].keetaPrice).toBeNull();
    });

    it("requires our price", () => {
        renderSheet(STORED);

        change("menu-drizzle-price", "");
        save();

        expect(helperTextOf("menu-drizzle-price")).toBe("Required.");
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("waits for Save before calling an emptied price required", () => {
        renderSheet(STORED);

        change("menu-drizzle-price", "");
        change("menu-drizzle-keeta", "");

        expect(helperTextOf("menu-drizzle-price")).toBe("");
        expect(helperTextOf("menu-drizzle-keeta")).toBe("");
        expect(screen.queryByTestId("menu-drizzle-fix")).toBeNull();
        save();
        expect(helperTextOf("menu-drizzle-price")).toBe("Required.");
        expect(helperTextOf("menu-drizzle-keeta")).toBe("Required.");
    });

    it("shows every problem in place at once, with a single reminder, when Save is pressed", () => {
        renderSheet(STORED);
        change("menu-drizzle-name", "   ");
        change("menu-drizzle-price", "0.455");
        change("menu-drizzle-keeta", "");

        save();

        expect(helperTextOf("menu-drizzle-name")).toBe("Required.");
        expect(helperTextOf("menu-drizzle-price")).toBe("Use at most 2 decimals.");
        expect(helperTextOf("menu-drizzle-keeta")).toBe("Required.");
        expect(screen.getAllByTestId("menu-drizzle-fix")).toHaveLength(1);
        expect(mockUpdate).not.toHaveBeenCalled();
    });
});

describe("ToppingSheet: the photo", () => {
    it.each([
        { stored: OWN_PHOTO, caption: "Uploaded photo", thumb: true },
        { stored: LEGACY_LINK, caption: "Linked photo", thumb: true },
        { stored: null, caption: "No photo", thumb: false },
    ])("captions a stored photo of $stored as \"$caption\"", ({ stored, caption, thumb }) => {
        renderSheet({ ...STORED, photo: stored });

        expect(textOf("menu-drizzle-photo-source")).toBe(caption);
        expect(screen.queryByTestId("menu-drizzle-photo-thumb") !== null).toBe(thumb);
    });

    it("never reads a drizzle's photo as built-in, even when its name is one the bundled map knows", () => {
        renderSheet({ ...STORED, name: "Margherita", photo: null });

        expect(textOf("menu-drizzle-photo-source")).toBe("No photo");
    });

    it("uploads a chosen file at once and sends its id with the save", async () => {
        const { onClose } = renderSheet(STORED);
        const file = new File(["bytes"], "ranch.jpg", { type: "image/jpeg" });

        chooseFile(file);
        await waitFor(() => expect(textOf("menu-drizzle-photo-source")).toBe("Uploaded photo"));
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpload).toHaveBeenCalledWith(file);
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: 41, clearPhoto: false });
    });

    it("shows the server's remarks on an uploaded photo", async () => {
        mockUpload.mockResolvedValue(makeMenuPhoto({ id: 41, warnings: ["Not 4:3"] }));
        renderSheet(STORED);

        chooseFile(new File(["bytes"], "wide.jpg", { type: "image/jpeg" }));

        expect((await screen.findByTestId("menu-drizzle-photo-warnings")).textContent).toContain("Not 4:3");
    });

    it("keeps the photo as it was, and shows the refusal in the field, when the upload is refused", async () => {
        mockUpload.mockRejectedValue(new MenuAdminApiError(415, null, "Only JPEG, PNG and WebP photos are accepted"));
        const { onClose } = renderSheet({ ...STORED, photo: OWN_PHOTO });

        chooseFile(new File(["bytes"], "notes.pdf", { type: "application/pdf" }));

        expect((await screen.findByTestId("menu-drizzle-photo-error")).textContent).toBe("Only JPEG, PNG and WebP photos are accepted");
        expect(textOf("menu-drizzle-photo-source")).toBe("Uploaded photo");
        save();
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: false });
    });

    it.each([
        { status: 409, code: "PHOTO_HOSTING_OFF", message: "Photo hosting is not set up on the server" },
        { status: 400, code: "INVALID", message: "The file is empty" },
        { status: 415, code: null, message: "Only JPEG, PNG and WebP photos are accepted" },
    ])("shows a refusal of status $status in the photo field and leaves the draft photo alone", async ({ status, code, message }) => {
        mockUpload.mockRejectedValue(new MenuAdminApiError(status, code, message));
        const { onClose } = renderSheet({ ...STORED, photo: LEGACY_LINK });

        chooseFile(new File(["bytes"], "ranch.jpg", { type: "image/jpeg" }));

        expect((await screen.findByTestId("menu-drizzle-photo-error")).textContent).toBe(message);
        expect(textOf("menu-drizzle-photo-source")).toBe("Linked photo");
        expect(screen.queryByTestId("menu-drizzle-error")).toBeNull();
        save();
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: false });
    });

    it("clears the stored photo with the save after Remove", async () => {
        const { onClose } = renderSheet({ ...STORED, photo: LEGACY_LINK });

        fireEvent.click(screen.getByTestId("menu-drizzle-photo-remove"));
        fireEvent.click(await screen.findByTestId("menu-drizzle-photo-delete-confirm-confirm"));
        await waitFor(() => expect(textOf("menu-drizzle-photo-source")).toBe("No photo"));
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: true });
    });

    it("lets an upload win over an earlier Remove, and a Remove win over an earlier upload", async () => {
        renderSheet({ ...STORED, photo: OWN_PHOTO });
        fireEvent.click(screen.getByTestId("menu-drizzle-photo-remove"));
        fireEvent.click(await screen.findByTestId("menu-drizzle-photo-delete-confirm-confirm"));
        await waitFor(() => expect(textOf("menu-drizzle-photo-source")).toBe("No photo"));

        chooseFile(new File(["bytes"], "ranch.jpg", { type: "image/jpeg" }));
        await waitFor(() => expect(textOf("menu-drizzle-photo-source")).toBe("Uploaded photo"));
        fireEvent.click(screen.getByTestId("menu-drizzle-photo-remove"));
        fireEvent.click(await screen.findByTestId("menu-drizzle-photo-delete-confirm-confirm"));
        await waitFor(() => expect(textOf("menu-drizzle-photo-source")).toBe("No photo"));
        save();

        await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: true });
    });

    it("offers no Remove when there is no photo", () => {
        renderSheet(STORED);

        expect(screen.queryByTestId("menu-drizzle-photo-remove")).toBeNull();
    });

    it("asks before deleting the photo and keeps it on Cancel", async () => {
        const { onClose } = renderSheet({ ...STORED, photo: OWN_PHOTO });

        fireEvent.click(screen.getByTestId("menu-drizzle-photo-remove"));
        const sheet = await screen.findByTestId("menu-drizzle-photo-delete-confirm");
        expect(sheet.textContent).toContain("The photo is removed when you save. You can upload a new one any time.");
        fireEvent.click(screen.getByTestId("menu-drizzle-photo-delete-confirm-cancel"));

        await waitFor(() => expect(screen.queryByTestId("menu-drizzle-photo-delete-confirm")).toBeNull());
        expect(textOf("menu-drizzle-photo-source")).toBe("Uploaded photo");
        expect(screen.getByTestId("menu-drizzle-photo-remove")).toBeTruthy();
        save();
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: false });
    });
});

describe("ToppingSheet: refusals", () => {
    it("shows a taken name on the name field and keeps the sheet open", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "A drizzle named “Garlic Drizzle” exists already"));
        const { onClose } = renderSheet();
        fillNewDrizzle();

        save();

        await waitFor(() => expect(helperTextOf("menu-drizzle-name")).toBe("A drizzle named “Garlic Drizzle” exists already"));
        expect(field("menu-drizzle-name").getAttribute("aria-invalid")).toBe("true");
        expect(screen.queryByTestId("menu-drizzle-error")).toBeNull();
        expect(onClose).not.toHaveBeenCalled();
        expect(buttonDisabled("menu-drizzle-save")).toBe(false);
    });

    it("forgets the refusal of a name once the name is typed again", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "That name is taken"));
        renderSheet();
        fillNewDrizzle();
        save();
        await waitFor(() => expect(helperTextOf("menu-drizzle-name")).toBe("That name is taken"));

        change("menu-drizzle-name", "Garlic Aioli");

        expect(helperTextOf("menu-drizzle-name")).toBe("");
    });

    it("shows any other refusal at the top of the sheet, with the draft kept and Save available again", async () => {
        mockUpdate.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "A drizzle needs a price"));
        const { onClose } = renderSheet(STORED);
        change("menu-drizzle-price", "0.9");

        save();

        expect((await screen.findByTestId("menu-drizzle-error")).textContent).toBe("A drizzle needs a price");
        expect(onClose).not.toHaveBeenCalled();
        expect(field("menu-drizzle-price").value).toBe("0.9");
        expect(buttonDisabled("menu-drizzle-save")).toBe(false);
    });

    it("sends one request however often Save is pressed while it is out", async () => {
        const pending = deferred<ToppingTO>();
        mockUpdate.mockReturnValue(pending.promise);
        const { onClose } = renderSheet(STORED);

        save();
        save();

        await waitFor(() => expect(buttonDisabled("menu-drizzle-save")).toBe(true));
        expect(mockUpdate).toHaveBeenCalledTimes(1);
        await act(async () => pending.resolve(STORED));
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});

describe("ToppingSheet: archiving and restoring", () => {
    it("asks first, naming the drizzle, and archives it and closes on confirm", async () => {
        const { onClose } = renderSheet(STORED);

        fireEvent.click(screen.getByTestId("menu-drizzle-archive"));
        expect(textOf("menu-drizzle-archive-sheet")).toContain("Archive drizzle?");
        expect(textOf("menu-drizzle-archive-sheet")).toContain("“Ranch Drizzle”");
        expect(mockArchive).not.toHaveBeenCalled();
        fireEvent.click(await screen.findByTestId("menu-drizzle-archive-sheet-confirm"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockArchive).toHaveBeenCalledWith(30);
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(await screen.findByText("Ranch Drizzle archived")).toBeTruthy();
    });

    it("changes nothing when the owner cancels the question", async () => {
        const { onClose } = renderSheet(STORED);
        fireEvent.click(screen.getByTestId("menu-drizzle-archive"));

        fireEvent.click(await screen.findByTestId("menu-drizzle-archive-sheet-cancel"));

        await waitFor(() => expect(screen.queryByTestId("menu-drizzle-archive-sheet")).toBeNull());
        expect(mockArchive).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it("shows the server's refusal of an archive on the question and leaves the sheet open", async () => {
        mockArchive.mockRejectedValue(new MenuAdminApiError(409, "IN_USE", "The drizzle is in an open order"));
        const { onClose } = renderSheet(STORED);
        fireEvent.click(screen.getByTestId("menu-drizzle-archive"));

        fireEvent.click(await screen.findByTestId("menu-drizzle-archive-sheet-confirm"));

        expect((await screen.findByTestId("menu-drizzle-archive-sheet-error")).textContent).toBe("The drizzle is in an open order");
        expect(onClose).not.toHaveBeenCalled();
    });

    it("opens an archived drizzle read-only, with Restore instead of Save and Archive", () => {
        renderSheet(ARCHIVED);

        for (const testId of ["menu-drizzle-name", "menu-drizzle-name-ar", "menu-drizzle-price", "menu-drizzle-keeta", "menu-drizzle-offered"]) {
            expect(field(testId).disabled).toBe(true);
        }
        expect(screen.queryByTestId("menu-drizzle-save")).toBeNull();
        expect(screen.queryByTestId("menu-drizzle-archive")).toBeNull();
        expect(screen.getByTestId("menu-drizzle-restore")).toBeTruthy();
        expect(buttonDisabled("menu-drizzle-photo-upload")).toBe(true);
    });

    it("restores it on confirm, closes the sheet and says so", async () => {
        const { onClose } = renderSheet(ARCHIVED);

        fireEvent.click(screen.getByTestId("menu-drizzle-restore"));
        expect(textOf("menu-drizzle-restore-sheet")).toContain("Restore drizzle?");
        expect(textOf("menu-drizzle-restore-sheet")).toContain("“Ranch Drizzle”");
        fireEvent.click(await screen.findByTestId("menu-drizzle-restore-sheet-confirm"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockRestore).toHaveBeenCalledWith(30);
        expect(await screen.findByText("Ranch Drizzle restored")).toBeTruthy();
    });

    it("shows the server's refusal of a restore on the question and stays read-only", async () => {
        mockRestore.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "Another drizzle took the name meanwhile"));
        renderSheet(ARCHIVED);
        fireEvent.click(screen.getByTestId("menu-drizzle-restore"));

        fireEvent.click(await screen.findByTestId("menu-drizzle-restore-sheet-confirm"));

        expect((await screen.findByTestId("menu-drizzle-restore-sheet-error")).textContent).toBe("Another drizzle took the name meanwhile");
        expect(field("menu-drizzle-name").disabled).toBe(true);
    });
});

describe("ToppingSheet: closing", () => {
    it("closes on Cancel without writing anything", () => {
        const { onClose } = renderSheet(STORED);
        change("menu-drizzle-name", "Changed");

        fireEvent.click(screen.getByTestId("menu-drizzle-cancel"));

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockCreate).not.toHaveBeenCalled();
    });
});
