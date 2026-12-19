import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../../../../shared/i18n";

import { ExtraSheet } from "./ExtraSheet";
import { useAddons } from "../../hooks/useAddons";
import {
    archiveExtra,
    createExtra,
    restoreExtra,
    updateExtra,
    uploadMenuPhoto,
} from "../../../../../shared/api/menuAdmin";
import { MenuNoticeProvider } from "../../context/MenuNoticeContext";
import { MenuAdminApiError } from "../../types";
import type { ExtraGroupRequest, ExtraGroupTO } from "../../types";
import { OWN_MENU_PHOTO_PATH } from "../../../../../shared/utils/imageMap";
import { makeExtraGroup, makeMenuPhoto } from "../../menuEditorFixtures.testutil";
import { smallInputPaddingTop } from "../menuFieldSx.testutil";

jest.mock("../../../../../shared/api/menuAdmin");

const mockCreate = jest.mocked(createExtra);
const mockUpdate = jest.mocked(updateExtra);
const mockArchive = jest.mocked(archiveExtra);
const mockRestore = jest.mocked(restoreExtra);
const mockUpload = jest.mocked(uploadMenuPhoto);

const OWN_PHOTO = `https://api.example.com${OWN_MENU_PHOTO_PATH}12.jpg`;
const LEGACY_LINK = "https://i.postimg.cc/abc123/old-cheese.jpg";

const STORED = makeExtraGroup({
    groupId: 20,
    name: "Extra Cheese",
    nameAr: "جبنة إضافية",
    photo: null,
    position: 1,
    sizes: [
        { extraId: 201, size: "S", price: 0.3, keetaPrice: 0.35, available: true },
        { extraId: 202, size: "M", price: 0.4, keetaPrice: 0.45, available: false },
        { extraId: 203, size: "L", price: 0.5, keetaPrice: 0.55, available: true },
    ],
});
const ARCHIVED: ExtraGroupTO = { ...STORED, archived: true };

const STORED_REQUEST: ExtraGroupRequest = {
    name: "Extra Cheese",
    nameAr: "جبنة إضافية",
    photoId: null,
    clearPhoto: false,
    sizes: [
        { extraId: 201, size: "S", price: 0.3, keetaPrice: 0.35, available: true },
        { extraId: 202, size: "M", price: 0.4, keetaPrice: 0.45, available: false },
        { extraId: 203, size: "L", price: 0.5, keetaPrice: 0.55, available: true },
    ],
};

function Harness({ extra, onClose }: { extra: ExtraGroupTO | null; onClose: () => void }): React.JSX.Element {
    const addons = useAddons();
    return (
        <MenuNoticeProvider>
            <ExtraSheet open extra={extra} addons={addons} onClose={onClose} />
        </MenuNoticeProvider>
    );
}

function renderSheet(extra: ExtraGroupTO | null = null) {
    const onClose = jest.fn<void, []>();
    render(<Harness extra={extra} onClose={onClose} />);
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
    fireEvent.click(screen.getByTestId("menu-extra-save"));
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
    fireEvent.change(screen.getByTestId("menu-extra-photo-input"), { target: { files: [file] } });
}

function fillNewExtra(): void {
    change("menu-extra-name", "  Jalapeno   Slices ");
    change("menu-extra-price-S", "0,3");
    change("menu-extra-keeta-S", "0.35");
    change("menu-extra-price-M", "0.4");
    change("menu-extra-keeta-M", "0.45");
    change("menu-extra-price-L", "0.5");
    change("menu-extra-keeta-L", "0.55");
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

beforeEach(() => {
    mockCreate.mockImplementation(async request => makeExtraGroup({ groupId: 25, name: request.name, nameAr: request.nameAr, position: 9 }));
    mockUpdate.mockImplementation(async (groupId, request) => makeExtraGroup({ groupId, name: request.name, nameAr: request.nameAr }));
    mockArchive.mockImplementation(async groupId => ({ ...STORED, groupId, archived: true }));
    mockRestore.mockImplementation(async groupId => ({ ...STORED, groupId, archived: false }));
    mockUpload.mockResolvedValue(makeMenuPhoto({ id: 41, url: `https://api.example.com${OWN_MENU_PHOTO_PATH}41.jpg` }));
});

describe("ExtraSheet: a new extra", () => {
    it("opens empty, in S, M and L, with nothing offered, and says new extras start that way (D1)", () => {
        renderSheet();

        expect(textOf("menu-extra-sheet")).toContain("Add extra");
        expect(field("menu-extra-name").value).toBe("");
        expect(field("menu-extra-name-ar").value).toBe("");
        for (const size of ["S", "M", "L"]) {
            expect(field(`menu-extra-price-${size}`).value).toBe("");
            expect(field(`menu-extra-keeta-${size}`).value).toBe("");
            expect(field(`menu-extra-offered-${size}`).checked).toBe(false);
        }
        expect(textOf("menu-extra-offered-hint")).toBe("Customers see it only while it is offered.");
    });

    it("has neither Archive nor Restore", () => {
        renderSheet();

        expect(screen.queryByTestId("menu-extra-archive")).toBeNull();
        expect(screen.queryByTestId("menu-extra-restore")).toBeNull();
    });

    it("names every price field and switch for assistive technology", () => {
        renderSheet();

        expect(screen.getByRole("textbox", { name: "Our price, S" })).toBe(field("menu-extra-price-S"));
        expect(screen.getByRole("textbox", { name: "Keeta price, M" })).toBe(field("menu-extra-keeta-M"));
        expect(screen.getByRole("switch", { name: "Offered, L" })).toBe(field("menu-extra-offered-L"));
    });

    // MUI 7.3.4's small-input 1px top padding floated the figures to the top of the pill.
    it("pads every price field's figure 8.5px from the top, our price and Keeta's", () => {
        renderSheet();

        for (const size of ["S", "M", "L"]) {
            expect(smallInputPaddingTop(field(`menu-extra-price-${size}`))).toBe("8.5px");
            expect(smallInputPaddingTop(field(`menu-extra-keeta-${size}`))).toBe("8.5px");
        }
    });

    it("types the Arabic name right to left", () => {
        renderSheet();

        expect(field("menu-extra-name-ar").getAttribute("dir")).toBe("rtl");
        expect(field("menu-extra-name").getAttribute("dir")).toBeNull();
    });

    it("sends the exact request: the name cleaned, commas read, every size, none offered", async () => {
        const { onClose } = renderSheet();
        fillNewExtra();
        change("menu-extra-name-ar", " هالبينو ");

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(mockCreate).toHaveBeenCalledWith({
            name: "Jalapeno Slices",
            nameAr: "هالبينو",
            photoId: null,
            clearPhoto: false,
            sizes: [
                { extraId: null, size: "S", price: 0.3, keetaPrice: 0.35, available: false },
                { extraId: null, size: "M", price: 0.4, keetaPrice: 0.45, available: false },
                { extraId: null, size: "L", price: 0.5, keetaPrice: 0.55, available: false },
            ],
        });
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("sends a blank Arabic name as null and the sizes the owner switched on as offered", async () => {
        const { onClose } = renderSheet();
        fillNewExtra();
        fireEvent.click(field("menu-extra-offered-M"));
        fireEvent.click(field("menu-extra-offered-L"));

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        const request = mockCreate.mock.calls[0][0];
        expect(request.nameAr).toBeNull();
        expect(request.sizes.map(row => row.available)).toEqual([false, true, true]);
    });

    it("sends nothing and says what to fix when Save is pressed on an empty form (D3)", () => {
        const { onClose } = renderSheet();

        save();

        expect(mockCreate).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        expect(textOf("menu-extra-fix")).toBe("Fix the highlighted fields first.");
        expect(helperTextOf("menu-extra-name")).toBe("Required.");
        for (const size of ["S", "M", "L"]) {
            expect(helperTextOf(`menu-extra-price-${size}`)).toBe("Required.");
            expect(helperTextOf(`menu-extra-keeta-${size}`)).toBe("Required.");
        }
        expect(screen.queryByTestId("menu-extra-error")).toBeNull();
    });

    it("does not call a field required before Save was pressed, but flags a malformed figure as it is typed", () => {
        renderSheet();

        expect(helperTextOf("menu-extra-name")).toBe("");
        expect(helperTextOf("menu-extra-price-S")).toBe("");
        change("menu-extra-price-S", "abc");
        change("menu-extra-keeta-S", "-1");

        expect(helperTextOf("menu-extra-price-S")).toBe("Enter a number, such as 3.5.");
        expect(helperTextOf("menu-extra-keeta-S")).toBe("Cannot be below 0.");
        expect(screen.queryByTestId("menu-extra-fix")).toBeNull();
    });

    it("refuses a third decimal in our price and in the Keeta price as they are typed", () => {
        renderSheet();

        change("menu-extra-price-M", "0.305");
        change("menu-extra-keeta-M", "0.455");

        expect(helperTextOf("menu-extra-price-M")).toBe("Use at most 2 decimals.");
        expect(helperTextOf("menu-extra-keeta-M")).toBe("Use at most 2 decimals.");
    });

    it("refuses a name of more than 255 characters as it is typed", () => {
        renderSheet();

        change("menu-extra-name", "x".repeat(256));

        expect(helperTextOf("menu-extra-name")).toBe("Use at most 255 characters.");
    });

    it("saves once the errors are fixed", async () => {
        const { onClose } = renderSheet();
        save();
        expect(mockCreate).not.toHaveBeenCalled();

        fillNewExtra();
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("menu-extra-fix")).toBeNull();
        expect(await screen.findByText(/created$/)).toBeTruthy();
    });
});

describe("ExtraSheet: a stored extra", () => {
    it("opens on its stored values, without the new-extra hint, and offers Archive", () => {
        renderSheet(STORED);

        expect(textOf("menu-extra-sheet")).toContain("Edit extra");
        expect(field("menu-extra-name").value).toBe("Extra Cheese");
        expect(field("menu-extra-name-ar").value).toBe("جبنة إضافية");
        expect(field("menu-extra-price-S").value).toBe("0.3");
        expect(field("menu-extra-keeta-S").value).toBe("0.35");
        expect(field("menu-extra-price-L").value).toBe("0.5");
        expect(field("menu-extra-offered-S").checked).toBe(true);
        expect(field("menu-extra-offered-M").checked).toBe(false);
        expect(field("menu-extra-offered-L").checked).toBe(true);
        expect(screen.queryByTestId("menu-extra-offered-hint")).toBeNull();
        expect(screen.getByTestId("menu-extra-archive")).toBeTruthy();
        expect(screen.queryByTestId("menu-extra-restore")).toBeNull();
    });

    it("sends the whole extra, every id kept, when it is saved unchanged", async () => {
        const { onClose } = renderSheet(STORED);

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(mockUpdate).toHaveBeenCalledWith(20, STORED_REQUEST);
        expect(mockCreate).not.toHaveBeenCalled();
        expect(await screen.findByText("Extra Cheese saved")).toBeTruthy();
    });

    it("sends an edited price and a switch as changed, with a comma read as the decimal point", async () => {
        const { onClose } = renderSheet(STORED);

        change("menu-extra-price-M", "0,45");
        fireEvent.click(field("menu-extra-offered-M"));
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate).toHaveBeenCalledWith(20, {
            ...STORED_REQUEST,
            sizes: [
                STORED_REQUEST.sizes[0],
                { extraId: 202, size: "M", price: 0.45, keetaPrice: 0.45, available: true },
                STORED_REQUEST.sizes[2],
            ],
        });
    });

    it("will not let a stored Keeta price be emptied: the server would read null as leave it", () => {
        renderSheet(STORED);

        change("menu-extra-keeta-S", "");
        save();

        expect(helperTextOf("menu-extra-keeta-S")).toBe("Required.");
        expect(textOf("menu-extra-fix")).toBe("Fix the highlighted fields first.");
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("lets a size that never had a Keeta price stay without one, and sends null for it", async () => {
        const noKeetaOnM = makeExtraGroup({
            ...STORED,
            sizes: [STORED.sizes[0], { extraId: 202, size: "M", price: 0.4, keetaPrice: null, available: false }, STORED.sizes[2]],
        });
        const { onClose } = renderSheet(noKeetaOnM);

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].sizes[1]).toEqual({ extraId: 202, size: "M", price: 0.4, keetaPrice: null, available: false });
    });

    it("requires our price in every size it has", () => {
        renderSheet(STORED);

        change("menu-extra-price-L", "");
        save();

        expect(helperTextOf("menu-extra-price-L")).toBe("Required.");
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("waits for Save before calling an emptied price required", () => {
        renderSheet(STORED);

        change("menu-extra-price-L", "");
        change("menu-extra-keeta-S", "");

        expect(helperTextOf("menu-extra-price-L")).toBe("");
        expect(helperTextOf("menu-extra-keeta-S")).toBe("");
        expect(screen.queryByTestId("menu-extra-fix")).toBeNull();
        save();
        expect(helperTextOf("menu-extra-price-L")).toBe("Required.");
        expect(helperTextOf("menu-extra-keeta-S")).toBe("Required.");
    });

    it("shows every problem in place at once, with a single reminder, when Save is pressed", () => {
        renderSheet(STORED);
        change("menu-extra-name", "   ");
        change("menu-extra-price-M", "0.455");
        change("menu-extra-keeta-L", "");

        save();

        expect(helperTextOf("menu-extra-name")).toBe("Required.");
        expect(helperTextOf("menu-extra-price-M")).toBe("Use at most 2 decimals.");
        expect(helperTextOf("menu-extra-keeta-L")).toBe("Required.");
        expect(screen.getAllByTestId("menu-extra-fix")).toHaveLength(1);
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("keeps its sizes in S, M, L order however the server listed them", () => {
        renderSheet({ ...STORED, sizes: [...STORED.sizes].reverse() });

        expect(field("menu-extra-price-S").value).toBe("0.3");
        expect(field("menu-extra-price-M").value).toBe("0.4");
        expect(field("menu-extra-price-L").value).toBe("0.5");
    });
});

describe("ExtraSheet: an extra missing a size", () => {
    const WITHOUT_S = makeExtraGroup({ ...STORED, sizes: [STORED.sizes[1], STORED.sizes[2]] });

    it("starts the missing size as an empty row that is not offered", () => {
        renderSheet(WITHOUT_S);

        expect(field("menu-extra-price-S").value).toBe("");
        expect(field("menu-extra-keeta-S").value).toBe("");
        expect(field("menu-extra-offered-S").checked).toBe(false);
    });

    it("leaves the empty row out of the save, with no error for it", async () => {
        const { onClose } = renderSheet(WITHOUT_S);

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].sizes.map(row => row.size)).toEqual(["M", "L"]);
    });

    it("adds the size as new once both of its prices are filled", async () => {
        const { onClose } = renderSheet(WITHOUT_S);

        change("menu-extra-price-S", "0.3");
        change("menu-extra-keeta-S", "0.35");
        fireEvent.click(field("menu-extra-offered-S"));
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1].sizes[0]).toEqual({ extraId: null, size: "S", price: 0.3, keetaPrice: 0.35, available: true });
    });

    it("needs the Keeta price too once the owner starts filling the size", () => {
        renderSheet(WITHOUT_S);

        change("menu-extra-price-S", "0.3");
        save();

        expect(helperTextOf("menu-extra-keeta-S")).toBe("Required.");
        expect(mockUpdate).not.toHaveBeenCalled();
    });
});

describe("ExtraSheet: the rename warning", () => {
    it("is not there when the sheet opens", () => {
        renderSheet(STORED);

        expect(screen.queryByTestId("menu-extra-rename-warning")).toBeNull();
    });

    it("appears once the stored name is changed, and goes when it is typed back", () => {
        renderSheet(STORED);

        change("menu-extra-name", "Extra Cheddar");
        expect(textOf("menu-extra-rename-warning")).toBe("Past orders and receipts show the new name.");

        change("menu-extra-name", "Extra Cheese");
        expect(screen.queryByTestId("menu-extra-rename-warning")).toBeNull();
    });

    it("ignores spaces around or inside the name, which are cleaned before it is sent", () => {
        renderSheet(STORED);

        change("menu-extra-name", "  Extra   Cheese ");

        expect(screen.queryByTestId("menu-extra-rename-warning")).toBeNull();
    });

    it("never shows on a new extra, which has no stored name", () => {
        renderSheet();

        change("menu-extra-name", "Anything");

        expect(screen.queryByTestId("menu-extra-rename-warning")).toBeNull();
    });
});

describe("ExtraSheet: the photo", () => {
    it.each([
        { stored: OWN_PHOTO, caption: "Uploaded photo", thumb: true },
        { stored: LEGACY_LINK, caption: "Linked photo", thumb: true },
        { stored: null, caption: "No photo", thumb: false },
    ])("captions a stored photo of $stored as \"$caption\"", ({ stored, caption, thumb }) => {
        renderSheet({ ...STORED, photo: stored });

        expect(textOf("menu-extra-photo-source")).toBe(caption);
        expect(screen.queryByTestId("menu-extra-photo-thumb") !== null).toBe(thumb);
    });

    it("never reads an extra's photo as built-in, even when its name is one the bundled map knows", () => {
        renderSheet({ ...STORED, name: "Margherita", photo: null });

        expect(textOf("menu-extra-photo-source")).toBe("No photo");
    });

    it("uploads a chosen file at once and shows it as the extra's photo", async () => {
        renderSheet(STORED);
        const file = new File(["bytes"], "cheese.jpg", { type: "image/jpeg" });

        chooseFile(file);

        await waitFor(() => expect(textOf("menu-extra-photo-source")).toBe("Uploaded photo"));
        expect(mockUpload).toHaveBeenCalledWith(file);
        expect(screen.getByTestId("menu-extra-photo-thumb").getAttribute("src")).toBe(`https://api.example.com${OWN_MENU_PHOTO_PATH}41.jpg`);
    });

    it("sends the uploaded photo's id with the save", async () => {
        const { onClose } = renderSheet(STORED);
        chooseFile(new File(["bytes"], "cheese.jpg", { type: "image/jpeg" }));
        await waitFor(() => expect(textOf("menu-extra-photo-source")).toBe("Uploaded photo"));

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: 41, clearPhoto: false });
    });

    it("shows the server's remarks on an uploaded photo", async () => {
        mockUpload.mockResolvedValue(makeMenuPhoto({ id: 41, warnings: ["Smaller than 600 × 450"] }));
        renderSheet(STORED);

        chooseFile(new File(["bytes"], "small.jpg", { type: "image/jpeg" }));

        expect((await screen.findByTestId("menu-extra-photo-warnings")).textContent).toContain("Smaller than 600 × 450");
    });

    it("keeps the photo as it was, and shows the refusal in the field, when the upload is refused", async () => {
        mockUpload.mockRejectedValue(new MenuAdminApiError(409, "PHOTO_HOSTING_OFF", "Photo hosting is not set up on the server"));
        const { onClose } = renderSheet({ ...STORED, photo: OWN_PHOTO });

        chooseFile(new File(["bytes"], "cheese.jpg", { type: "image/jpeg" }));

        expect((await screen.findByTestId("menu-extra-photo-error")).textContent).toBe("Photo hosting is not set up on the server");
        expect(textOf("menu-extra-photo-source")).toBe("Uploaded photo");
        expect(screen.getByTestId("menu-extra-photo-thumb").getAttribute("src")).toBe(OWN_PHOTO);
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

        chooseFile(new File(["bytes"], "cheese.jpg", { type: "image/jpeg" }));

        expect((await screen.findByTestId("menu-extra-photo-error")).textContent).toBe(message);
        expect(textOf("menu-extra-photo-source")).toBe("Linked photo");
        expect(screen.queryByTestId("menu-extra-error")).toBeNull();
        save();
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: false });
    });

    it("offers Remove for our photo and for a link, and clears the photo with the save", async () => {
        const { onClose } = renderSheet({ ...STORED, photo: OWN_PHOTO });

        fireEvent.click(screen.getByTestId("menu-extra-photo-remove"));
        fireEvent.click(await screen.findByTestId("menu-extra-photo-delete-confirm-confirm"));

        await waitFor(() => expect(textOf("menu-extra-photo-source")).toBe("No photo"));
        expect(screen.queryByTestId("menu-extra-photo-remove")).toBeNull();
        save();
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: true });
    });

    it("offers Remove for a linked photo too", () => {
        renderSheet({ ...STORED, photo: LEGACY_LINK });

        expect(screen.getByTestId("menu-extra-photo-remove")).toBeTruthy();
    });

    it("offers no Remove when there is no photo", () => {
        renderSheet(STORED);

        expect(screen.queryByTestId("menu-extra-photo-remove")).toBeNull();
    });

    it("asks before deleting the photo and keeps it on Cancel", async () => {
        const { onClose } = renderSheet({ ...STORED, photo: OWN_PHOTO });

        fireEvent.click(screen.getByTestId("menu-extra-photo-remove"));
        const sheet = await screen.findByTestId("menu-extra-photo-delete-confirm");
        expect(sheet.textContent).toContain("The photo is removed when you save. You can upload a new one any time.");
        fireEvent.click(screen.getByTestId("menu-extra-photo-delete-confirm-cancel"));

        await waitFor(() => expect(screen.queryByTestId("menu-extra-photo-delete-confirm")).toBeNull());
        expect(textOf("menu-extra-photo-source")).toBe("Uploaded photo");
        expect(screen.getByTestId("menu-extra-photo-remove")).toBeTruthy();
        save();
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: false });
    });

    it("clears the photo after an upload is removed again", async () => {
        const { onClose } = renderSheet(STORED);
        chooseFile(new File(["bytes"], "cheese.jpg", { type: "image/jpeg" }));
        await waitFor(() => expect(textOf("menu-extra-photo-source")).toBe("Uploaded photo"));

        fireEvent.click(screen.getByTestId("menu-extra-photo-remove"));
        fireEvent.click(await screen.findByTestId("menu-extra-photo-delete-confirm-confirm"));
        await waitFor(() => expect(textOf("menu-extra-photo-source")).toBe("No photo"));
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: null, clearPhoto: true });
    });

    it("lets an upload win over an earlier Remove", async () => {
        const { onClose } = renderSheet({ ...STORED, photo: OWN_PHOTO });
        fireEvent.click(screen.getByTestId("menu-extra-photo-remove"));
        fireEvent.click(await screen.findByTestId("menu-extra-photo-delete-confirm-confirm"));
        await waitFor(() => expect(textOf("menu-extra-photo-source")).toBe("No photo"));

        chooseFile(new File(["bytes"], "cheese.jpg", { type: "image/jpeg" }));
        await waitFor(() => expect(textOf("menu-extra-photo-source")).toBe("Uploaded photo"));
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockUpdate.mock.calls[0][1]).toMatchObject({ photoId: 41, clearPhoto: false });
    });

    it("sends the upload's id with a new extra", async () => {
        const { onClose } = renderSheet();
        fillNewExtra();
        chooseFile(new File(["bytes"], "cheese.jpg", { type: "image/jpeg" }));
        await waitFor(() => expect(textOf("menu-extra-photo-source")).toBe("Uploaded photo"));

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockCreate.mock.calls[0][0]).toMatchObject({ photoId: 41, clearPhoto: false });
    });
});

describe("ExtraSheet: refusals", () => {
    it("shows a taken name on the name field and keeps the sheet open", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "An extra named “Jalapeno Slices” exists already"));
        const { onClose } = renderSheet();
        fillNewExtra();

        save();

        await waitFor(() => expect(helperTextOf("menu-extra-name")).toBe("An extra named “Jalapeno Slices” exists already"));
        expect(field("menu-extra-name").getAttribute("aria-invalid")).toBe("true");
        expect(screen.queryByTestId("menu-extra-error")).toBeNull();
        expect(onClose).not.toHaveBeenCalled();
        expect(buttonDisabled("menu-extra-save")).toBe(false);
    });

    it("forgets the refusal of a name once the name is typed again", async () => {
        mockCreate.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "That name is taken"));
        renderSheet();
        fillNewExtra();
        save();
        await waitFor(() => expect(helperTextOf("menu-extra-name")).toBe("That name is taken"));

        change("menu-extra-name", "Jalapeno Rings");

        expect(helperTextOf("menu-extra-name")).toBe("");
    });

    it("shows any other refusal at the top of the sheet, with the draft kept and Save available again", async () => {
        mockUpdate.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "An extra needs a price in every size"));
        const { onClose } = renderSheet(STORED);
        change("menu-extra-price-S", "0.9");

        save();

        expect((await screen.findByTestId("menu-extra-error")).textContent).toBe("An extra needs a price in every size");
        expect(onClose).not.toHaveBeenCalled();
        expect(field("menu-extra-price-S").value).toBe("0.9");
        expect(buttonDisabled("menu-extra-save")).toBe(false);
    });

    it("shows a failure that never reached the server in the same place", async () => {
        mockUpdate.mockRejectedValue(new Error("Failed to fetch"));
        renderSheet(STORED);

        save();

        expect((await screen.findByTestId("menu-extra-error")).textContent).toBe("Failed to fetch");
    });

    it("sends one request however often Save is pressed while it is out", async () => {
        const pending = deferred<ExtraGroupTO>();
        mockUpdate.mockReturnValue(pending.promise);
        const { onClose } = renderSheet(STORED);

        save();
        save();

        await waitFor(() => expect(buttonDisabled("menu-extra-save")).toBe(true));
        expect(buttonDisabled("menu-extra-cancel")).toBe(true);
        expect(mockUpdate).toHaveBeenCalledTimes(1);
        await act(async () => pending.resolve(STORED));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("clears an earlier refusal as the next save starts", async () => {
        mockUpdate.mockRejectedValueOnce(new MenuAdminApiError(422, "INVALID", "A rule was broken"));
        const { onClose } = renderSheet(STORED);
        save();
        await screen.findByTestId("menu-extra-error");

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(screen.queryByTestId("menu-extra-error")).toBeNull();
    });
});

describe("ExtraSheet: archiving", () => {
    it("asks first, naming the extra, and writes nothing until the owner confirms", () => {
        renderSheet(STORED);

        fireEvent.click(screen.getByTestId("menu-extra-archive"));

        expect(textOf("menu-extra-archive-sheet")).toContain("Archive extra?");
        expect(textOf("menu-extra-archive-sheet")).toContain("“Extra Cheese”");
        expect(mockArchive).not.toHaveBeenCalled();
    });

    it("archives the extra and closes the sheet on confirm", async () => {
        const { onClose } = renderSheet(STORED);
        fireEvent.click(screen.getByTestId("menu-extra-archive"));

        fireEvent.click(await screen.findByTestId("menu-extra-archive-sheet-confirm"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(await screen.findByText("Extra Cheese archived")).toBeTruthy();
        expect(mockArchive).toHaveBeenCalledWith(20);
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("changes nothing when the owner cancels the question", async () => {
        const { onClose } = renderSheet(STORED);
        fireEvent.click(screen.getByTestId("menu-extra-archive"));

        fireEvent.click(await screen.findByTestId("menu-extra-archive-sheet-cancel"));

        await waitFor(() => expect(screen.queryByTestId("menu-extra-archive-sheet")).toBeNull());
        expect(mockArchive).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        expect(field("menu-extra-name").value).toBe("Extra Cheese");
    });

    it("shows the server's refusal on the question and leaves the sheet open", async () => {
        mockArchive.mockRejectedValue(new MenuAdminApiError(409, "IN_USE", "The extra is in an open order"));
        const { onClose } = renderSheet(STORED);
        fireEvent.click(screen.getByTestId("menu-extra-archive"));

        fireEvent.click(await screen.findByTestId("menu-extra-archive-sheet-confirm"));

        expect((await screen.findByTestId("menu-extra-archive-sheet-error")).textContent).toBe("The extra is in an open order");
        expect(onClose).not.toHaveBeenCalled();
    });
});

describe("ExtraSheet: an archived extra", () => {
    it("is read-only: every field and switch is locked, and there is no Save and no Archive", () => {
        renderSheet(ARCHIVED);

        for (const testId of ["menu-extra-name", "menu-extra-name-ar", "menu-extra-price-S", "menu-extra-keeta-M", "menu-extra-offered-L"]) {
            expect(field(testId).disabled).toBe(true);
        }
        expect(screen.queryByTestId("menu-extra-save")).toBeNull();
        expect(screen.queryByTestId("menu-extra-archive")).toBeNull();
        expect(screen.getByTestId("menu-extra-restore")).toBeTruthy();
        expect(buttonDisabled("menu-extra-photo-upload")).toBe(true);
    });

    it("asks before restoring, naming the extra", () => {
        renderSheet(ARCHIVED);

        fireEvent.click(screen.getByTestId("menu-extra-restore"));

        expect(textOf("menu-extra-restore-sheet")).toContain("Restore extra?");
        expect(textOf("menu-extra-restore-sheet")).toContain("“Extra Cheese”");
        expect(mockRestore).not.toHaveBeenCalled();
    });

    it("restores it on confirm, closes the sheet and says so", async () => {
        const { onClose } = renderSheet(ARCHIVED);
        fireEvent.click(screen.getByTestId("menu-extra-restore"));

        fireEvent.click(await screen.findByTestId("menu-extra-restore-sheet-confirm"));

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockRestore).toHaveBeenCalledWith(20);
        expect(await screen.findByText("Extra Cheese restored")).toBeTruthy();
    });

    it("shows the server's refusal on the question and stays read-only", async () => {
        mockRestore.mockRejectedValue(new MenuAdminApiError(409, "NAME_TAKEN", "Another extra took the name meanwhile"));
        renderSheet(ARCHIVED);
        fireEvent.click(screen.getByTestId("menu-extra-restore"));

        fireEvent.click(await screen.findByTestId("menu-extra-restore-sheet-confirm"));

        expect((await screen.findByTestId("menu-extra-restore-sheet-error")).textContent).toBe("Another extra took the name meanwhile");
        expect(field("menu-extra-name").disabled).toBe(true);
    });
});

describe("ExtraSheet: closing", () => {
    it("closes on Cancel without writing anything", () => {
        const { onClose } = renderSheet(STORED);
        change("menu-extra-name", "Changed");

        fireEvent.click(screen.getByTestId("menu-extra-cancel"));

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockCreate).not.toHaveBeenCalled();
    });
});
