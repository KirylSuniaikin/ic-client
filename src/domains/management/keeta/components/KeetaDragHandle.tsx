import * as React from "react";
import { IconButton } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import DragIndicatorRoundedIcon from "@mui/icons-material/DragIndicatorRounded";
import { useTranslation } from "react-i18next";
import type { SortableHandleProps } from "../hooks/useSortableList";
import { KEETA_TEXT_MUTED } from "./keetaStyles";

export interface KeetaDragHandleProps extends SortableHandleProps {
    /** The row's name, for the screen-reader label. */
    label: string;
    testId: string;
}

const HANDLE_SX = {
    color: KEETA_TEXT_MUTED,
    flexShrink: 0,
    cursor: "grab",
    "&:active": { cursor: "grabbing" },
    // Only here: a finger that lands anywhere else still scrolls the page, and one that lands on the handle must not.
    touchAction: "none",
    userSelect: "none",
    WebkitUserSelect: "none",
    WebkitTouchCallout: "none",
} satisfies SxProps<Theme>;

/**
 * The grip that takes the place of a row's up and down arrows: drag it with a mouse, a finger or a pen,
 * or focus it and press the arrow keys. It has no click of its own, so a row's body keeps opening its sheet.
 */
export function KeetaDragHandle({
    label,
    testId,
    buttonRef,
    disabled,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onLostPointerCapture,
    onKeyDown,
}: KeetaDragHandleProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return (
        <IconButton
            ref={buttonRef}
            size="small"
            aria-label={t("catalog.dragHandle", { name: label })}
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
