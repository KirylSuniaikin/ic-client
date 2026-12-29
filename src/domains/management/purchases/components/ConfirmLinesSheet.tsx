import React from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import ResponsiveSheet from "../../_shared/components/ResponsiveSheet";
import type { LineToConfirm } from "../lineChecks";
import { WARN_ROW_BG } from "./cellChrome";
import { plainButtonSx, primaryButtonSx } from "./FlowSheet";

type Props = {
    /** The yellow lines about to be saved; null keeps the sheet closed. */
    lines: LineToConfirm[] | null;
    onBack: () => void;
    onConfirm: () => void;
};

/** Asked on Save when a new or edited line is yellow: the person confirms the numbers, or goes back. */
export function ConfirmLinesSheet({ lines, onBack, onConfirm }: Props): React.JSX.Element {
    const count = lines?.length ?? 0;
    return (
        <ResponsiveSheet
            open={lines !== null}
            onClose={onBack}
            title={`Check ${count} line${count === 1 ? "" : "s"} before saving`}
            maxWidth={520}
            testId="confirm-lines-sheet"
        >
            <Stack gap={1}>
                {(lines ?? []).map(line => (
                    <Box
                        key={line.id}
                        data-testid="confirm-line"
                        sx={{
                            display: "flex",
                            flexWrap: "wrap",
                            justifyContent: "space-between",
                            columnGap: 1.5,
                            bgcolor: WARN_ROW_BG,
                            borderRadius: 2,
                            px: 1.25,
                            py: 1,
                            fontVariantNumeric: "tabular-nums",
                        }}
                    >
                        <Typography component="span" variant="body2" sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>
                            {line.what}
                        </Typography>
                        <Typography component="span" variant="body2">{line.numbers}</Typography>
                    </Box>
                ))}
            </Stack>
            <Stack direction={{ xs: "column-reverse", sm: "row" }} justifyContent="flex-end" gap={1} sx={{ mt: 2.5 }}>
                <Button variant="outlined" onClick={onBack} sx={plainButtonSx}>Back to the table</Button>
                <Button variant="contained" disableElevation onClick={onConfirm} sx={primaryButtonSx}>
                    Numbers are correct, save
                </Button>
            </Stack>
        </ResponsiveSheet>
    );
}
