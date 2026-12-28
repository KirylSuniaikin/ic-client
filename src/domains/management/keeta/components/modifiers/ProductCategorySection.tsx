import * as React from "react";
import { useId } from "react";
import { Box, ButtonBase, Typography } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { FOLD_TOGGLE_SX } from "../../../_shared/components/FoldableCard";
import { ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";

interface ProductCategorySectionProps {
    /** `${categoryId}` or "none"; names the test ids. */
    sectionKey: string;
    heading: string;
    /** Products shown in this section: its matches while a search runs. */
    count: number;
    expanded: boolean;
    onToggle: () => void;
    children: React.ReactNode;
}

/** One category of the Keeta products list: a heading that folds its rows. Controlled; the list owns the memory. */
export function ProductCategorySection({
    sectionKey,
    heading,
    count,
    expanded,
    onToggle,
    children,
}: ProductCategorySectionProps): React.JSX.Element {
    const bodyId = useId();
    const testId = `keeta-products-category-${sectionKey}`;
    return (
        <Box data-testid={testId}>
            <Typography component="h3" sx={{ fontWeight: 700, fontSize: "0.95rem", color: ADMIN_TEXT, minWidth: 0 }}>
                <ButtonBase
                    onClick={onToggle}
                    focusRipple
                    aria-expanded={expanded}
                    aria-controls={bodyId}
                    data-testid={`${testId}-toggle`}
                    // The whole heading row, not only its words. The width gives back the toggle's two negative margins.
                    sx={{ ...FOLD_TOGGLE_SX, width: theme => `calc(100% + ${theme.spacing(1)})` }}
                >
                    {/* One span, so the space before the count survives the button's flex layout. */}
                    <Box component="span" sx={{ wordBreak: "break-word" }}>
                        {heading}{" "}
                        <Box component="span" sx={{ color: ADMIN_TEXT_MUTED }}>
                            {`(${count})`}
                        </Box>
                    </Box>
                    <ExpandMoreRoundedIcon
                        fontSize="small"
                        sx={{ color: ADMIN_TEXT_MUTED, transform: expanded ? "rotate(180deg)" : "none", transition: "transform 150ms" }}
                    />
                </ButtonBase>
            </Typography>
            {/* Stays mounted while folded so the toggle's aria-controls always resolves. The display follows `hidden`
                because a styled display would otherwise beat the browser's own [hidden] rule and keep the rows on screen. */}
            <Box id={bodyId} hidden={!expanded} data-testid={`${testId}-body`} sx={{ display: expanded ? "grid" : "none", gap: 1, mt: 1 }}>
                {children}
            </Box>
        </Box>
    );
}
