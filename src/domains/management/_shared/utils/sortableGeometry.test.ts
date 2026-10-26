import { describe, it, expect } from "@jest/globals";
import { moveItemTo } from "./listOrder";
import { EDGE_SCROLL_TICK_MS, clampOffset, dropIndex, edgeScrollStep, rowShift } from "./sortableGeometry";
import type { RowBox } from "./sortableGeometry";

// Four rows 50 px tall with an 8 px gap: tops 0, 58, 116 and 174.
const ROWS: RowBox[] = [
    { top: 0, height: 50 },
    { top: 58, height: 50 },
    { top: 116, height: 50 },
    { top: 174, height: 50 },
];

describe("dropIndex", () => {
    it("keeps the row where it is while less than half of the next one is covered", () => {
        expect(dropIndex(ROWS, 0, 30)).toBe(0);
    });

    it("does nothing when the leading edge is exactly at the half of the next row", () => {
        // 0 + 50 + 33 = 83, the midpoint of the row at 58 (58 + 25).
        expect(dropIndex(ROWS, 0, 33)).toBe(0);
    });

    it("moves down one place once the leading edge is past the half of the next row", () => {
        expect(dropIndex(ROWS, 0, 34)).toBe(1);
    });

    it("moves down two places when two rows are more than half covered", () => {
        expect(dropIndex(ROWS, 0, 116)).toBe(2);
    });

    it("stops at the last row however far the offset goes", () => {
        expect(dropIndex(ROWS, 0, 1000)).toBe(3);
    });

    it("moves up by the mirror rule, measuring the row's top edge", () => {
        expect(dropIndex(ROWS, 3, -116)).toBe(1);
        // 174 - 33 = 141, exactly the midpoint of the row at 116 (116 + 25), which does not count.
        expect(dropIndex(ROWS, 3, -33)).toBe(3);
        expect(dropIndex(ROWS, 3, -34)).toBe(2);
    });

    it("stops at the first row however far the offset goes up", () => {
        expect(dropIndex(ROWS, 2, -1000)).toBe(0);
    });

    it("stays put without any movement", () => {
        expect(dropIndex(ROWS, 1, 0)).toBe(1);
    });

    it("stays put without any movement even when the rows overlap", () => {
        // The second row's top is above the first row's midpoint, which a moved row would pass.
        const overlapping: RowBox[] = [
            { top: 0, height: 100 },
            { top: 10, height: 100 },
        ];

        expect(dropIndex(overlapping, 1, 0)).toBe(1);
    });

    it("stays put when there is no other row to pass", () => {
        expect(dropIndex([{ top: 0, height: 50 }], 0, 500)).toBe(0);
        expect(dropIndex([], 0, 500)).toBe(0);
    });

    it("works for rows of different heights", () => {
        const mixed: RowBox[] = [
            { top: 0, height: 80 },
            { top: 88, height: 50 },
            { top: 146, height: 50 },
        ];

        // 0 + 80 + 33 = 113, exactly the midpoint of the row at 88 (88 + 25).
        expect(dropIndex(mixed, 0, 33)).toBe(0);
        expect(dropIndex(mixed, 0, 34)).toBe(1);
    });

    it("measures a tall row below by its own midpoint", () => {
        const mixed: RowBox[] = [
            { top: 0, height: 50 },
            { top: 58, height: 100 },
        ];

        // 0 + 50 + 58 = 108, exactly the midpoint of the tall row (58 + 50).
        expect(dropIndex(mixed, 0, 58)).toBe(0);
        expect(dropIndex(mixed, 0, 59)).toBe(1);
    });

    it("gives the dragged row back for a place that is not in the list", () => {
        expect(dropIndex(ROWS, 9, 100)).toBe(9);
        expect(dropIndex(ROWS, -1, -100)).toBe(-1);
    });
});

describe("rowShift", () => {
    it("slides the rows a downward drag passes up by one pitch", () => {
        expect(rowShift(ROWS, 0, 2, 1)).toBe(-58);
        expect(rowShift(ROWS, 0, 2, 2)).toBe(-58);
    });

    it("leaves the rows beyond the drop place where they are", () => {
        expect(rowShift(ROWS, 0, 2, 3)).toBe(0);
    });

    it("never moves the dragged row itself", () => {
        expect(rowShift(ROWS, 0, 2, 0)).toBe(0);
    });

    it("slides the rows an upward drag passes down by one pitch", () => {
        expect(rowShift(ROWS, 3, 1, 1)).toBe(58);
        expect(rowShift(ROWS, 3, 1, 2)).toBe(58);
    });

    it("leaves the rows before the drop place where they are", () => {
        expect(rowShift(ROWS, 3, 1, 0)).toBe(0);
    });

    it("shifts nothing while the row would be dropped where it is", () => {
        expect([0, 1, 2, 3].map(index => rowShift(ROWS, 1, 1, index))).toEqual([0, 0, 0, 0]);
    });

    it("shifts nothing in a list of one row", () => {
        expect(rowShift([{ top: 0, height: 50 }], 0, 0, 0)).toBe(0);
    });

    it("uses the dragged row's own height for the pitch", () => {
        const mixed: RowBox[] = [
            { top: 0, height: 80 },
            { top: 88, height: 50 },
            { top: 146, height: 50 },
        ];

        // The 80 px row leaves a hole of its height plus the 8 px gap.
        expect(rowShift(mixed, 0, 1, 1)).toBe(-88);
        // The 50 px row rising over the first leaves 58.
        expect(rowShift(mixed, 2, 0, 0)).toBe(58);
    });

    it("treats overlapping rows as having no gap, never a negative one", () => {
        const overlapping: RowBox[] = [
            { top: 0, height: 50 },
            { top: 40, height: 50 },
        ];

        expect(rowShift(overlapping, 0, 1, 1)).toBe(-50);
    });
});

describe("clampOffset", () => {
    it("does not let the top go above the first row's top", () => {
        expect(clampOffset(ROWS, 0, -20)).toBe(0);
    });

    it("does not let the bottom go below the last row's bottom", () => {
        expect(clampOffset(ROWS, 0, 500)).toBe(174);
    });

    it("reaches the first row's top from further down the list", () => {
        expect(clampOffset(ROWS, 2, -200)).toBe(-116);
    });

    it("lets an offset inside the list through unchanged", () => {
        expect(clampOffset(ROWS, 1, 40)).toBe(40);
        expect(clampOffset(ROWS, 2, -40)).toBe(-40);
    });

    it("always gives 0 for a list of one row", () => {
        expect(clampOffset([{ top: 30, height: 50 }], 0, 400)).toBe(0);
        expect(clampOffset([{ top: 30, height: 50 }], 0, -400)).toBe(0);
    });

    it("gives 0 for a place that is not in the list", () => {
        expect(clampOffset(ROWS, 7, 100)).toBe(0);
    });
});

describe("edgeScrollStep", () => {
    describe("on a tall band (0 to 1000, a zone of 180 px)", () => {
        it("does not scroll in the middle", () => {
            expect(edgeScrollStep(500, 0, 1000)).toBe(0);
        });

        it("does not scroll at the line where the bottom zone begins", () => {
            expect(edgeScrollStep(820, 0, 1000)).toBe(0);
        });

        it("scrolls down faster the deeper the pointer is in the bottom zone", () => {
            expect(edgeScrollStep(910, 0, 1000)).toBeCloseTo(17, 6);
            expect(edgeScrollStep(1000, 0, 1000)).toBeCloseTo(28, 6);
        });

        it("does not go faster than the top speed beyond the edge", () => {
            expect(edgeScrollStep(1100, 0, 1000)).toBeCloseTo(28, 6);
        });

        it("scrolls up, mirrored, in the top zone", () => {
            expect(edgeScrollStep(0, 0, 1000)).toBeCloseTo(-28, 6);
            expect(edgeScrollStep(90, 0, 1000)).toBeCloseTo(-17, 6);
            expect(edgeScrollStep(-50, 0, 1000)).toBeCloseTo(-28, 6);
        });

        it("does not scroll at the line where the top zone ends", () => {
            expect(edgeScrollStep(180, 0, 1000)).toBe(0);
        });
    });

    describe("on a small band (100 to 400, a zone of 72 px)", () => {
        it("scrolls at the bottom edge and at the middle of the bottom zone", () => {
            expect(edgeScrollStep(400, 100, 400)).toBeCloseTo(28, 6);
            expect(edgeScrollStep(364, 100, 400)).toBeCloseTo(17, 6);
        });

        it("keeps a dead middle", () => {
            expect(edgeScrollStep(250, 100, 400)).toBe(0);
        });

        it("scrolls up near the top edge", () => {
            expect(edgeScrollStep(100, 100, 400)).toBeCloseTo(-28, 6);
        });
    });

    it("shrinks the zone to a third of a band too short for the minimum", () => {
        // A 90 px band: the zone is 30 px, not 72, so its middle third is quiet.
        expect(edgeScrollStep(45, 0, 90)).toBe(0);
        expect(edgeScrollStep(75, 0, 90)).toBeCloseTo(17, 6);
        expect(edgeScrollStep(15, 0, 90)).toBeCloseTo(-17, 6);
    });

    it("never scrolls a band with no height, wherever the pointer is", () => {
        expect(edgeScrollStep(100, 100, 100)).toBe(0);
        expect(edgeScrollStep(150, 100, 100)).toBe(0);
        expect(edgeScrollStep(50, 100, 100)).toBe(0);
        expect(edgeScrollStep(100, 200, 100)).toBe(0);
    });
});

describe("dropIndex, clampOffset and rowShift against the list they describe", () => {
    // Rows stacked from the first one's top with the gap the snapshot shows between its first two rows.
    function stackedTopsAfterMove(rows: readonly RowBox[], from: number, to: number): number[] {
        const gap = rows[1].top - (rows[0].top + rows[0].height);
        const tops: number[] = [];
        let top = rows[0].top;
        for (const index of moveItemTo(rows.map((_, position) => position), from, to)) {
            tops[index] = top;
            top += rows[index].height + gap;
        }
        return tops;
    }

    const layouts: ReadonlyArray<readonly [string, RowBox[]]> = [
        ["equal rows", ROWS],
        [
            "rows of different heights",
            [
                { top: 20, height: 80 },
                { top: 108, height: 50 },
                { top: 166, height: 120 },
                { top: 294, height: 50 },
            ],
        ],
    ];

    for (const [name, rows] of layouts) {
        for (let from = 0; from < rows.length; from += 1) {
            for (let to = 0; to < rows.length; to += 1) {
                if (to === from) continue;
                it(`${name}: row ${from} carried to place ${to} leaves every row where the reordered list puts it`, () => {
                    const tops = stackedTopsAfterMove(rows, from, to);
                    // The carried row is exactly in its new place: that is a stable drop, and inside the list.
                    const offset = tops[from] - rows[from].top;

                    expect(clampOffset(rows, from, offset)).toBe(offset);
                    expect(dropIndex(rows, from, offset)).toBe(to);
                    // The other rows slide to their places; the carried row is at its own, as just shown.
                    const places = rows.map((row, index) => (index === from ? tops[from] : row.top + rowShift(rows, from, to, index)));
                    expect(places).toEqual(tops);
                });
            }
        }
    }
});

describe("EDGE_SCROLL_TICK_MS", () => {
    it("is one frame at 60 Hz, as the task board's auto-scroll is", () => {
        expect(EDGE_SCROLL_TICK_MS).toBe(16);
    });
});
