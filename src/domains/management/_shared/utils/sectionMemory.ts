import { logger } from "../../../../shared/utils/logger";

const COLLAPSED = "collapsed";
const EXPANDED = "expanded";

/**
 * Whether the owner left the section open. A stored "collapsed" folds it and a stored "expanded" opens it.
 * Nothing stored, any other value, or a browser that blocks storage read as `defaultExpanded`, which is open
 * unless the caller says otherwise, so a card is never hidden by accident. `storageKey` is used as given.
 */
export function readSectionExpanded(storageKey: string, defaultExpanded = true): boolean {
    try {
        const stored = window.localStorage.getItem(storageKey);
        if (stored === COLLAPSED) return false;
        if (stored === EXPANDED) return true;
        return defaultExpanded;
    } catch (err) {
        logger.warn(`Section "${storageKey}": local storage unreadable, using its default:`, err);
        return defaultExpanded;
    }
}

/** Remembers the owner's choice for this browser. A blocked storage drops it: the card still flips in memory. */
export function writeSectionExpanded(storageKey: string, expanded: boolean): void {
    try {
        window.localStorage.setItem(storageKey, expanded ? EXPANDED : COLLAPSED);
    } catch (err) {
        logger.warn(`Section "${storageKey}": local storage unwritable, the choice is not remembered:`, err);
    }
}
