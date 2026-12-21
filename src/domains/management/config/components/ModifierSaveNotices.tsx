import * as React from "react";
import { Alert, Box } from "@mui/material";
import type { ModifierNotice } from "../modifierAvailabilityTypes";

/** What Save left unsaid: one alert each, in a block that scrolls so the Save button below stays reachable on a phone. */
export function ModifierSaveNotices({ notices }: { notices: ModifierNotice[] }): React.JSX.Element | null {
    if (notices.length === 0) return null;
    return (
        <Box data-testid="modifier-save-notices" sx={{ maxHeight: "30dvh", overflowY: "auto", mb: 1.5, display: "flex", flexDirection: "column", gap: 1 }}>
            {notices.map((notice, index) => (
                <Alert key={notice.id} severity={notice.severity} data-testid={`modifier-notice-${index}`} sx={{ overflowWrap: "anywhere", textAlign: "start" }}>
                    {notice.text}
                </Alert>
            ))}
        </Box>
    );
}
