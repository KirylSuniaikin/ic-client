import * as React from "react";
import { useEffect, useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, CircularProgress, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import { useTranslation } from "react-i18next";
import { ADMIN_HAIRLINE, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { useKeetaGroups } from "../../hooks/useKeetaGroups";
import type { UseKeetaGroupListResult } from "../../hooks/useKeetaGroups";
import type { UseKeetaProductListResult } from "../../hooks/useKeetaProductList";
import type { KeetaGroupSummaryTO } from "../../types";
import { groupLimits, isCustomGroup, isRequiredGroup } from "../../utils/groupDraft";
import { GroupSheet } from "./GroupSheet";

/** The sheet's state. The group outlives `open`, so the sheet keeps its title and content while it fades out. */
interface SheetState {
    open: boolean;
    /** The group to edit; null for a new one. */
    group: KeetaGroupSummaryTO | null;
}

/**
 * Every choice group: the owner's own first, then the ones built from the menu. Each row opens its sheet.
 * Reads the list when it mounts.
 */
interface GroupListProps {
    list: UseKeetaGroupListResult;
    /** Every Keeta product, for an option's related product. */
    products: UseKeetaProductListResult;
}

export function GroupList({ list, products }: GroupListProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { ensureLoaded, status, groups } = list;
    const actions = useKeetaGroups(list.reload);
    const [sheet, setSheet] = useState<SheetState>({ open: false, group: null });

    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);

    const custom = groups.filter(isCustomGroup);
    const seeded = groups.filter(group => !isCustomGroup(group));
    const noRows = groups.length === 0;
    const open = (group: KeetaGroupSummaryTO): void => setSheet({ open: true, group });

    return (
        <Box data-testid="keeta-groups">
            {status === "error" && list.error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1.5 }}
                    data-testid="keeta-groups-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void list.reload()} data-testid="keeta-groups-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("modifiers.groups.loadFailed", { error: list.error })}
                </Alert>
            )}
            {noRows && (status === "idle" || status === "loading") && <CircularProgress size={22} data-testid="keeta-groups-loading" />}

            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap", mb: 1.5 }}>
                <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, flexGrow: 1 }} data-testid="keeta-groups-hint">
                    {t("modifiers.groups.hint")}
                </Typography>
                <Button
                    variant="contained"
                    disableElevation
                    startIcon={<AddRoundedIcon />}
                    onClick={() => setSheet({ open: true, group: null })}
                    disabled={status !== "ready"}
                    sx={ADMIN_PRIMARY_BUTTON_SX}
                    data-testid="keeta-group-add"
                >
                    {t("modifiers.groups.add")}
                </Button>
            </Box>

            {noRows && status === "ready" && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="keeta-groups-empty">
                    {t("modifiers.groups.empty")}
                </Typography>
            )}

            <Box sx={{ display: "grid", gap: 2 }}>
                {custom.length > 0 && (
                    <GroupSection heading={t("modifiers.groups.custom")} testId="keeta-groups-custom-heading" groups={custom} onOpen={open} />
                )}
                {seeded.length > 0 && (
                    <GroupSection heading={t("modifiers.groups.seeded")} testId="keeta-groups-seeded-heading" groups={seeded} onOpen={open} />
                )}
            </Box>

            <GroupSheet
                open={sheet.open}
                group={sheet.group}
                groups={list}
                products={products}
                actions={actions}
                onClose={() => setSheet(prev => ({ ...prev, open: false }))}
            />
        </Box>
    );
}

interface GroupSectionProps {
    heading: string;
    testId: string;
    groups: KeetaGroupSummaryTO[];
    onOpen: (group: KeetaGroupSummaryTO) => void;
}

function GroupSection({ heading, testId, groups, onOpen }: GroupSectionProps): React.JSX.Element {
    return (
        <Box>
            <Typography component="h3" sx={{ fontWeight: 700, fontSize: "0.95rem", color: ADMIN_TEXT, mb: 1 }} data-testid={testId}>
                {heading}
            </Typography>
            <Box sx={{ display: "grid", gap: 1 }}>
                {groups.map(group => (
                    <GroupRow key={group.id} group={group} onOpen={() => onOpen(group)} />
                ))}
            </Box>
        </Box>
    );
}

const ROW_BODY_SX = {
    flexGrow: 1,
    minWidth: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-start",
    textAlign: "left",
    p: 1,
    borderRadius: 3,
} as const;

function GroupRow({ group, onOpen }: { group: KeetaGroupSummaryTO; onOpen: () => void }): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { id } = group;
    const limits = groupLimits(group);
    return (
        <Box data-testid={`keeta-group-row-${id}`} sx={{ display: "flex", alignItems: "center", border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3 }}>
            <ButtonBase onClick={onOpen} data-testid={`keeta-group-open-${id}`} sx={ROW_BODY_SX}>
                <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }} data-testid={`keeta-group-name-${id}`}>
                        {group.displayName ?? group.code}
                    </Typography>
                    {group.displayNameAr && (
                        <Typography
                            variant="body2"
                            dir="rtl"
                            sx={{ color: ADMIN_TEXT_MUTED, textAlign: "left", wordBreak: "break-word" }}
                            data-testid={`keeta-group-name-ar-${id}`}
                        >
                            {group.displayNameAr}
                        </Typography>
                    )}
                    <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                        <Chip size="small" label={t(`modifiers.roles.${group.role}`)} data-testid={`keeta-group-role-${id}`} />
                        {/* The owner's own groups exist only in the Keeta tables: our website, app, POS and kiosk do not offer them. */}
                        {isCustomGroup(group) && (
                            <Chip size="small" color="warning" variant="outlined" label={t("modifiers.keetaOnly")} data-testid={`keeta-group-keeta-only-${id}`} />
                        )}
                        {!isCustomGroup(group) && (
                            <Chip
                                size="small"
                                icon={<LockRoundedIcon />}
                                label={t("modifiers.builtFromMenu")}
                                data-testid={`keeta-group-locked-${id}`}
                            />
                        )}
                        <Chip
                            size="small"
                            label={isRequiredGroup(group) ? t("modifiers.groups.required") : t("modifiers.groups.optional")}
                            data-testid={`keeta-group-required-${id}`}
                        />
                        <Chip size="small" label={t(`modifiers.groups.${limits.key}`, limits.values)} data-testid={`keeta-group-limits-${id}`} />
                        <Chip
                            size="small"
                            label={t("modifiers.groups.optionTotal", { total: group.optionCount })}
                            data-testid={`keeta-group-options-${id}`}
                        />
                        <Chip
                            size="small"
                            label={t("modifiers.groups.usedBy", { total: group.productCount + group.nestingOptionCount })}
                            data-testid={`keeta-group-used-${id}`}
                        />
                    </Box>
                </Box>
            </ButtonBase>
        </Box>
    );
}
