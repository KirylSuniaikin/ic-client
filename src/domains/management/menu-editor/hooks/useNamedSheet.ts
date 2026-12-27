import { useCallback, useRef, useState } from "react";
import type { MutableRefObject } from "react";

export interface NamedSheetBody {
    /** The body mounted: its sheet starts over with these. */
    start: (title: string | null, namesOpen: boolean) => void;
    /** The name as typed; null while there is none, and the sheet shows its generic title. */
    setTitle: (title: string | null) => void;
    namesOpen: boolean;
    /** The body puts its guarded close here, so the X, Escape and a tap outside ask about unsaved changes too. */
    closeGuard: MutableRefObject<(() => void) | null>;
}

export interface UseNamedSheetResult {
    title: string | null;
    toggleNames: () => void;
    requestClose: () => void;
    body: NamedSheetBody;
}

/**
 * The part of a sheet's header that follows its body: the record's name as the title, the pencil that opens the name
 * fields, and a close that asks first. The body holds the draft and mounts only while the sheet is open.
 */
export function useNamedSheet(onClose: () => void): UseNamedSheetResult {
    const [title, setTitle] = useState<string | null>(null);
    const [namesOpen, setNamesOpen] = useState(false);
    const closeGuard = useRef<(() => void) | null>(null);
    const start = useCallback((nextTitle: string | null, open: boolean): void => {
        setTitle(nextTitle);
        setNamesOpen(open);
    }, []);
    const toggleNames = useCallback((): void => setNamesOpen(prev => !prev), []);
    return {
        title,
        toggleNames,
        requestClose: () => (closeGuard.current ?? onClose)(),
        body: { start, setTitle, namesOpen, closeGuard },
    };
}
