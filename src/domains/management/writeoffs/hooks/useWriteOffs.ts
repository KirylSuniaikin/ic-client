import { useCallback, useEffect, useRef, useState } from "react";
import { logger } from "../../../../shared/utils/logger";
import { createWriteOff, deleteWriteOff, fetchWriteOffPicker } from "../../../../shared/api/management";
import type { CreateWriteOffRequest, WriteOffPickerTO, WriteOffTO } from "../types";

export interface UseWriteOffsResult {
    picker: WriteOffPickerTO | null;
    error: string | null;        // already prefixed
    clearError: () => void;
    create: (request: CreateWriteOffRequest) => Promise<WriteOffTO>;   // rejects on failure
    remove: (id: number) => Promise<void>;                             // rejects on failure
}

function pickerError(reason: unknown): string {
    return `Could not load the item list: ${reason instanceof Error ? reason.message : String(reason)}`;
}

// `open` is a parameter (as in useCashRegisterHistory) so closing the screen discards the picker
// and the next opening reloads it. The entries themselves live in the month report, not here.
export function useWriteOffs(open: boolean): UseWriteOffsResult {
    const [picker, setPicker] = useState<WriteOffPickerTO | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Identifies the current opening so a response that lands after close/reopen is discarded.
    const requestTokenRef = useRef<number>(0);

    useEffect(() => {
        const token = ++requestTokenRef.current;
        setPicker(null);
        setError(null);
        if (!open) return;

        void (async (): Promise<void> => {
            try {
                const next = await fetchWriteOffPicker();
                if (token === requestTokenRef.current) setPicker(next);
            } catch (err) {
                if (token !== requestTokenRef.current) return;
                logger.error("Failed to load the write-off picker", err);
                setError(pickerError(err));
            }
        })();
    }, [open]);

    const create = useCallback((request: CreateWriteOffRequest): Promise<WriteOffTO> => createWriteOff(request), []);
    const remove = useCallback((id: number): Promise<void> => deleteWriteOff(id), []);
    const clearError = useCallback((): void => setError(null), []);

    return { picker, error, clearError, create, remove };
}
