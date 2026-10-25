import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { logger } from "../../../../shared/utils/logger";
import { readSectionExpanded, writeSectionExpanded } from "./sectionMemory";

function blockStorage(method: "getItem" | "setItem"): void {
    jest.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error("storage is blocked");
    });
}

// Browsers that deny storage outright (a blocked-cookies iframe, a locked-down Safari) throw on the
// `localStorage` property itself, before any getItem or setItem call.
function denyStorageAccess(): void {
    jest.spyOn(window, "localStorage", "get").mockImplementation(() => {
        throw new DOMException("The operation is insecure.", "SecurityError");
    });
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("readSectionExpanded", () => {
    it("reads a section nothing was stored for as open", () => {
        expect(readSectionExpanded("products")).toBe(true);
    });

    it("reads a stored 'collapsed' as folded", () => {
        window.localStorage.setItem("keetaAdmin.section.products", "collapsed");

        expect(readSectionExpanded("products")).toBe(false);
    });

    it("reads any other stored value as open, so a stray value never hides a card", () => {
        window.localStorage.setItem("keetaAdmin.section.products", "garbage");

        expect(readSectionExpanded("products")).toBe(true);
    });

    it("keeps one memory per section", () => {
        window.localStorage.setItem("keetaAdmin.section.products", "collapsed");

        expect(readSectionExpanded("categories")).toBe(true);
        expect(readSectionExpanded("syncHistory")).toBe(true);
    });

    it("reads as open, and says why, when the browser blocks storage", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        blockStorage("getItem");

        expect(readSectionExpanded("products")).toBe(true);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it("reads as open, and says why, when the browser denies access to storage itself", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        denyStorageAccess();

        expect(readSectionExpanded("products")).toBe(true);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it("says nothing when storage works", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);

        readSectionExpanded("products");

        expect(warn).not.toHaveBeenCalled();
    });
});

describe("writeSectionExpanded", () => {
    it("stores 'collapsed' and 'expanded' under keetaAdmin.section.<key>", () => {
        writeSectionExpanded("products", false);
        expect(window.localStorage.getItem("keetaAdmin.section.products")).toBe("collapsed");

        writeSectionExpanded("products", true);
        expect(window.localStorage.getItem("keetaAdmin.section.products")).toBe("expanded");
    });

    it("reads back what it wrote", () => {
        writeSectionExpanded("groups", false);
        expect(readSectionExpanded("groups")).toBe(false);

        writeSectionExpanded("groups", true);
        expect(readSectionExpanded("groups")).toBe(true);
    });

    it("drops the write, and says why, when the browser blocks storage", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        blockStorage("setItem");

        expect(() => writeSectionExpanded("products", false)).not.toThrow();
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it("drops the write, and says why, when the browser denies access to storage itself", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        denyStorageAccess();

        expect(() => writeSectionExpanded("products", false)).not.toThrow();
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it("says nothing when storage works", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);

        writeSectionExpanded("products", false);

        expect(warn).not.toHaveBeenCalled();
    });
});
