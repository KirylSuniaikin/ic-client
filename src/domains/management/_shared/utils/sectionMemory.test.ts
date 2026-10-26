import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { logger } from "../../../../shared/utils/logger";
import { readSectionExpanded, writeSectionExpanded } from "./sectionMemory";

const PRODUCTS = "keetaAdmin.section.products";
const CATEGORIES = "keetaAdmin.section.categories";
const SYNC_HISTORY = "keetaAdmin.section.syncHistory";
const GROUPS = "keetaAdmin.section.groups";
// A key of another family: the module knows no prefix, so any key works.
const ITEMS = "menuAdmin.section.items";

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
        expect(readSectionExpanded(PRODUCTS)).toBe(true);
    });

    it("reads a stored 'collapsed' as folded", () => {
        window.localStorage.setItem(PRODUCTS, "collapsed");

        expect(readSectionExpanded(PRODUCTS)).toBe(false);
    });

    it("reads a stored 'expanded' as open", () => {
        window.localStorage.setItem(PRODUCTS, "expanded");

        expect(readSectionExpanded(PRODUCTS)).toBe(true);
    });

    it("reads any other stored value as open, so a stray value never hides a card", () => {
        window.localStorage.setItem(PRODUCTS, "garbage");

        expect(readSectionExpanded(PRODUCTS)).toBe(true);
    });

    it("keeps one memory per section", () => {
        window.localStorage.setItem(PRODUCTS, "collapsed");

        expect(readSectionExpanded(CATEGORIES)).toBe(true);
        expect(readSectionExpanded(SYNC_HISTORY)).toBe(true);
    });

    it("uses the key exactly as given, so a key of another family works and nothing is prefixed", () => {
        window.localStorage.setItem(ITEMS, "collapsed");

        expect(readSectionExpanded(ITEMS)).toBe(false);
        // The same tail under another family, and the bare tail, are other memories.
        expect(readSectionExpanded("keetaAdmin.section.items")).toBe(true);
        expect(readSectionExpanded("items")).toBe(true);
    });

    it("reads as open, and says why, when the browser blocks storage", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        blockStorage("getItem");

        expect(readSectionExpanded(PRODUCTS)).toBe(true);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it("reads as open, and says why, when the browser denies access to storage itself", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        denyStorageAccess();

        expect(readSectionExpanded(PRODUCTS)).toBe(true);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it("names the key it could not read in the warning, and does not name the Keeta screen", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        blockStorage("getItem");

        readSectionExpanded(ITEMS);

        expect(warn).toHaveBeenCalledWith(expect.stringContaining(`"${ITEMS}"`), expect.anything());
        expect(warn.mock.calls[0][0]).not.toMatch(/keeta/i);
    });

    it("says nothing when storage works", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);

        readSectionExpanded(PRODUCTS);

        expect(warn).not.toHaveBeenCalled();
    });
});

describe("readSectionExpanded: when the default is folded", () => {
    it("reads a section nothing was stored for as folded", () => {
        expect(readSectionExpanded(ITEMS, false)).toBe(false);
    });

    it("reads a stored 'expanded' as open", () => {
        window.localStorage.setItem(ITEMS, "expanded");

        expect(readSectionExpanded(ITEMS, false)).toBe(true);
    });

    it("reads a stored 'collapsed' as folded", () => {
        window.localStorage.setItem(ITEMS, "collapsed");

        expect(readSectionExpanded(ITEMS, false)).toBe(false);
    });

    it("reads any other stored value as folded", () => {
        window.localStorage.setItem(ITEMS, "garbage");

        expect(readSectionExpanded(ITEMS, false)).toBe(false);
    });

    it("reads as folded, and says why once, when the browser blocks storage", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        blockStorage("getItem");

        expect(readSectionExpanded(ITEMS, false)).toBe(false);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it("reads as folded, and says why once, when the browser denies access to storage itself", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        denyStorageAccess();

        expect(readSectionExpanded(ITEMS, false)).toBe(false);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it("reads like the open default when it is given true", () => {
        expect(readSectionExpanded(ITEMS, true)).toBe(true);

        window.localStorage.setItem(ITEMS, "garbage");
        expect(readSectionExpanded(ITEMS, true)).toBe(true);
    });
});

describe("writeSectionExpanded", () => {
    it("stores 'collapsed' and 'expanded' under the key it is given", () => {
        writeSectionExpanded(PRODUCTS, false);
        expect(window.localStorage.getItem(PRODUCTS)).toBe("collapsed");

        writeSectionExpanded(PRODUCTS, true);
        expect(window.localStorage.getItem(PRODUCTS)).toBe("expanded");
    });

    it("stores under the key exactly as given, whatever its family, and nowhere else", () => {
        writeSectionExpanded(ITEMS, false);

        expect(window.localStorage.getItem(ITEMS)).toBe("collapsed");
        expect(window.localStorage).toHaveLength(1);
    });

    it("reads back what it wrote", () => {
        writeSectionExpanded(GROUPS, false);
        expect(readSectionExpanded(GROUPS)).toBe(false);

        writeSectionExpanded(GROUPS, true);
        expect(readSectionExpanded(GROUPS)).toBe(true);
    });

    it("reads back what it wrote when the default is folded", () => {
        writeSectionExpanded(ITEMS, true);
        expect(readSectionExpanded(ITEMS, false)).toBe(true);

        writeSectionExpanded(ITEMS, false);
        expect(readSectionExpanded(ITEMS, false)).toBe(false);
    });

    it("drops the write, and says why, when the browser blocks storage", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        blockStorage("setItem");

        expect(() => writeSectionExpanded(PRODUCTS, false)).not.toThrow();
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it("drops the write, and says why, when the browser denies access to storage itself", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        denyStorageAccess();

        expect(() => writeSectionExpanded(PRODUCTS, false)).not.toThrow();
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it("names the key it could not write in the warning, and does not name the Keeta screen", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        blockStorage("setItem");

        writeSectionExpanded(ITEMS, false);

        expect(warn).toHaveBeenCalledWith(expect.stringContaining(`"${ITEMS}"`), expect.anything());
        expect(warn.mock.calls[0][0]).not.toMatch(/keeta/i);
    });

    it("says nothing when storage works", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);

        writeSectionExpanded(PRODUCTS, false);

        expect(warn).not.toHaveBeenCalled();
    });
});

describe("the warning when storage fails", () => {
    // Every way the browser can refuse, on the read side and on the write side, ends in the same one warning.
    it.each([
        ["a blocked getItem on a read", () => blockStorage("getItem"), () => readSectionExpanded(ITEMS)],
        ["a denied localStorage on a read", denyStorageAccess, () => readSectionExpanded(ITEMS)],
        ["a blocked setItem on a write", () => blockStorage("setItem"), () => writeSectionExpanded(ITEMS, false)],
        ["a denied localStorage on a write", denyStorageAccess, () => writeSectionExpanded(ITEMS, false)],
    ])("is logged once, names the key and not the Keeta screen, for %s", (_label: string, breakStorage: () => void, attempt: () => void) => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        breakStorage();

        expect(attempt).not.toThrow();

        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining(`"${ITEMS}"`), expect.anything());
        expect(warn.mock.calls[0][0]).not.toMatch(/keeta/i);
    });
});
