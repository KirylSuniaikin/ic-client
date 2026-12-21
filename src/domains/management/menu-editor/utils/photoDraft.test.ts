import { describe, it, expect } from "@jest/globals";
import {
    CLEARED_PHOTO,
    UNCHANGED_PHOTO,
    addonPhotoPreview,
    hasStoredPhoto,
    itemPhotoPreview,
    photoRequestFields,
    uploadedPhoto,
} from "./photoDraft";
import type { PhotoDraft, PhotoPreview, PhotoSource } from "./photoDraft";
import { OWN_MENU_PHOTO_PATH } from "../../../../shared/utils/imageMap";
import { makeMenuPhoto } from "../menuEditorFixtures.testutil";

const OWN = `https://api.example.com${OWN_MENU_PHOTO_PATH}41.jpg`;
const OTHER_OWN = `https://api.example.com${OWN_MENU_PHOTO_PATH}57.webp`;
const LINK = "https://i.postimg.cc/abc123/legacy-photo.jpg";
// The bundled photo imageMap holds for "Margherita".
const MARGHERITA_PHOTO = "/menuImages/Margherita-Pizza.webp";

const UPLOADED: PhotoDraft = { photoId: 57, url: OTHER_OWN, clear: false };

describe("photoDraft: the draft", () => {
    it("starts unchanged, and Remove is a clear with nothing uploaded", () => {
        expect(UNCHANGED_PHOTO).toEqual({ photoId: null, url: null, clear: false });
        expect(CLEARED_PHOTO).toEqual({ photoId: null, url: null, clear: true });
    });

    it("keeps the id and the URL of an uploaded photo, and clears nothing", () => {
        expect(uploadedPhoto(makeMenuPhoto({ id: 57, url: OTHER_OWN }))).toEqual(UPLOADED);
    });
});

describe("itemPhotoPreview: what customers will see", () => {
    it("shows our own stored photo as uploaded", () => {
        expect(itemPhotoPreview("Truffle Pizza", OWN, UNCHANGED_PHOTO)).toEqual({ url: OWN, source: "uploaded" });
    });

    it("lets our photo win over the bundled photo of the same name", () => {
        expect(itemPhotoPreview("Margherita", OWN, UNCHANGED_PHOTO)).toEqual({ url: OWN, source: "uploaded" });
    });

    it("shows the bundled photo, matched by name, when nothing is stored", () => {
        expect(itemPhotoPreview("Margherita", null, UNCHANGED_PHOTO)).toEqual({ url: MARGHERITA_PHOTO, source: "builtIn" });
    });

    it("lets the bundled photo win over a legacy link, as the storefront does", () => {
        expect(itemPhotoPreview("Margherita", LINK, UNCHANGED_PHOTO)).toEqual({ url: MARGHERITA_PHOTO, source: "builtIn" });
    });

    it("shows a legacy link when the name has no bundled photo", () => {
        expect(itemPhotoPreview("Truffle Pizza", LINK, UNCHANGED_PHOTO)).toEqual({ url: LINK, source: "link" });
    });

    it("shows no photo when there is none, stored or bundled", () => {
        expect(itemPhotoPreview("Truffle Pizza", null, UNCHANGED_PHOTO)).toEqual({ url: null, source: "none" });
    });

    it("treats a blank stored link as no photo", () => {
        expect(itemPhotoPreview("Truffle Pizza", "   ", UNCHANGED_PHOTO)).toEqual({ url: null, source: "none" });
        expect(itemPhotoPreview("Margherita", "", UNCHANGED_PHOTO)).toEqual({ url: MARGHERITA_PHOTO, source: "builtIn" });
    });

    it("cleans the name the way the save will, and matches it case-sensitively, like the map", () => {
        expect(itemPhotoPreview("  Margherita  ", null, UNCHANGED_PHOTO).source).toBe("builtIn");
        expect(itemPhotoPreview("margherita", null, UNCHANGED_PHOTO).source).toBe("none");
    });

    it("shows a photo uploaded in this session over the stored one", () => {
        expect(itemPhotoPreview("Truffle Pizza", LINK, UPLOADED)).toEqual({ url: OTHER_OWN, source: "uploaded" });
        expect(itemPhotoPreview("Margherita", OWN, UPLOADED)).toEqual({ url: OTHER_OWN, source: "uploaded" });
    });

    it("reads an upload whose URL is not ours as a link, because that is how the apps will treat it", () => {
        const misconfigured: PhotoDraft = { photoId: 9, url: "https://cdn.example.com/photos/9.jpg", clear: false };

        expect(itemPhotoPreview("Truffle Pizza", null, misconfigured)).toEqual({ url: "https://cdn.example.com/photos/9.jpg", source: "link" });
    });

    it("falls back to what the name has once Remove clears the stored photo", () => {
        expect(itemPhotoPreview("Truffle Pizza", OWN, CLEARED_PHOTO)).toEqual({ url: null, source: "none" });
        expect(itemPhotoPreview("Truffle Pizza", LINK, CLEARED_PHOTO)).toEqual({ url: null, source: "none" });
        expect(itemPhotoPreview("Margherita", OWN, CLEARED_PHOTO)).toEqual({ url: MARGHERITA_PHOTO, source: "builtIn" });
    });

    it("lets an upload beat a Remove, whichever the draft says", () => {
        const both: PhotoDraft = { photoId: 57, url: OTHER_OWN, clear: true };

        expect(itemPhotoPreview("Truffle Pizza", OWN, both)).toEqual({ url: OTHER_OWN, source: "uploaded" });
    });
});

const ADDON_CASES: Array<[string, string | null, PhotoDraft, PhotoPreview]> = [
    ["our stored photo", OWN, UNCHANGED_PHOTO, { url: OWN, source: "uploaded" }],
    ["a stored link", LINK, UNCHANGED_PHOTO, { url: LINK, source: "link" }],
    ["a blank link", " ", UNCHANGED_PHOTO, { url: null, source: "none" }],
    ["nothing stored", null, UNCHANGED_PHOTO, { url: null, source: "none" }],
    ["an upload over a stored link", LINK, UPLOADED, { url: OTHER_OWN, source: "uploaded" }],
    ["a Remove of our photo", OWN, CLEARED_PHOTO, { url: null, source: "none" }],
    ["a Remove of a link", LINK, CLEARED_PHOTO, { url: null, source: "none" }],
];

describe("addonPhotoPreview: an extra or drizzle is shown raw", () => {
    it.each(ADDON_CASES)("shows %s", (_label, stored, draft, expected) => {
        expect(addonPhotoPreview(stored, draft)).toEqual(expected);
    });

    it("never reads a photo as built-in, not even one that is a bundled path", () => {
        const sources: PhotoSource[] = [
            addonPhotoPreview(null, UNCHANGED_PHOTO).source,
            addonPhotoPreview(MARGHERITA_PHOTO, UNCHANGED_PHOTO).source,
            addonPhotoPreview(LINK, UNCHANGED_PHOTO).source,
            addonPhotoPreview(OWN, UNCHANGED_PHOTO).source,
            addonPhotoPreview(OWN, CLEARED_PHOTO).source,
        ];

        expect(sources).not.toContain("builtIn");
    });

    it("lets an upload beat a Remove", () => {
        expect(addonPhotoPreview(OWN, { photoId: 57, url: OTHER_OWN, clear: true })).toEqual({ url: OTHER_OWN, source: "uploaded" });
    });
});

describe("hasStoredPhoto (S6)", () => {
    const STORED_CASES: Array<[string, string | null, PhotoDraft, boolean]> = [
        ["answers true for a stored link the built-in photo hides", LINK, UNCHANGED_PHOTO, true],
        ["answers true for our own upload", OWN, UNCHANGED_PHOTO, true],
        ["answers false for nothing stored", null, UNCHANGED_PHOTO, false],
        ["answers false for a blank stored link", "   ", UNCHANGED_PHOTO, false],
        ["answers false once Delete was confirmed", OWN, CLEARED_PHOTO, false],
        ["answers true for an upload over nothing stored", null, UPLOADED, true],
    ];

    it.each(STORED_CASES)("%s", (_label, stored, draft, expected) => {
        expect(hasStoredPhoto(stored, draft)).toBe(expected);
    });

    it("answers true for the stored link of a name whose preview is built in", () => {
        expect(itemPhotoPreview("Margherita", LINK, UNCHANGED_PHOTO).source).toBe("builtIn");
        expect(hasStoredPhoto(LINK, UNCHANGED_PHOTO)).toBe(true);
    });
});

describe("photoRequestFields", () => {
    it("keeps the stored photo when nothing was done", () => {
        expect(photoRequestFields(UNCHANGED_PHOTO)).toEqual({ photoId: null, clearPhoto: false });
    });

    it("sends the id of an uploaded photo", () => {
        expect(photoRequestFields(UPLOADED)).toEqual({ photoId: 57, clearPhoto: false });
    });

    it("clears the stored photo after a Remove, with no id", () => {
        expect(photoRequestFields(CLEARED_PHOTO)).toEqual({ photoId: null, clearPhoto: true });
    });

    it("sends the upload, not a clear, when the draft says both", () => {
        expect(photoRequestFields({ photoId: 57, url: OTHER_OWN, clear: true })).toEqual({ photoId: 57, clearPhoto: false });
    });

    it("follows the owner's last action: an upload after a Remove is an upload", () => {
        const afterRemoveThenUpload = uploadedPhoto(makeMenuPhoto({ id: 12 }));

        expect(photoRequestFields(afterRemoveThenUpload)).toEqual({ photoId: 12, clearPhoto: false });
    });
});
