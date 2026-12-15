import * as React from "react";
import { Tab, Tabs } from "@mui/material";
import { BRAND_RED } from "../../../../shared/utils/theme";

export interface SectionTabOption<T extends string> {
    value: T;
    label: string;
    /** Left out of the strip when false, e.g. a tab the caller's role may not open. */
    visible?: boolean;
}

interface SectionTabsProps<T extends string> {
    value: T;
    options: ReadonlyArray<SectionTabOption<T>>;
    onChange: (value: T) => void;
    ariaLabel: string;
}

/**
 * The strip that switches the sections of a management page (Statistics, Config): plain labels
 * with a red underline under the open one, scrolling sideways on a phone rather than wrapping.
 */
export function SectionTabs<T extends string>({ value, options, onChange, ariaLabel }: SectionTabsProps<T>): React.JSX.Element {
    const shown = options.filter(option => option.visible !== false);
    const handleChange = (_: React.SyntheticEvent, next: unknown): void => {
        // MUI hands the value back untyped; take it from our own options rather than casting.
        const picked = shown.find(option => option.value === next);
        if (picked) onChange(picked.value);
    };

    return (
        <Tabs
            value={shown.some(option => option.value === value) ? value : false}
            onChange={handleChange}
            aria-label={ariaLabel}
            variant="scrollable"
            scrollButtons={false}
            TabIndicatorProps={{ sx: { backgroundColor: BRAND_RED, height: 3, borderRadius: "3px 3px 0 0" } }}
            sx={{
                minHeight: 44,
                borderBottom: 1,
                borderColor: "divider",
                "& .MuiTabs-flexContainer": { gap: 2.5 },
                "& .MuiTab-root": {
                    minHeight: 44,
                    minWidth: 0,
                    px: 0.5,
                    textTransform: "none",
                    fontSize: 14,
                    fontWeight: 500,
                    color: "text.secondary",
                },
                "& .MuiTab-root.Mui-selected": { color: "text.primary", fontWeight: 700 },
            }}
        >
            {shown.map(option => (
                <Tab key={option.value} value={option.value} label={option.label} disableRipple />
            ))}
        </Tabs>
    );
}
