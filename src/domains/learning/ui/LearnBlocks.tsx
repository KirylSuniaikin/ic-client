import * as React from "react";
import { Badge, Box, Button, CircularProgress, Collapse, Typography } from "@mui/material";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import { useTranslation } from "react-i18next";
import {
    ADMIN_CARD_SX,
    ADMIN_PILL_BUTTON_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../management/_shared/components/adminStyles";

/** A titled card of the Learn screens, in the admin card chrome. */
export function SectionCard({
    title,
    action,
    children,
}: {
    title?: string;
    action?: React.ReactNode;
    children: React.ReactNode;
}): React.JSX.Element {
    return (
        <Box data-testid="learn-section-card" sx={ADMIN_CARD_SX}>
            {(title !== undefined || action !== undefined) && (
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
                    <Typography sx={{ flex: 1, fontWeight: 700, color: ADMIN_TEXT }}>{title}</Typography>
                    {action}
                </Box>
            )}
            {children}
        </Box>
    );
}

interface FilterBarProps {
    open: boolean;
    onToggle: () => void;
    activeCount: number;
    onClear: () => void;
    children: React.ReactNode;
    /** Sits at the end of the toggle row (e.g. a result count). */
    trailing?: React.ReactNode;
}

/** A «Filters» button with a count badge that shows or hides its children. */
export function FilterBar({ open, onToggle, activeCount, onClear, children, trailing }: FilterBarProps): React.JSX.Element {
    const { t } = useTranslation("learning");
    return (
        <Box data-testid="learn-filter-bar">
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <Badge color="primary" badgeContent={activeCount} invisible={activeCount === 0}>
                    <Button
                        variant="outlined"
                        color="inherit"
                        startIcon={<FilterListRoundedIcon />}
                        aria-expanded={open}
                        data-testid="learn-filter-toggle"
                        onClick={onToggle}
                        sx={{ ...ADMIN_PILL_BUTTON_SX, color: ADMIN_TEXT }}
                    >
                        {t("blocks.filters")}
                    </Button>
                </Badge>
                {activeCount > 0 && (
                    <Button
                        color="inherit"
                        data-testid="learn-filter-clear"
                        onClick={onClear}
                        sx={{ ...ADMIN_PILL_BUTTON_SX, color: ADMIN_TEXT_MUTED }}
                    >
                        {t("blocks.clearFilters")}
                    </Button>
                )}
                {trailing !== undefined && <Box sx={{ marginInlineStart: "auto" }}>{trailing}</Box>}
            </Box>
            <Collapse in={open} unmountOnExit>
                <Box
                    sx={{
                        pt: 1.5,
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 1.5,
                        width: "100%",
                        "& > *": { flex: { xs: "1 1 100%", sm: "1 1 220px" }, minWidth: 0 },
                    }}
                >
                    {children}
                </Box>
            </Collapse>
        </Box>
    );
}

interface EmptyStateProps {
    icon?: React.ReactNode;
    title?: string;
    action?: React.ReactNode;
}

export function EmptyState({ icon, title, action }: EmptyStateProps): React.JSX.Element {
    const { t } = useTranslation("learning");
    return (
        <Box data-testid="learn-empty-state" sx={{ textAlign: "center", py: 6, px: 2, color: ADMIN_TEXT_MUTED }}>
            {icon}
            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT }}>{title ?? t("blocks.emptyTitle")}</Typography>
            {action !== undefined && <Box sx={{ mt: 2 }}>{action}</Box>}
        </Box>
    );
}

export function LoadingState(): React.JSX.Element {
    const { t } = useTranslation("learning");
    return (
        <Box
            data-testid="learn-loading-state"
            role="status"
            aria-label={t("blocks.loading")}
            sx={{ display: "flex", justifyContent: "center", py: 6 }}
        >
            <CircularProgress size={28} />
        </Box>
    );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }): React.JSX.Element {
    const { t } = useTranslation("learning");
    return (
        <Box data-testid="learn-error-state" role="alert" sx={{ textAlign: "center", py: 6, px: 2 }}>
            <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT }}>{message ?? t("blocks.errorTitle")}</Typography>
            {onRetry !== undefined && (
                <Button
                    variant="outlined"
                    color="inherit"
                    sx={{ ...ADMIN_PILL_BUTTON_SX, mt: 2, color: ADMIN_TEXT }}
                    onClick={onRetry}
                >
                    {t("blocks.retry")}
                </Button>
            )}
        </Box>
    );
}
