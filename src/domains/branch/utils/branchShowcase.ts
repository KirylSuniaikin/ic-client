import type { IBranch } from "../../management/inventory/types";

/**
 * A branch's photos and its "How to find us" note, for the branch list and the branch details sheet.
 *
 * The photos are not in this repository: they live in the media storage and belong to the branch in
 * the backend, which sends their addresses with every branch (`IBranch.photos`, in display order).
 * The first one is the cover: it is also the branch's thumbnail in the branch list. One photo alone
 * is shown as a single wide 16:9 card, cropped from the centre; several are 4:5 portrait cards
 * (export them as WebP, 640×800, at most ~60 KB each). Adding, removing or reordering photos is done
 * in the backend (`/api/branches/{branchId}/photos`) and needs no release of this site.
 *
 * No stock or placeholder photos: a branch without photos shows the finished no-photo layout (the
 * storefront roundel).
 *
 * The note is still configured here, by `branchNo` (branches.branch_number, the same on every
 * environment). It needs BOTH en and ar; the config test fails on an empty translation.
 */
export interface ShowcaseText {
    en: string;
    ar: string;
}

export interface BranchShowcase {
    findUs: ShowcaseText;
}

/** Keyed by branchNo (branches.branch_number). */
export const BRANCH_SHOWCASE: Readonly<Record<number, BranchShowcase>> = {};

/** What a branch has to show, already in the reader's language. */
export interface BranchShowcaseView {
    photos: readonly { src: string; alt: string | null }[];
    findUs: string | null;
}

/** Matched by prefix, the way branchDisplayName matches it, so `ar-BH` counts as Arabic. */
function pick(text: ShowcaseText, language: string): string {
    return language.startsWith("ar") ? text.ar : text.en;
}

/** Null for a branch with neither a photo nor a note. */
export function getBranchShowcase(
    branch: Pick<IBranch, "branchNo" | "photos">,
    language: string,
): BranchShowcaseView | null {
    // Blank addresses are dropped here, so a broken row can never render an empty card.
    const photos = (branch.photos ?? [])
        .filter((src) => src.trim().length > 0)
        .map((src) => ({ src, alt: null }));
    const entry = BRANCH_SHOWCASE[branch.branchNo];
    if (photos.length === 0 && entry === undefined) return null;

    return {
        photos,
        findUs: entry === undefined ? null : pick(entry.findUs, language),
    };
}
