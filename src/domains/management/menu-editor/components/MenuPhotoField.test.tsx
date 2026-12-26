import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../shared/i18n";

import { MenuPhotoField } from "./MenuPhotoField";
import { MenuAdminApiError } from "../types";
import type { MenuPhotoTO } from "../types";
import type { PhotoPreview, PhotoSource } from "../utils/photoDraft";
import { makeMenuPhoto } from "../menuEditorFixtures.testutil";

const PHOTO_URL = "https://api.example.com/api/public/menu-photos/41.jpg";

const CAPTIONS: Array<[PhotoSource, string]> = [
    ["uploaded", "Uploaded photo"],
    ["builtIn", "Built-in photo, matched by name"],
    ["link", "Linked photo"],
    ["none", "No photo"],
];

function previewOf(source: PhotoSource): PhotoPreview {
    return { url: source === "none" ? null : PHOTO_URL, source };
}

function mount(source: PhotoSource, props: { withRemove?: boolean; disabled?: boolean } = {}) {
    const onUpload = jest.fn<Promise<MenuPhotoTO>, [File]>().mockResolvedValue(makeMenuPhoto());
    const onRemove = jest.fn<void, []>();
    render(
        <MenuPhotoField
            preview={previewOf(source)}
            onUpload={onUpload}
            onRemove={props.withRemove === true ? onRemove : undefined}
            disabled={props.disabled}
            testId="photo"
        />
    );
    return { onUpload, onRemove };
}

function chooseFile(file: File): void {
    fireEvent.change(screen.getByTestId("photo-input"), { target: { files: [file] } });
}

describe("MenuPhotoField: what it says about the photo", () => {
    it.each(CAPTIONS)("captions a %s photo \"%s\"", (source, caption) => {
        mount(source);

        expect(screen.getByTestId("photo-source").textContent).toBe(caption);
    });

    it("shows the preview it was given, with the editor's alt text", () => {
        mount("uploaded");

        const thumb = screen.getByTestId("photo-thumb");
        expect(thumb.getAttribute("src")).toBe(PHOTO_URL);
        expect(thumb.getAttribute("alt")).toBe("Photo");
    });

    it("shows a placeholder, and offers Upload, when there is no photo", () => {
        mount("none");

        expect(screen.queryByTestId("photo-thumb")).toBeNull();
        expect(screen.getByTestId("photo-placeholder")).toBeTruthy();
        expect(screen.getByTestId("photo-upload").textContent).toBe("Upload photo");
    });

    it("offers Replace when there is a photo", () => {
        mount("link");

        expect(screen.getByTestId("photo-upload").textContent).toBe("Replace photo");
    });

    it("tells the owner the formats, the size limit and what Keeta wants", async () => {
        mount("none");

        fireEvent.mouseOver(within(screen.getByTestId("photo-hint")).getByRole("img", { name: "About Photo" }));
        expect((await screen.findByRole("tooltip")).textContent).toBe(
            "JPEG, PNG or WebP, up to 2 MB. Keeta wants at least 600 × 450. Keeta shows photos in 4:3; we'll add white edges."
        );
    });
});

describe("MenuPhotoField: uploading", () => {
    it("hands the chosen file to onUpload", async () => {
        const { onUpload } = mount("none");
        const file = new File(["bytes"], "cheese.jpg", { type: "image/jpeg" });

        chooseFile(file);

        await waitFor(() => expect(onUpload).toHaveBeenCalledTimes(1));
        expect(onUpload).toHaveBeenCalledWith(file);
    });

    it("shows the server's remarks on the photo it accepted", async () => {
        const { onUpload } = mount("none");
        onUpload.mockResolvedValue(makeMenuPhoto({ warnings: ["Smaller than 600 × 450", "Not 4:3"] }));

        chooseFile(new File(["bytes"], "small.png", { type: "image/png" }));

        const warnings = await screen.findByTestId("photo-warnings");
        expect(warnings.textContent).toContain("Smaller than 600 × 450");
        expect(warnings.textContent).toContain("Not 4:3");
    });

    it("shows no remark when the server has none", async () => {
        const { onUpload } = mount("none");

        chooseFile(new File(["bytes"], "fine.jpg", { type: "image/jpeg" }));

        await waitFor(() => expect(onUpload).toHaveBeenCalled());
        expect(screen.queryByTestId("photo-warnings")).toBeNull();
        expect(screen.queryByTestId("photo-error")).toBeNull();
    });

    it("shows the server's refusal of a file in the field", async () => {
        const { onUpload } = mount("none");
        onUpload.mockRejectedValue(new MenuAdminApiError(415, null, "Only JPEG, PNG and WebP photos are accepted"));

        chooseFile(new File(["bytes"], "notes.pdf", { type: "application/pdf" }));

        expect((await screen.findByTestId("photo-error")).textContent).toBe("Only JPEG, PNG and WebP photos are accepted");
    });

    it("words a refusal that carries no message with the shared fallback", async () => {
        const { onUpload } = mount("none");
        onUpload.mockRejectedValue(new Error(""));

        chooseFile(new File(["bytes"], "x.png", { type: "image/png" }));

        expect((await screen.findByTestId("photo-error")).textContent).toBe("Request failed");
    });

    it("locks Upload and Remove while the field is disabled", () => {
        mount("uploaded", { withRemove: true, disabled: true });

        expect(screen.getByTestId("photo-upload").hasAttribute("disabled")).toBe(true);
        expect(screen.getByTestId("photo-remove").hasAttribute("disabled")).toBe(true);
    });
});

describe("MenuPhotoField: Remove", () => {
    it("offers Remove only when the caller gave an onRemove", () => {
        mount("uploaded");

        expect(screen.queryByTestId("photo-remove")).toBeNull();
    });

    it("labels the action Delete photo, with an icon", () => {
        mount("uploaded", { withRemove: true });

        const remove = screen.getByTestId("photo-remove");
        expect(remove.textContent).toBe("Delete photo");
        expect(remove.querySelector("svg")).not.toBeNull();
    });

    it("asks before deleting and calls onRemove only on Confirm", async () => {
        const { onRemove } = mount("uploaded", { withRemove: true });

        fireEvent.click(screen.getByTestId("photo-remove"));

        const sheet = await screen.findByTestId("photo-delete-confirm");
        expect(sheet.textContent).toContain("Delete photo?");
        expect(onRemove).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId("photo-delete-confirm-confirm"));

        expect(onRemove).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(screen.queryByTestId("photo-delete-confirm")).toBeNull());
    });

    it("calls nothing when the confirm is cancelled", async () => {
        const { onRemove } = mount("uploaded", { withRemove: true });

        fireEvent.click(screen.getByTestId("photo-remove"));
        await screen.findByTestId("photo-delete-confirm");
        fireEvent.click(screen.getByTestId("photo-delete-confirm-cancel"));

        await waitFor(() => expect(screen.queryByTestId("photo-delete-confirm")).toBeNull());
        expect(onRemove).not.toHaveBeenCalled();
        expect(screen.getByTestId("photo-remove")).toBeTruthy();
    });

    it("says the website may keep the built-in photo when the preview is built in", async () => {
        mount("builtIn", { withRemove: true });

        fireEvent.click(screen.getByTestId("photo-remove"));

        expect((await screen.findByTestId("photo-delete-confirm")).textContent).toContain(
            "The photo is removed when you save. The website may keep showing the built-in photo matched by name, but Keeta gets no photo."
        );
    });

    const PLAIN_SOURCES: PhotoSource[] = ["uploaded", "link"];

    it.each(PLAIN_SOURCES)("uses the plain message for an uploaded or linked photo (%s)", async source => {
        mount(source, { withRemove: true });

        fireEvent.click(screen.getByTestId("photo-remove"));

        const sheet = await screen.findByTestId("photo-delete-confirm");
        expect(sheet.textContent).toContain("The photo is removed when you save. You can upload a new one any time.");
        expect(sheet.textContent).not.toContain("built-in");
    });

    it("offers no Remove when there is no photo to remove, even with an onRemove", () => {
        mount("none", { withRemove: true });

        expect(screen.queryByTestId("photo-remove")).toBeNull();
    });

    it("cannot open the confirm while the field is disabled", () => {
        const { onRemove } = mount("builtIn", { withRemove: true, disabled: true });

        fireEvent.click(screen.getByTestId("photo-remove"));

        expect(screen.queryByTestId("photo-delete-confirm")).toBeNull();
        expect(onRemove).not.toHaveBeenCalled();
    });
});
