import * as React from "react";
import { Box, ButtonBase } from "@mui/material";
import { ADMIN_CONTROL_HOVER, ADMIN_PILL_BORDER, ADMIN_TEXT } from "./adminStyles";

export interface AdminSegmentOption<T extends string> {
    value: T;
    label: string;
    /** On the segment's <button>. */
    testId?: string;
}

export interface AdminSegmentedControlProps<T extends string> {
    options: readonly AdminSegmentOption<T>[];
    /** null: no segment selected (KeetaSellingTimeSheet's "ranges" mode). */
    value: T | null;
    /** Called only when a different segment is chosen. */
    onChange: (value: T) => void;
    ariaLabel: string;
    disabled?: boolean;
    /** Segments share the width equally. Default false (inline, shrinks to content). */
    fullWidth?: boolean;
    /** On the role="group" container. */
    testId?: string;
}

/** One pill holding its choices, in the look of the admin's red pill tabs (ADMIN_TABS_SX). */
export function AdminSegmentedControl<T extends string>({
    options,
    value,
    onChange,
    ariaLabel,
    disabled = false,
    fullWidth = false,
    testId,
}: AdminSegmentedControlProps<T>): React.JSX.Element {
    return (
        <Box
            role="group"
            aria-label={ariaLabel}
            data-testid={testId}
            sx={{
                display: fullWidth ? "flex" : "inline-flex",
                ...(fullWidth ? { width: "100%" } : {}),
                maxWidth: "100%",
                alignItems: "stretch",
                gap: 0.5,
                p: "3px",
                borderRadius: 999,
                border: `1px solid ${ADMIN_PILL_BORDER}`,
                bgcolor: "#fff",
                boxSizing: "border-box",
                ...(disabled ? { opacity: 0.5 } : {}),
            }}
        >
            {options.map(option => {
                const selected = option.value === value;
                return (
                    <ButtonBase
                        key={option.value}
                        type="button"
                        disableRipple
                        disabled={disabled}
                        aria-pressed={selected}
                        data-testid={option.testId}
                        onClick={() => {
                            if (!selected) onChange(option.value);
                        }}
                        sx={{
                            flex: fullWidth ? "1 1 0" : "1 1 auto",
                            minWidth: 0,
                            minHeight: 32,
                            px: 2,
                            py: 0.5,
                            borderRadius: 999,
                            fontSize: "0.8125rem",
                            // The same weight in both states, so selecting a segment never changes its width.
                            fontWeight: 600,
                            lineHeight: 1.3,
                            textAlign: "center",
                            whiteSpace: "normal",
                            overflowWrap: "anywhere",
                            color: ADMIN_TEXT,
                            transition: "background-color 150ms, color 150ms",
                            "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: "2px" },
                            "&.Mui-disabled": { cursor: "default", color: ADMIN_TEXT },
                            ...(selected
                                ? {
                                      bgcolor: "primary.main",
                                      color: "primary.contrastText",
                                      "&.Mui-disabled": { cursor: "default", color: "primary.contrastText" },
                                      ...(disabled ? {} : { "&:hover": { bgcolor: "primary.dark" } }),
                                  }
                                : disabled
                                  ? {}
                                  : { "&:hover": { bgcolor: ADMIN_CONTROL_HOVER } }),
                        }}
                    >
                        {option.label}
                    </ButtonBase>
                );
            })}
        </Box>
    );
}
