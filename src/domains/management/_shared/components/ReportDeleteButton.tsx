import * as React from "react";
import { IconButton } from "@mui/material";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";

type ReportDeleteButtonProps = {
    /** Names the report in the accessible label: "Delete <name>". */
    name: string;
    onDelete: () => void;
};

/** The bin on a report card. It sits inside a card that opens on click, so its click never reaches the card. */
export function ReportDeleteButton({ name, onDelete }: ReportDeleteButtonProps): React.JSX.Element {
    return (
        <IconButton
            size="small"
            aria-label={`Delete ${name}`}
            onClick={e => { e.stopPropagation(); onDelete(); }}
        >
            <DeleteOutlineRoundedIcon fontSize="small" />
        </IconButton>
    );
}
