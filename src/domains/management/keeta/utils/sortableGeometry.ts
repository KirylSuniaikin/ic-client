/**
 * The arithmetic of a dragged list row, kept free of the DOM so it is tested with plain numbers. Every
 * position is a viewport pixel measured when the drag began; the rows are listed in display order.
 */

/** One row measured when a drag starts. */
export interface RowBox {
    top: number;
    height: number;
}

/** How often the edge auto-scroll steps while a row is held near the edge of its scroller. */
export const EDGE_SCROLL_TICK_MS = 16;

// The task board's vertical tuning (useCardDrag): a roomy zone that grows with the window, and a speed
// that ramps up the closer the pointer gets to the edge.
const ZONE_MIN_PX = 72;
const ZONE_MAX_PX = 180;
const ZONE_RATIO = 0.22;
const MIN_STEP_PX = 6;
const MAX_STEP_PX = 28;

function hasRow(rows: readonly RowBox[], index: number): boolean {
    return Number.isInteger(index) && index >= 0 && index < rows.length;
}

function midpoint(row: RowBox): number {
    return row.top + row.height / 2;
}

/**
 * The place the dragged row `from` would take if dropped after moving `offset` px from where it started.
 * It moves on only once its leading edge is strictly past the midpoint of the row it meets, so covering
 * less than half of a neighbour moves nothing, whatever the rows' heights.
 */
export function dropIndex(rows: readonly RowBox[], from: number, offset: number): number {
    if (rows.length < 2 || offset === 0 || !hasRow(rows, from)) return from;
    let to = from;
    if (offset > 0) {
        const leadingEdge = rows[from].top + rows[from].height + offset;
        for (let index = from + 1; index < rows.length && leadingEdge > midpoint(rows[index]); index += 1) to = index;
    } else {
        const leadingEdge = rows[from].top + offset;
        for (let index = from - 1; index >= 0 && leadingEdge < midpoint(rows[index]); index -= 1) to = index;
    }
    return to;
}

/**
 * How far row `index` slides to open the gap for the dragged row `from` over place `to`: up by one pitch
 * for the rows it passes going down, down by one pitch for the rows it passes going up.
 */
export function rowShift(rows: readonly RowBox[], from: number, to: number, index: number): number {
    if (index === from || !hasRow(rows, from)) return 0;
    const gap = rows.length < 2 ? 0 : Math.max(0, rows[1].top - (rows[0].top + rows[0].height));
    const pitch = rows[from].height + gap;
    if (index > from && index <= to) return -pitch;
    if (index < from && index >= to) return pitch;
    return 0;
}

/**
 * Keeps the dragged row inside the list: its top never above the first row's top, its bottom never below
 * the last row's bottom. Otherwise it would cover the cards around the list or stretch the scroll area.
 */
export function clampOffset(rows: readonly RowBox[], from: number, offset: number): number {
    if (!hasRow(rows, from)) return 0;
    const row = rows[from];
    const last = rows[rows.length - 1];
    const lowest = rows[0].top - row.top;
    const highest = last.top + last.height - (row.top + row.height);
    return Math.min(Math.max(offset, lowest), highest);
}

/**
 * Pixels to scroll per tick for a pointer at `pointerY` over a scroller whose visible band runs from
 * `bandTop` to `bandBottom`: positive scrolls down, negative up, 0 away from both edges. The zone is
 * measured on the band rather than the window, so a small sheet keeps a dead middle.
 */
export function edgeScrollStep(pointerY: number, bandTop: number, bandBottom: number): number {
    const bandHeight = bandBottom - bandTop;
    if (bandHeight <= 0) return 0;
    const zone = Math.min(bandHeight / 3, Math.min(Math.max(ZONE_RATIO * bandHeight, ZONE_MIN_PX), ZONE_MAX_PX));
    const stepFor = (depth: number): number => MIN_STEP_PX + (MAX_STEP_PX - MIN_STEP_PX) * (Math.min(depth, zone) / zone);
    if (pointerY > bandBottom - zone) return stepFor(pointerY - (bandBottom - zone));
    if (pointerY < bandTop + zone) return -stepFor(bandTop + zone - pointerY);
    return 0;
}
