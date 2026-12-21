import { describe, it, expect, jest, beforeEach } from "@jest/globals";
import { downscaleImage } from "../../../../shared/utils/imageCompress";
import { compressReceiptImage, ImageDecodeError, NotAnImageError } from "./imageCompress";

jest.mock("../../../../shared/utils/imageCompress");

describe("compressReceiptImage", () => {
    beforeEach(() => jest.clearAllMocks());

    it("downscales to 1600px at 0.8 quality", async () => {
        const out = new Blob(["small"], { type: "image/jpeg" });
        jest.mocked(downscaleImage).mockResolvedValue(out);
        const file = new File(["raw"], "r.png", { type: "image/png" });

        await expect(compressReceiptImage(file)).resolves.toBe(out);
        expect(downscaleImage).toHaveBeenCalledWith(file, { maxEdge: 1600, quality: 0.8 });
    });

    it("wraps a bare Blob (camera capture) in a File", async () => {
        jest.mocked(downscaleImage).mockResolvedValue(new Blob(["s"]));
        await compressReceiptImage(new Blob(["raw"], { type: "image/jpeg" }));
        expect(jest.mocked(downscaleImage).mock.calls[0][0]).toBeInstanceOf(File);
    });

    it("rejects a non-image with a readable error and does not touch the canvas", async () => {
        const failure = compressReceiptImage(new File(["x"], "a.pdf", { type: "application/pdf" }));
        await expect(failure).rejects.toBeInstanceOf(NotAnImageError);
        await expect(failure).rejects.toThrow(/not a photo/);
        expect(downscaleImage).not.toHaveBeenCalled();
    });

    it("turns a decode failure into a readable error", async () => {
        jest.mocked(downscaleImage).mockRejectedValue(new Error("boom"));
        await expect(compressReceiptImage(new File(["x"], "a.jpg", { type: "image/jpeg" }))).rejects.toBeInstanceOf(ImageDecodeError);
    });
});
