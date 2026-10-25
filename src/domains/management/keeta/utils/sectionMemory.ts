import { logger } from "../../../../shared/utils/logger";

/** One key per card of the Menu tab that folds. */
export type KeetaSectionKey = "categories" | "products" | "groups" | "sync" | "syncHistory";

const STORAGE_PREFIX = "keetaAdmin.section.";
const COLLAPSED = "collapsed";
const EXPANDED = "expanded";

function storageKey(key: KeetaSectionKey): string {
    return `${STORAGE_PREFIX}${key}`;
}

/**
 * Whether the owner left the section open. Only a stored "collapsed" folds it: nothing stored, any other
 * value, or a browser that blocks storage all read as open, so a card is never hidden by accident.
 */
export function readSectionExpanded(key: KeetaSectionKey): boolean {
    try {
        return window.localStorage.getItem(storageKey(key)) !== COLLAPSED;
    } catch (err) {
        logger.warn(`Keeta menu section "${key}": local storage unreadable, showing it open:`, err);
        return true;
    }
}

/** Remembers the owner's choice for this browser. A blocked storage drops it: the card still flips in memory. */
export function writeSectionExpanded(key: KeetaSectionKey, expanded: boolean): void {
    try {
        window.localStorage.setItem(storageKey(key), expanded ? EXPANDED : COLLAPSED);
    } catch (err) {
        logger.warn(`Keeta menu section "${key}": local storage unwritable, the choice is not remembered:`, err);
    }
}
