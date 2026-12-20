import React from "react";
import { Box, Dialog, Drawer, useMediaQuery, useTheme } from "@mui/material";

/** Same layer the Unpaid drawer uses: over the purchase page and its dialogs. */
export const PURCHASE_DRAWER_Z = 1350;
export const BRAND = "#E44B4C";
export const PAGE_BG = "#fbfaf6";

/** True on phones: the receipt flow uses bottom drawers there and centred dialogs on desktop. */
export function useIsPhone(): boolean {
    const theme = useTheme();
    return useMediaQuery(theme.breakpoints.down("sm"));
}

type Props = {
    open: boolean;
    onClose?: () => void;
    children: React.ReactNode;
    testId?: string;
    ariaLabel: string;
};

/** Bottom drawer on a phone, centred dialog on desktop; the body is the same either way. */
export function FlowSheet({ open, onClose, children, testId, ariaLabel }: Props) {
    const phone = useIsPhone();
    if (phone) {
        return (
            <Drawer
                anchor="bottom"
                open={open}
                onClose={onClose}
                // Above the full-screen purchase page (a Dialog, z 1300); a Drawer defaults to 1200 and would open behind it.
                sx={{ zIndex: PURCHASE_DRAWER_Z }}
                PaperProps={{
                    "aria-label": ariaLabel,
                    "data-testid": testId,
                    sx: {
                        bgcolor: PAGE_BG,
                        borderTopLeftRadius: 28,
                        borderTopRightRadius: 28,
                        maxHeight: "92dvh",
                        pb: "env(safe-area-inset-bottom)",
                    },
                } as object}
            >
                <Box sx={{ width: 40, height: 5, borderRadius: 3, bgcolor: "rgba(0,0,0,0.18)", mx: "auto", mt: 1.25 }} />
                {children}
            </Drawer>
        );
    }
    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullWidth
            maxWidth="xs"
            aria-label={ariaLabel}
            PaperProps={{ sx: { borderRadius: 4, bgcolor: PAGE_BG }, "data-testid": testId } as object}
        >
            {children}
        </Dialog>
    );
}

export const primaryButtonSx = {
    bgcolor: BRAND,
    "&:hover": { bgcolor: "#c93d3e" },
    borderRadius: 4,
    textTransform: "none",
    fontWeight: 700,
    minHeight: 48,
} as const;

export const plainButtonSx = {
    borderRadius: 4,
    textTransform: "none",
    fontWeight: 700,
    minHeight: 48,
    color: "text.primary",
    borderColor: "rgba(0,0,0,0.18)",
} as const;
