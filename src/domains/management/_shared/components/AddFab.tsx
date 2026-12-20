import * as React from "react";
import { Box, Button, Fab, useMediaQuery, useTheme } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { BRAND_RED } from "../../../../shared/utils/theme";

/**
 * Below this width a report adds from the floating "+" ({@link AddFab}); from it up (tablets and PCs)
 * it adds from an "Add" button in the top bar ({@link AddButton}). Move the line here to move it
 * everywhere: "md" would give tablets the "+" too.
 */
export const ADD_FAB_BREAKPOINT = "sm" as const;

/** True where the floating "+" is the Add action. */
export function useAddFab(): boolean {
    const theme = useTheme();
    return useMediaQuery(theme.breakpoints.down(ADD_FAB_BREAKPOINT));
}

/** Room the floating "+" needs under a table: its 56px, its 16px gap, a little air, the home indicator. */
const FAB_ROOM = "calc(96px + env(safe-area-inset-bottom))";

/**
 * Bottom padding for a report's scroll area: room for the "+" where it floats, the usual 16px where
 * Add sits in the top bar. A responsive sx value: use as `pb: ADD_FAB_CLEARANCE`.
 */
export const ADD_FAB_CLEARANCE = { xs: FAB_ROOM, [ADD_FAB_BREAKPOINT]: "16px" } as const;

/**
 * For a table that scrolls inside its own card (Accounting): put this after the table, inside the
 * scrolling card, instead of padding the page. Where the "+" floats, the card runs to the bottom of
 * the screen with the "+" over it and the last row can still scroll clear of it; elsewhere it is gone.
 */
export function AddFabScrollSpacer(): React.JSX.Element {
    return (
        <Box
            aria-hidden
            data-testid="add-fab-spacer"
            sx={{ height: FAB_ROOM, flex: "none", display: { xs: "block", [ADD_FAB_BREAKPOINT]: "none" } }}
        />
    );
}

/**
 * A report's Add action on a phone: a round red "+" floating bottom-right, above the home
 * indicator. Renders nothing on wider screens, where {@link AddButton} in the top bar takes over, so a
 * report renders both and each shows where it belongs. Pair it with {@link ADD_FAB_CLEARANCE}.
 */
export function AddFab({ ariaLabel, onClick, testId }: {
    ariaLabel: string;
    onClick: () => void;
    testId?: string;
}): React.JSX.Element | null {
    if (!useAddFab()) return null;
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

/**
 * A report's Add action on a tablet or PC: an outlined red "+ Add" in the top bar, left of Save.
 * Renders nothing on a phone, where {@link AddFab} floats instead.
 */
export function AddButton({ ariaLabel, onClick, testId, disabled }: {
    ariaLabel: string;
    onClick: () => void;
    testId?: string;
    disabled?: boolean;
}): React.JSX.Element | null {
    if (useAddFab()) return null;
    return (
        <Button
            variant="outlined"
            startIcon={<AddIcon />}
            aria-label={ariaLabel}
            data-testid={testId}
            onClick={onClick}
            disabled={disabled}
            sx={{
                flex: "none",
                mr: 1,
                borderRadius: 4,
                textTransform: "none",
                fontWeight: 700,
                color: BRAND_RED,
                borderColor: BRAND_RED,
                "&:hover": { borderColor: BRAND_RED, bgcolor: `${BRAND_RED}14` },
            }}
        >
            Add
        </Button>
    );
}
