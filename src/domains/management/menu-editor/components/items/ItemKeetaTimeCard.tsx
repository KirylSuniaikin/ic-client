import * as React from "react";
import { useId, useState } from "react";
import { Alert, Box, Button, ButtonBase, CircularProgress, IconButton, Typography } from "@mui/material";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { FOLD_TOGGLE_SX } from "../../../_shared/components/FoldableCard";
import { ADMIN_HAIRLINE, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import InfoHint from "../../../statistics/components/business/InfoHint";
import type { KeetaAvailableTimeTO } from "../../../keeta/types";
import type { UseKeetaSellingTimeResult } from "../../hooks/useKeetaSellingTime";
import type { MenuItemGroupTO } from "../../types";
import { KEETA_DAY_KEYS, KEETA_WEEK_DAYS } from "../../utils/keetaSellingTime";
import { DateRangeLines, KeetaSellingTimeSheet } from "./KeetaSellingTimeSheet";

const TEST_ID = "menu-item-keeta-time";

interface ItemKeetaTimeCardProps {
    /** The stored group; null for a new item, which has no Keeta product to read. */
    group: MenuItemGroupTO | null;
    /** The item is archived or its menu save is in flight. */
    disabled: boolean;
    /** The item's Keeta selling time, read by the editor (which also needs its Keeta product ids). */
    selling: UseKeetaSellingTimeResult;
}

/**
 * When Keeta sells the item, inside the Channels & prices card: read when the editor opens it, and set from its own
 * sheet with its own Save, so it never rides on, or waits for, the item's Save. Folded by default to one summary
 * line; the heading row opens it, and its pencil opens the sheet either way.
 */
export function ItemKeetaTimeCard({ group, disabled, selling }: ItemKeetaTimeCardProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const bodyId = useId();
    const [sheetOpen, setSheetOpen] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const { status, value } = selling;
    const hasProduct = value !== null && value.productIds.length > 0;
    const canEdit = !disabled && status === "ready" && hasProduct;
    const title = t("item.keetaTime.title");

    return (
        <Box data-testid={TEST_ID}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}>
                <Typography component="h3" sx={{ fontWeight: 700, fontSize: "0.9rem", color: ADMIN_TEXT, minWidth: 0 }}>
                    <ButtonBase
                        onClick={() => setExpanded(open => !open)}
                        focusRipple
                        aria-expanded={expanded}
                        aria-controls={bodyId}
                        data-testid={`${TEST_ID}-toggle`}
                        sx={FOLD_TOGGLE_SX}
                    >
                        <span>{title}</span>
                        <ExpandMoreRoundedIcon
                            fontSize="small"
                            sx={{ color: ADMIN_TEXT_MUTED, transform: expanded ? "rotate(180deg)" : "none", transition: "transform 150ms" }}
                        />
                    </ButtonBase>
                </Typography>
                {/* Beside the heading, not in it: the icon's "About <title>" name would join the heading's text. */}
                <Box sx={{ display: "flex", flexGrow: 1 }} data-testid={`${TEST_ID}-info`}>
                    <InfoHint text={t("item.keetaTime.hint")} label={title} />
                </Box>
                <IconButton
                    onClick={() => setSheetOpen(true)}
                    disabled={!canEdit}
                    aria-label={t("item.keetaTime.editAria")}
                    sx={{ width: 44, height: 44, my: -0.75 }}
                    data-testid={`${TEST_ID}-edit`}
                >
                    <EditOutlinedIcon fontSize="small" />
                </IconButton>
            </Box>
            <Box id={bodyId} data-testid={`${TEST_ID}-body`}>
                {expanded ? <CardBody group={group} selling={selling} /> : <FoldedBody group={group} selling={selling} />}
            </Box>
            {group !== null && (
                <KeetaSellingTimeSheet
                    open={sheetOpen}
                    stored={value?.availableTime ?? null}
                    itemName={group.name}
                    save={selling.save}
                    onClose={() => setSheetOpen(false)}
                />
            )}
        </Box>
    );
}

/** Folded: one summary line once the time is read; until then, or without a product, what the open card would say. */
function FoldedBody({ group, selling }: { group: MenuItemGroupTO | null; selling: UseKeetaSellingTimeResult }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { status, value } = selling;
    if (group === null || status !== "ready" || value === null || value.productIds.length === 0) {
        return <CardBody group={group} selling={selling} />;
    }
    return (
        <Typography variant="body2" sx={{ color: ADMIN_TEXT, fontWeight: 600 }} data-testid={`${TEST_ID}-folded`}>
            {summaryLine(value.availableTime, t)}
        </Typography>
    );
}

function summaryLine(value: KeetaAvailableTimeTO | null, t: TFunction<"menuAdmin">): string {
    if (value === null || value.code === 0) return t("item.keetaTime.allDay");
    if (value.code === 2) return t("item.keetaTime.summaryRanges");
    const days = value.values.filter(periods => periods.trim() !== "").length;
    return days === 1 ? t("item.keetaTime.summaryCustomOne") : t("item.keetaTime.summaryCustom", { days });
}

function NoProductHint(): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid={`${TEST_ID}-no-product`}>
            {t("item.keetaTime.noProduct")}
        </Typography>
    );
}

function CardBody({ group, selling }: { group: MenuItemGroupTO | null; selling: UseKeetaSellingTimeResult }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { status, value } = selling;

    if (group === null) return <NoProductHint />;
    if (status === "loading" || status === "idle") {
        return (
            <Box sx={{ display: "grid", placeItems: "center", py: 1 }} data-testid={`${TEST_ID}-loading`}>
                <CircularProgress size={22} />
            </Box>
        );
    }
    if (status === "error" || value === null) {
        return (
            <Alert
                severity="error"
                data-testid={`${TEST_ID}-load-error`}
                action={
                    <Button color="inherit" size="small" onClick={selling.retry} data-testid={`${TEST_ID}-retry`}>
                        {t("common.retry")}
                    </Button>
                }
            >
                {t("item.keetaTime.loadFailed", { error: selling.error ?? t("common.requestFailed") })}
            </Alert>
        );
    }
    if (value.productIds.length === 0) return <NoProductHint />;

    return (
        <Box data-testid={`${TEST_ID}-summary`}>
            <Box sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.5, display: "grid", gap: 0.5 }}>
                <SellingTimeSummary value={value.availableTime} />
            </Box>
            {value.mixed && (
                <Alert severity="warning" sx={{ mt: 1.5 }} data-testid={`${TEST_ID}-mixed`}>
                    {t("item.keetaTime.mixed")}
                </Alert>
            )}
        </Box>
    );
}

function SellingTimeSummary({ value }: { value: KeetaAvailableTimeTO | null }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { t: tKeeta } = useTranslation("keetaAdmin");

    if (value === null || value.code === 0) {
        return (
            <Typography variant="body2" sx={{ color: ADMIN_TEXT, fontWeight: 600 }} data-testid={`${TEST_ID}-all-day`}>
                {t("item.keetaTime.allDay")}
            </Typography>
        );
    }
    if (value.code === 2) {
        return (
            <Box data-testid={`${TEST_ID}-ranges`} sx={{ display: "grid", gap: 0.5 }}>
                <DateRangeLines ranges={value.available} />
            </Box>
        );
    }
    return (
        <Box data-testid={`${TEST_ID}-weekly`} sx={{ display: "grid", gap: 0.25 }}>
            {KEETA_WEEK_DAYS.map((day, index) => {
                const key = KEETA_DAY_KEYS[day];
                const periods = (value.values[index] ?? "").trim();
                return (
                    <Box key={day} sx={{ display: "flex", gap: 1 }} data-testid={`${TEST_ID}-day-${key}`}>
                        <Typography variant="body2" sx={{ width: 110, flexShrink: 0, color: ADMIN_TEXT_MUTED }}>
                            {tKeeta(`days.${key}`)}
                        </Typography>
                        <Typography variant="body2" sx={{ color: ADMIN_TEXT, fontWeight: 600, wordBreak: "break-word", minWidth: 0 }}>
                            {periods === "" ? t("item.keetaTime.notSold") : periods}
                        </Typography>
                    </Box>
                );
            })}
        </Box>
    );
}
