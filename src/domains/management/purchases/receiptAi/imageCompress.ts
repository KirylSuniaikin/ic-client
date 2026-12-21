import { downscaleImage } from "../../../../shared/utils/imageCompress";

export const RECEIPT_MAX_EDGE = 1600;
export const RECEIPT_JPEG_QUALITY = 0.8;

export class NotAnImageError extends Error {
    constructor() {
        super("That file is not a photo. Please choose a JPG, PNG or WebP image.");
        this.name = "NotAnImageError";
    }
}

export class ImageDecodeError extends Error {
    constructor() {
        super("We couldn't open that image. Please try another photo.");
        this.name = "ImageDecodeError";
    }
}

/**
 * Prepares a receipt photo for the AI and for storage: longest side 1600px, JPEG quality 0.8, EXIF
 * orientation honoured (all done by the shared downscaler). Rejects anything that is not an image
 * with a message fit to show the user.
 */
export async function compressReceiptImage(file: Blob): Promise<Blob> {
    if (!file.type.startsWith("image/")) throw new NotAnImageError();
    const asFile = file instanceof File ? file : new File([file], "receipt.jpg", { type: file.type });
    try {
        return await downscaleImage(asFile, { maxEdge: RECEIPT_MAX_EDGE, quality: RECEIPT_JPEG_QUALITY });
    } catch {
        throw new ImageDecodeError();
    }
}
