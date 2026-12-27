import * as React from "react";
import { Box } from "@mui/material";
import InfoHint from "../../statistics/components/business/InfoHint";

interface MenuHintProps {
    text: string;
    /** What the ⓘ is about; its accessible name becomes "About <label>". */
    label: string;
    testId: string;
}

/** The ⓘ of the menu editor, sized to sit beside a label or as a text field's end adornment. */
export function MenuHint({ text, label, testId }: MenuHintProps): React.JSX.Element {
    return (
        <Box component="span" data-testid={testId} sx={{ display: "flex", flex: "none" }}>
            <InfoHint text={text} label={label} />
        </Box>
    );
}
