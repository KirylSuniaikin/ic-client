import type { DisciplineZone } from "./types";

export type ScoreCopy = {
    zoneHints: Record<DisciplineZone, string>;
    howScoringWorks: { title: string; body: string };
};

// Q7: the owner's scoring text is pending. Empty strings make every consumer hide its element
// instead of showing invented policy wording.
export const SCORE_COPY: ScoreCopy = {
    zoneHints: { GREEN: "", YELLOW: "", ORANGE: "", RED: "" },
    howScoringWorks: { title: "", body: "" },
};
