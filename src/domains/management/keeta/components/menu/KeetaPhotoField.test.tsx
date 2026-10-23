import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaPhotoField } from "./KeetaPhotoField";
import { KeetaApiError } from "../../types";
import type { KeetaPhotoResultTO, KeetaProductPhoto, KeetaProductTO } from "../../types";
import { makePhotoResult, makeProduct } from "../../keetaCatalogFixtures.testutil";

const NO_PHOTO: KeetaProductPhoto = { pictureUrl: null, pictureOverrideUrl: null, pictureRemoved: false };
const UPLOADED_PHOTO: KeetaProductPhoto = {
    pictureUrl: "https://img.example/old.jpg",
    pictureOverrideUrl: "https://img.example/old.jpg",
    pictureRemoved: false,
};
const FILE = new File(["bytes"], "pizza.jpg", { type: "image/jpeg" });

function renderField(initial: KeetaProductPhoto, overrides: { upload?: (file: File) => Promise<KeetaPhotoResultTO>; remove?: () => Promise<KeetaProductTO> } = {}) {
    const onUpload = jest.fn(overrides.upload ?? (async () => makePhotoResult()));
    const onRemove = jest.fn(overrides.remove ?? (async () => makeProduct({ pictureRemoved: true })));
    render(<KeetaPhotoField initial={initial} onUpload={onUpload} onRemove={onRemove} />);
    return { onUpload, onRemove };
}

function choose(file: File): void {
    fireEvent.change(screen.getByTestId("keeta-photo-input"), { target: { files: [file] } });
}

describe("KeetaPhotoField: what it shows", () => {
    it("offers only JPEG, PNG and WebP", () => {
        renderField(NO_PHOTO);

        expect(screen.getByTestId("keeta-photo-input").getAttribute("accept")).toBe("image/jpeg,image/png,image/webp");
    });

    it("shows a placeholder and no remove button when the product has no photo", () => {
        renderField(NO_PHOTO);

        expect(screen.getByTestId("keeta-photo-placeholder")).toBeTruthy();
        expect(screen.getByTestId("keeta-photo-source").textContent).toBe("No photo");
        expect(screen.queryByTestId("keeta-photo-remove")).toBeNull();
        expect(screen.getByTestId("keeta-photo-upload").textContent).toBe("Upload photo");
    });

    it("says an uploaded photo is on Keeta", () => {
        renderField(UPLOADED_PHOTO);

        expect(screen.getByTestId("keeta-photo-thumb").getAttribute("src")).toBe("https://img.example/old.jpg");
        expect(screen.getByTestId("keeta-photo-source").textContent).toBe("Uploaded to Keeta");
        expect(screen.getByTestId("keeta-photo-upload").textContent).toBe("Replace photo");
    });

    it("says an inherited photo comes from the web menu", () => {
        renderField({ pictureUrl: "https://postimg.example/web.jpg", pictureOverrideUrl: null, pictureRemoved: false });

        expect(screen.getByTestId("keeta-photo-source").textContent).toBe("From the web menu");
        expect(screen.getByTestId("keeta-photo-thumb").getAttribute("src")).toBe("https://postimg.example/web.jpg");
    });

    it("shows a removed photo as removed, with no picture", () => {
        renderField({ pictureUrl: null, pictureOverrideUrl: null, pictureRemoved: true });

        expect(screen.getByTestId("keeta-photo-source").textContent).toBe("Removed: Keeta is sent no photo");
        expect(screen.queryByTestId("keeta-photo-thumb")).toBeNull();
        expect(screen.queryByTestId("keeta-photo-remove")).toBeNull();
    });
});

describe("KeetaPhotoField: upload", () => {
    it("sends the chosen file and shows the new photo with Keeta's acceptance", async () => {
        const { onUpload } = renderField(NO_PHOTO);

        choose(FILE);

        await waitFor(() => expect(screen.getByTestId("keeta-photo-thumb").getAttribute("src")).toBe("https://img.example/uploaded.jpg"));
        expect(onUpload).toHaveBeenCalledWith(FILE);
        expect(screen.getByTestId("keeta-photo-source").textContent).toBe("Uploaded to Keeta");
        expect(screen.getByTestId("keeta-photo-result").textContent).toContain("Photo uploaded to Keeta.");
    });

    it("shows what Keeta says about an acceptable photo, such as that it will be cropped", async () => {
        renderField(NO_PHOTO, { upload: async () => makePhotoResult({ warnings: ["Keeta crops photos to 4:3"] }) });

        choose(FILE);

        expect((await screen.findByTestId("keeta-photo-warnings")).textContent).toContain("Keeta crops photos to 4:3");
    });

    it("reports a photo already on file without changing the thumbnail", async () => {
        renderField(UPLOADED_PHOTO, {
            upload: async () => makePhotoResult({ outcome: "UNCHANGED", pictureUrl: "https://img.example/old.jpg" }),
        });

        choose(FILE);

        expect((await screen.findByTestId("keeta-photo-result")).textContent).toContain("already on file");
        expect(screen.getByTestId("keeta-photo-thumb").getAttribute("src")).toBe("https://img.example/old.jpg");
    });

    it("shows Keeta's code and message when Keeta rejects the photo, and keeps the old photo", async () => {
        renderField(UPLOADED_PHOTO, {
            upload: async () =>
                makePhotoResult({ outcome: "KEETA_REJECTED", pictureUrl: null, keetaCode: 107000711, keetaMessage: "Picture size is too small" }),
        });

        choose(FILE);

        const notice = await screen.findByTestId("keeta-photo-result");
        expect(notice.textContent).toContain("Keeta refused the request.");
        expect(notice.textContent).toContain("Keeta answered 107000711: Picture size is too small");
        expect(screen.getByTestId("keeta-photo-thumb").getAttribute("src")).toBe("https://img.example/old.jpg");
    });

    it("shows the backend's DISABLED answer when the integration is off", async () => {
        renderField(NO_PHOTO, { upload: async () => makePhotoResult({ outcome: "DISABLED", pictureUrl: null }) });

        choose(FILE);

        expect((await screen.findByTestId("keeta-photo-result")).textContent).toContain("The Keeta integration is switched off, so nothing was sent.");
        expect(screen.queryByTestId("keeta-photo-thumb")).toBeNull();
    });

    it("shows the message of a photo the server refused before any upload, such as one too small", async () => {
        renderField(NO_PHOTO, {
            upload: async () => {
                throw new KeetaApiError("The photo is 300×200; Keeta needs at least 600×450", 422);
            },
        });

        choose(FILE);

        expect((await screen.findByTestId("keeta-photo-error")).textContent).toContain("The photo is 300×200; Keeta needs at least 600×450");
        expect(screen.queryByTestId("keeta-photo-thumb")).toBeNull();
    });

    it("sends a file over 5 MB anyway and shows the server's answer", async () => {
        const big = new File([new Uint8Array(6 * 1024 * 1024)], "big.jpg", { type: "image/jpeg" });
        const { onUpload } = renderField(NO_PHOTO, {
            upload: async () => {
                throw new KeetaApiError("The photo is larger than 5 MB", 400);
            },
        });

        choose(big);

        expect((await screen.findByTestId("keeta-photo-error")).textContent).toContain("The photo is larger than 5 MB");
        expect(onUpload).toHaveBeenCalledWith(big);
    });

    it("disables both buttons while an upload is running", async () => {
        let finish: (result: KeetaPhotoResultTO) => void = () => undefined;
        renderField(UPLOADED_PHOTO, { upload: () => new Promise<KeetaPhotoResultTO>(resolve => { finish = resolve; }) });

        choose(FILE);

        await waitFor(() => expect((screen.getByTestId("keeta-photo-upload") as HTMLButtonElement).disabled).toBe(true));
        expect((screen.getByTestId("keeta-photo-remove") as HTMLButtonElement).disabled).toBe(true);
        finish(makePhotoResult());
        await waitFor(() => expect((screen.getByTestId("keeta-photo-upload") as HTMLButtonElement).disabled).toBe(false));
    });
});

describe("KeetaPhotoField: remove", () => {
    it("calls the API and shows the removed state", async () => {
        const { onRemove } = renderField(UPLOADED_PHOTO);

        fireEvent.click(screen.getByTestId("keeta-photo-remove"));

        await waitFor(() => expect(screen.getByTestId("keeta-photo-source").textContent).toBe("Removed: Keeta is sent no photo"));
        expect(onRemove).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("keeta-photo-thumb")).toBeNull();
    });

    it("shows the server's refusal and keeps the photo when the remove fails", async () => {
        renderField(UPLOADED_PHOTO, {
            remove: async () => {
                throw new KeetaApiError("Product 11 not found", 404);
            },
        });

        fireEvent.click(screen.getByTestId("keeta-photo-remove"));

        expect((await screen.findByTestId("keeta-photo-error")).textContent).toContain("Product 11 not found");
        expect(screen.getByTestId("keeta-photo-thumb")).toBeTruthy();
    });
});
