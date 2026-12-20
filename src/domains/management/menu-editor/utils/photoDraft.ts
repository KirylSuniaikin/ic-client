// What the owner did to a photo in this session, and what customers will see once it is saved. The
// storefront resolves an item's photo through menuPhotoFor (our own upload, else the bundled map by name,
// else a stored link), so the preview of an item goes through it too; extras and drizzles are rendered raw.
import { isOwnMenuPhoto, menuPhotoFor } from "../../../../shared/utils/imageMap";
import type { MenuPhotoTO } from "../types";
import { cleanName } from "./menuRules";

export type PhotoSource = "uploaded" | "builtIn" | "link" | "none";

/** Only this session's action on the photo; the photo already stored is not part of it. */
export interface PhotoDraft {
    /** The id POST /photos answered with; null when nothing was uploaded. */
    photoId: number | null;
    /** The uploaded photo's URL, for the preview. */
    url: string | null;
    /** Remove was pressed, so the save clears the stored photo. */
    clear: boolean;
}

/** `photoId: null` with `clear: false` keeps the stored photo; that is why `clear` exists. */
export const UNCHANGED_PHOTO: PhotoDraft = { photoId: null, url: null, clear: false };
export const CLEARED_PHOTO: PhotoDraft = { photoId: null, url: null, clear: true };

export function uploadedPhoto(photo: MenuPhotoTO): PhotoDraft {
    return { photoId: photo.id, url: photo.url, clear: false };
}

export interface PhotoPreview {
    url: string | null;
    source: PhotoSource;
}

// An upload in this session beats a Remove, which beats the stored photo.
function effectivePhoto(stored: string | null, draft: PhotoDraft): string | null {
    if (draft.photoId !== null) return draft.url;
    return draft.clear ? null : stored;
}

// A blank link is no photo: the apps would render an empty src.
function presentOrNull(url: string | null): string | null {
    return url !== null && url.trim() !== "" ? url : null;
}

/** An item's photo as customers will see it: ours, else the bundled photo of its name, else a stored link. */
export function itemPhotoPreview(name: string, stored: string | null, draft: PhotoDraft): PhotoPreview {
    const effective = presentOrNull(effectivePhoto(stored, draft));
    // Narrowed inside the conditional only: a stored link that is not ours must stay a candidate below.
    const own = isOwnMenuPhoto(effective) ? effective : null;
    if (own !== null) return { url: own, source: "uploaded" };
    const shown = menuPhotoFor(cleanName(name), effective ?? undefined);
    if (shown === undefined) return { url: null, source: "none" };
    // The map wins over a legacy link, so a shown photo that is not the stored link came from the map.
    return { url: shown, source: shown === effective ? "link" : "builtIn" };
}

/** An extra's or drizzle's photo: the storefront renders it raw, so there is no built-in one. */
export function addonPhotoPreview(stored: string | null, draft: PhotoDraft): PhotoPreview {
    const effective = presentOrNull(effectivePhoto(stored, draft));
    if (effective === null) return { url: null, source: "none" };
    return { url: effective, source: isOwnMenuPhoto(effective) ? "uploaded" : "link" };
}

/**
 * S6: Delete is offered whenever a photo is stored after this session's draft, even when the bundled photo of the
 * name hides it in the preview, because Keeta is still sent the stored photo.
 */
export function hasStoredPhoto(stored: string | null, draft: PhotoDraft): boolean {
    return presentOrNull(effectivePhoto(stored, draft)) !== null;
}

export function photoRequestFields(draft: PhotoDraft): { photoId: number | null; clearPhoto: boolean } {
    if (draft.photoId !== null) return { photoId: draft.photoId, clearPhoto: false };
    return { photoId: null, clearPhoto: draft.clear };
}
