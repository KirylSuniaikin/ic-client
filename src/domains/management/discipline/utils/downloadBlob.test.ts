import { jest, describe, it, expect, afterEach } from "@jest/globals";
import { DOWNLOAD_URL_LIFETIME_MS, downloadBlob } from "./downloadBlob";

describe("downloadBlob", () => {
    afterEach(() => {
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    it("creates an object URL, clicks a download anchor in the page, removes it and revokes the URL later", () => {
        jest.useFakeTimers();
        const blob = new Blob(["pdf"]);
        const createUrl = jest.fn<string, [Blob]>().mockReturnValue("blob:abc");
        const revokeUrl = jest.fn<void, [string]>();
        Object.defineProperty(URL, "createObjectURL", { value: createUrl, configurable: true, writable: true });
        Object.defineProperty(URL, "revokeObjectURL", { value: revokeUrl, configurable: true, writable: true });
        const clickedAnchors: HTMLAnchorElement[] = [];
        let attachedAtClick = false;
        jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
            clickedAnchors.push(this);
            attachedAtClick = document.body.contains(this);
        });

        downloadBlob(blob, "doc.pdf");

        expect(createUrl).toHaveBeenCalledWith(blob);
        expect(clickedAnchors).toHaveLength(1);
        const anchor = clickedAnchors[0];
        expect(anchor.download).toBe("doc.pdf");
        expect(anchor.href).toBe("blob:abc");
        expect(attachedAtClick).toBe(true);
        expect(document.body.contains(anchor)).toBe(false);
        // Not straight after the click: Safari starts the download asynchronously, and a URL
        // revoked by then is a failed download.
        expect(revokeUrl).not.toHaveBeenCalled();
        jest.advanceTimersByTime(DOWNLOAD_URL_LIFETIME_MS - 1);
        expect(revokeUrl).not.toHaveBeenCalled();
        jest.advanceTimersByTime(1);
        expect(revokeUrl).toHaveBeenCalledWith("blob:abc");
    });
});
