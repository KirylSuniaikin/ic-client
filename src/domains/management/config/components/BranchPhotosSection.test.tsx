import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";

import BranchPhotosSection, { MAX_BRANCH_PHOTOS } from "./BranchPhotosSection";
import {
    deleteBranchPhoto,
    fetchBranchPhotos,
    reorderBranchPhotos,
    uploadBranchPhoto,
} from "../../../../shared/api/management";
import type { BranchPhotoTO } from "../../../../shared/api/management";
import { downscaleImage } from "../../../../shared/utils/imageCompress";

jest.mock("../../../../shared/api/management");
jest.mock("../../../../shared/utils/imageCompress");

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

const mockFetch = jest.mocked(fetchBranchPhotos);
const mockUpload = jest.mocked(uploadBranchPhoto);
const mockDelete = jest.mocked(deleteBranchPhoto);
const mockReorder = jest.mocked(reorderBranchPhotos);
const mockDownscale = jest.mocked(downscaleImage);

const CDN = "https://media.test/ic-pizza/branches/1";
const A: BranchPhotoTO = { id: 1, url: `${CDN}/a.webp` };
const B: BranchPhotoTO = { id: 2, url: `${CDN}/b.webp` };
const C: BranchPhotoTO = { id: 3, url: `${CDN}/c.webp` };
const COMPRESSED = new Blob(["small"], { type: "image/jpeg" });

/** jsdom has no matchMedia and ignores widths; the section must work the same at both. */
function setViewport(width: number): void {
    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: width });
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches: width < 600,
            media: query,
            onchange: null,
            addListener: (): void => {},
            removeListener: (): void => {},
            addEventListener: (): void => {},
            removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

function shownUrls(): (string | null)[] {
    return within(screen.getByRole("list", { name: "Branch photos" }))
        .getAllByRole("img")
        .map((image) => image.getAttribute("src"));
}

async function renderLoaded(photos: BranchPhotoTO[]): Promise<void> {
    mockFetch.mockResolvedValue(photos);
    render(<BranchPhotosSection branchId="b1" />);
    await waitFor(() => expect(screen.getByTestId("branch-photos-count")).toBeTruthy());
}

function pickFile(): void {
    const file = new File(["raw"], "front.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByTestId("branch-photo-input"), { target: { files: [file] } });
}

beforeEach(() => {
    mockFetch.mockReset();
    mockUpload.mockReset();
    mockDelete.mockReset();
    mockReorder.mockReset();
    mockDownscale.mockReset();
    mockDownscale.mockResolvedValue(COMPRESSED);
});

describe.each([
    ["phone", 390],
    ["desktop", 1280],
])("BranchPhotosSection at %s width", (_label, width) => {
    beforeEach(() => setViewport(width));

    it("shows the branch's photos in order and marks the first as the cover", async () => {
        await renderLoaded([A, B]);

        expect(mockFetch).toHaveBeenCalledWith("b1");
        expect(shownUrls()).toEqual([A.url, B.url]);
        expect(within(screen.getByTestId("branch-photo-1")).getByText("Cover")).toBeTruthy();
        expect(within(screen.getByTestId("branch-photo-2")).queryByText("Cover")).toBeNull();
        expect(screen.getByTestId("branch-photos-count").textContent).toBe(`2/${MAX_BRANCH_PHOTOS}`);
    });

    it("says so when the branch has no photos", async () => {
        await renderLoaded([]);

        expect(screen.getByText("No photos yet")).toBeTruthy();
        expect(screen.queryByRole("list", { name: "Branch photos" })).toBeNull();
    });

    it("compresses a picked file, uploads it for this branch and appends it", async () => {
        mockUpload.mockResolvedValue(C);
        await renderLoaded([A]);

        pickFile();

        await waitFor(() => expect(shownUrls()).toEqual([A.url, C.url]));
        expect(mockDownscale).toHaveBeenCalledTimes(1);
        expect(mockUpload).toHaveBeenCalledWith("b1", COMPRESSED);
    });

    it("shows the server's reason when an upload is refused, and keeps the photos", async () => {
        mockUpload.mockRejectedValue(new Error("Image is larger than the 2MB limit"));
        await renderLoaded([A]);

        pickFile();

        await waitFor(() => expect(screen.getByRole("alert").textContent)
            .toBe("Could not add the photo: Image is larger than the 2MB limit"));
        expect(shownUrls()).toEqual([A.url]);
    });

    it("deletes only after the delete is confirmed on the tile", async () => {
        mockDelete.mockResolvedValue(undefined);
        await renderLoaded([A, B]);

        fireEvent.click(screen.getByRole("button", { name: "Delete photo 2" }));
        expect(mockDelete).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "Confirm deleting photo 2" }));

        await waitFor(() => expect(shownUrls()).toEqual([A.url]));
        expect(mockDelete).toHaveBeenCalledWith("b1", 2);
    });

    it("keeps the photo when the delete is not confirmed", async () => {
        await renderLoaded([A, B]);

        fireEvent.click(screen.getByRole("button", { name: "Delete photo 2" }));
        fireEvent.click(screen.getByRole("button", { name: "Keep photo 2" }));

        expect(mockDelete).not.toHaveBeenCalled();
        expect(shownUrls()).toEqual([A.url, B.url]);
        expect(screen.getByRole("button", { name: "Delete photo 2" })).toBeTruthy();
    });

    it("keeps the photo and says why when the delete fails", async () => {
        mockDelete.mockRejectedValue(new Error("the server had a problem — try again in a minute"));
        await renderLoaded([A, B]);

        fireEvent.click(screen.getByRole("button", { name: "Delete photo 1" }));
        fireEvent.click(screen.getByRole("button", { name: "Confirm deleting photo 1" }));

        await waitFor(() => expect(screen.getByRole("alert").textContent)
            .toBe("Could not delete the photo: the server had a problem — try again in a minute"));
        expect(shownUrls()).toEqual([A.url, B.url]);
    });

    it("moves a photo earlier and saves the whole new order", async () => {
        mockReorder.mockResolvedValue([A, C, B]);
        await renderLoaded([A, B, C]);

        fireEvent.click(screen.getByRole("button", { name: "Move photo 3 earlier" }));

        await waitFor(() => expect(mockReorder).toHaveBeenCalledWith("b1", [1, 3, 2]));
        await waitFor(() => expect(shownUrls()).toEqual([A.url, C.url, B.url]));
    });

    it("puts the photos back when the new order cannot be saved", async () => {
        mockReorder.mockRejectedValue(new Error("the server refused it (error 400)"));
        await renderLoaded([A, B]);

        fireEvent.click(screen.getByRole("button", { name: "Move photo 1 later" }));

        await waitFor(() => expect(screen.getByRole("alert").textContent)
            .toBe("Could not change the order: the server refused it (error 400)"));
        expect(shownUrls()).toEqual([A.url, B.url]);
    });

    it("cannot move the first photo earlier or the last one later", async () => {
        await renderLoaded([A, B]);

        expect(screen.getByRole("button", { name: "Move photo 1 earlier" }).hasAttribute("disabled")).toBe(true);
        expect(screen.getByRole("button", { name: "Move photo 2 later" }).hasAttribute("disabled")).toBe(true);
        expect(screen.getByRole("button", { name: "Move photo 1 later" }).hasAttribute("disabled")).toBe(false);
    });

    it("stops offering Add photo once the branch has the maximum", async () => {
        await renderLoaded(Array.from({ length: MAX_BRANCH_PHOTOS }, (_, index) => ({
            id: index + 1, url: `${CDN}/${index + 1}.webp`,
        })));

        expect(screen.getByRole("button", { name: "Add photo" }).hasAttribute("disabled")).toBe(true);
    });

    it("says so when the photos cannot be loaded", async () => {
        mockFetch.mockRejectedValue(new Error("you don't have permission to change this branch's photos"));
        render(<BranchPhotosSection branchId="b1" />);

        await waitFor(() => expect(screen.getByRole("alert").textContent)
            .toBe("Could not load the photos: you don't have permission to change this branch's photos"));
        expect(screen.getByRole("button", { name: "Add photo" }).hasAttribute("disabled")).toBe(true);
    });

    it("loads the other branch's photos when the branch changes", async () => {
        mockFetch.mockResolvedValueOnce([A]).mockResolvedValueOnce([B]);
        const view = render(<BranchPhotosSection branchId="b1" />);
        await waitFor(() => expect(shownUrls()).toEqual([A.url]));

        view.rerender(<BranchPhotosSection branchId="b2" />);

        await waitFor(() => expect(shownUrls()).toEqual([B.url]));
        expect(mockFetch).toHaveBeenLastCalledWith("b2");
    });
});
