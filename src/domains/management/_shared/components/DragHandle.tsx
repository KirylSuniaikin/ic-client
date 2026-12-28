import * as React from "react";
import { IconButton } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import DragIndicatorRoundedIcon from "@mui/icons-material/DragIndicatorRounded";
import type { SortableHandleProps } from "../hooks/useSortableList";
import { ADMIN_TEXT_MUTED } from "./adminStyles";

export interface DragHandleProps extends SortableHandleProps {
    /** The handle's accessible name, worded by the caller. */
    ariaLabel: string;
    testId: string;
}

const HANDLE_SX = {
    color: ADMIN_TEXT_MUTED,
    flexShrink: 0,
    cursor: "grab",
    "&:active": { cursor: "grabbing" },
    // Only here: a finger that lands anywhere else still scrolls the page, and one that lands on the handle must not.
    touchAction: "none",
    userSelect: "none",
    WebkitUserSelect: "none",
    WebkitTouchCallout: "none",
} satisfies SxProps<Theme>;

/** For a row that can be carried by its whole surface (`rowProps` of useSortableList). It must still scroll under a finger. */
export const SORTABLE_ROW_SX = {
    cursor: "grab",
    "&:active": { cursor: "grabbing" },
    userSelect: "none",
    WebkitUserSelect: "none",
    WebkitTouchCallout: "none",
} satisfies SxProps<Theme>;

/**
 * The grip that takes the place of a row's up and down arrows: drag it with a mouse, a finger or a pen,
 * or focus it and press the arrow keys. The rest of the row can carry it too; the grip is what shows that, and what the keyboard uses.
 */
export function DragHandle({
    ariaLabel,
    testId,
    buttonRef,
    disabled,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onLostPointerCapture,
    onKeyDown,
}: DragHandleProps): React.JSX.Element {
    return (
        <IconButton
            ref={buttonRef}
            size="small"
            aria-label={ariaLabel}
            data-testid={testId}
            disabled={disabled}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onLostPointerCapture={onLostPointerCapture}
            onKeyDown={onKeyDown}
            sx={HANDLE_SX}
        >
            <DragIndicatorRoundedIcon fontSize="small" />
        </IconButton>
    );
}
