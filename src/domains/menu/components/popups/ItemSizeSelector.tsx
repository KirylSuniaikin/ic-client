import React from "react";
import { ToggleButton, ToggleButtonGroup } from "@mui/material";
import { BRAND_RED } from "../../../../shared/utils/theme";

// Same grey as the pizza popup's toggle track; that file keeps it as a local literal too.
const brandGray = "#f3f3f3";

interface ItemSizeSelectorProps {
    sizes: string[];
    value: string;
    onChange: (size: string) => void;
}

/**
 * Size switch for a custom category's S/M/L item. Copies the pizza popup's toggle look (its sx
 * values) and labels the buttons with the raw size letters, as the pizza popup does, so it needs
 * no locale key. The pizza and combo popups keep their own inline toggles.
 */
export function ItemSizeSelector({ sizes, value, onChange }: ItemSizeSelectorProps): JSX.Element {
    return (
        <ToggleButtonGroup
            exclusive
            value={value}
            onChange={(_event, size: string | null) => size && onChange(size)}
            sx={{
                backgroundColor: brandGray,
                borderRadius: 8,
                p: "4px",
                flex: 1,
                "& .MuiToggleButtonGroup-grouped": {
                    border: 0,
                    flex: 1,
                    borderRadius: 8,
                    mr: "4px",
                    "&:not(:last-of-type)": {
                        borderRight: "none"
                    }
                }
            }}
            fullWidth
        >
            {sizes.map((size) => (
                <ToggleButton key={size} value={size} sx={{
                    textTransform: "none",
                    fontSize: "16px",
                    justifyContent: "center",
                    color: "#666",
                    borderRadius: 8,
                    height: "100%",
                    "&:hover": {
                        backgroundColor: "transparent"
                    },
                    "&.Mui-selected": {
                        backgroundColor: "#fff",
                        color: BRAND_RED,
                        boxShadow: "0 2px 4px rgba(0,0,0,0.25)",
                        "&:hover": {
                            backgroundColor: "#fff"
                        }
                    }
                }}>
                    {size}
                </ToggleButton>
            ))}
        </ToggleButtonGroup>
    );
}
