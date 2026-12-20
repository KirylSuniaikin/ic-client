import * as React from "react";
import { useEffect } from "react";
import { Alert } from "@mui/material";
import type { ShownKeetaNotice } from "./useKeetaOrderNotices";

/** How long a notice that does not stay is shown. */
const KEETA_NOTICE_LIFETIME_MS = 10_000;

interface KeetaNoticeAlertProps {
    notice: ShownKeetaNotice;
    onClose: (id: number) => void;
}

/** One notice; it closes itself after ten seconds unless it is one that stays. */
export function KeetaNoticeAlert({ notice, onClose }: KeetaNoticeAlertProps): React.JSX.Element {
    const { id, sticky } = notice;

    useEffect(() => {
        if (sticky) return undefined;
        const timer = window.setTimeout(() => onClose(id), KEETA_NOTICE_LIFETIME_MS);
        return () => window.clearTimeout(timer);
    }, [id, sticky, onClose]);

    return (
        <Alert
            severity={notice.severity}
            variant="filled"
            onClose={() => onClose(id)}
            data-testid="keeta-notice"
            // Filled, and shadowed as the new-order cards are, so the two read as one family. The column ignores the
            // pointer so the page stays usable around the alerts; the alerts take it back.
            sx={{ pointerEvents: "auto", flexShrink: 0, alignItems: "center", borderRadius: 3, boxShadow: "0 4px 12px rgba(0,0,0,0.12)", fontWeight: 500 }}
        >
            {notice.text}
        </Alert>
    );
}
