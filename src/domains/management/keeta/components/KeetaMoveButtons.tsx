import * as React from "react";
import { Box, IconButton } from "@mui/material";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import KeyboardArrowUpRoundedIcon from "@mui/icons-material/KeyboardArrowUpRounded";
import { useTranslation } from "react-i18next";

interface KeetaMoveButtonsProps {
    index: number;
    count: number;
    /** The item's name, so a screen reader hears which row the arrow moves. */
    label: string;
    disabled?: boolean;
    onMove: (delta: -1 | 1) => void;
    /** The buttons get `${testIdPrefix}-up` and `${testIdPrefix}-down`. */
    testIdPrefix: string;
}

/** Up and down arrows for one row of an ordered list; the first row cannot go up, nor the last down. */
export function KeetaMoveButtons({ index, count, label, disabled = false, onMove, testIdPrefix }: KeetaMoveButtonsProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return (
        <Box sx={{ display: "inline-flex", flexShrink: 0 }}>
            <IconButton
                size="small"
                aria-label={t("catalog.moveUp", { name: label })}
                disabled={disabled || index === 0}
                onClick={() => onMove(-1)}
                data-testid={`${testIdPrefix}-up`}
            >
                <KeyboardArrowUpRoundedIcon fontSize="small" />
            </IconButton>
            <IconButton
                size="small"
                aria-label={t("catalog.moveDown", { name: label })}
                disabled={disabled || index === count - 1}
                onClick={() => onMove(1)}
                data-testid={`${testIdPrefix}-down`}
            >
                <KeyboardArrowDownRoundedIcon fontSize="small" />
            </IconButton>
        </Box>
    );
}
