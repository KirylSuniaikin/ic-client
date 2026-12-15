import * as React from "react";
import { Fab } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { BRAND_RED } from "../../../../shared/utils/theme";

/**
 * Room to leave under a report's table so the floating "+" never covers its last row: the button's
 * 56px, its 16px gap from the edge, a little air, and the phone's home-indicator inset.
 */
export const ADD_FAB_CLEARANCE = "calc(96px + env(safe-area-inset-bottom))";

/**
 * A report's one Add action: a round red "+" floating bottom-right, on a PC and a phone alike, above
 * the phone's home indicator. Render it only while adding is allowed; pair it with
 * {@link ADD_FAB_CLEARANCE} as the scroll area's bottom padding.
 */
export function AddFab({ ariaLabel, onClick, testId }: {
    ariaLabel: string;
    onClick: () => void;
    testId?: string;
}): React.JSX.Element {
    return (
        <Fab
            aria-label={ariaLabel}
            data-testid={testId}
            onClick={onClick}
            sx={{
                position: "fixed",
                right: "calc(16px + env(safe-area-inset-right))",
                bottom: "calc(16px + env(safe-area-inset-bottom))",
                zIndex: theme => theme.zIndex.speedDial,
                bgcolor: BRAND_RED,
                color: "#fff",
                "&:hover": { bgcolor: "#D0393A" },
            }}
        >
            <AddIcon />
        </Fab>
    );
}
