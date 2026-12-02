import * as React from "react";
import { useState } from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import ResponsiveSheet from "../../_shared/components/ResponsiveSheet";
import { PRIMARY_BUTTON_SX, SUBTLE_BUTTON_SX } from "../../../delivery/components/sheetStyles";
import { formatWriteOffQuantity } from "../writeOffQuantity";
import type { WriteOffTO } from "../types";

type DeleteWriteOffSheetProps = {
    entry: WriteOffTO | null;
    onCancel: () => void;
    onConfirm: (entry: WriteOffTO) => Promise<void>;
};

/**
 * Confirmation before a hard delete: there is no undo, and OWNER can delete imported history.
 * The caller owns the outcome (removing the card or showing the error) and clears `entry` after.
 */
export function DeleteWriteOffSheet({ entry, onCancel, onConfirm }: DeleteWriteOffSheetProps): React.JSX.Element {
    const [deleting, setDeleting] = useState<boolean>(false);

    const handleConfirm = async (): Promise<void> => {
        if (entry === null || deleting) return;
        setDeleting(true);
        try {
            await onConfirm(entry);
        } finally {
            setDeleting(false);
        }
    };

    return (
        <ResponsiveSheet open={entry !== null} onClose={onCancel} maxWidth={420}>
            {entry !== null && (
                <Box data-testid="delete-write-off-sheet">
                    <Typography variant="h6" sx={{ fontWeight: 700, color: "#3b352c", textAlign: "center" }}>
                        Delete this spoilage entry?
                    </Typography>
                    <Typography sx={{ color: "#8a807a", textAlign: "center", mt: 0.5, mb: 3 }}>
                        {entry.itemName} · {formatWriteOffQuantity(entry.quantity, entry.unit)}
                    </Typography>
                    <Stack gap={1}>
                        <Button
                            variant="contained"
                            disableElevation
                            onClick={handleConfirm}
                            disabled={deleting}
                            sx={PRIMARY_BUTTON_SX}
                        >
                            Delete
                        </Button>
                        <Button onClick={onCancel} sx={SUBTLE_BUTTON_SX}>
                            Cancel
                        </Button>
                    </Stack>
                </Box>
            )}
        </ResponsiveSheet>
    );
}
