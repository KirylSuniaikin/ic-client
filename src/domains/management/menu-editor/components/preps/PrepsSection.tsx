import * as React from "react";
import { useMemo, useState } from "react";
import { Alert, Box, Button, ButtonBase, CircularProgress, Menu, MenuItem, TextField, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import { useTranslation } from "react-i18next";
import { toStockUnitCost } from "../../../../../shared/utils/unitFormat";
import { ADMIN_HAIRLINE, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { roundedMenuProps } from "../../../_shared/components/roundedSelect";
import { formatBd } from "../../../statistics/components/business/businessFormat";
import { usePreps } from "../../hooks/usePreps";
import type { PrepSummaryTO } from "../../types";
import { formatAmount } from "../../utils/costFormat";
import { unitLabelKey } from "../../utils/menuLabels";
import { ROUNDED_SMALL_FIELD_SX, WARNING_TEXT } from "../menuFieldSx";
import { costPerText, hasCost } from "./prepCost";
import { PrepSheet } from "./PrepSheet";
import type { PrepSheetMode } from "./PrepSheet";

/** The sheet's state. The rest outlives `open`, so the sheet keeps its title and content while it fades out. */
interface SheetState {
    open: boolean;
    mode: PrepSheetMode;
    prepId: number | null;
    prepName: string | null;
}

function isIncomplete(prep: PrepSummaryTO): boolean {
    return prep.lineCount === 0 || prep.batchYield === null;
}

interface PrepRowProps {
    prep: PrepSummaryTO;
    onOpen: (prep: PrepSummaryTO) => void;
}

function PrepRow({ prep, onOpen }: PrepRowProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const unitKey = unitLabelKey(prep.unit);
    const unitText = unitKey === null ? prep.unit : t(unitKey);
    return (
        <Box data-testid={`menu-prep-row-${prep.id}`} sx={{ "&:not(:last-of-type)": { borderBottom: `1px solid ${ADMIN_HAIRLINE}` } }}>
            <ButtonBase
                onClick={() => onOpen(prep)}
                data-testid={`menu-prep-open-${prep.id}`}
                sx={{ width: "100%", minHeight: 56, display: "flex", alignItems: "center", gap: 1.25, textAlign: "start", px: 1.75, py: 1.125 }}
            >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700, lineHeight: 1.25, color: ADMIN_TEXT, overflowWrap: "anywhere" }}>{prep.name}</Typography>
                    {prep.lineCount === 0 || prep.batchYield === null ? (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 0.25, color: WARNING_TEXT }}>
                            <WarningAmberRoundedIcon sx={{ fontSize: 14 }} />
                            <Typography sx={{ fontSize: "0.8125rem", fontWeight: 700 }} data-testid={`menu-prep-incomplete-${prep.id}`}>
                                {prep.lineCount === 0 ? t("preps.noRecipe") : t("preps.noYield")}
                            </Typography>
                        </Box>
                    ) : (
                        <Typography sx={{ fontSize: "0.8125rem", color: ADMIN_TEXT_MUTED, mt: 0.25 }} data-testid={`menu-prep-yield-${prep.id}`}>
                            {t("preps.batch", { amount: formatAmount(prep.batchYield), unit: unitText })}
                        </Typography>
                    )}
                </Box>
                <Box data-testid={`menu-prep-cost-${prep.id}`} sx={{ flexShrink: 0, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                    {hasCost(prep.unitCost) ? (
                        <>
                            <Typography component="span" sx={{ fontWeight: 700, color: ADMIN_TEXT }}>
                                {formatBd(toStockUnitCost(prep.unitCost, prep.unit))}
                            </Typography>{" "}
                            <Typography component="span" sx={{ fontSize: "0.8125rem", color: ADMIN_TEXT_MUTED }}>
                                {costPerText(prep.unit, t)}
                            </Typography>
                        </>
                    ) : (
                        <Typography component="span" sx={{ fontWeight: 700, color: WARNING_TEXT }}>
                            {t("preps.noCost")}
                        </Typography>
                    )}
                </Box>
            </ButtonBase>
        </Box>
    );
}

/** The prep products (batch recipes), for managers and the owner: how much a batch makes and what it costs. */
export function PrepsSection(): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { preps, status, error, reload } = usePreps();
    const [sheet, setSheet] = useState<SheetState>({ open: false, mode: "create", prepId: null, prepName: null });
    const [search, setSearch] = useState("");
    const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
    const openAdd = (mode: "create" | "existing"): void => {
        setMenuAnchor(null);
        setSheet({ open: true, mode, prepId: null, prepName: null });
    };
    const openPrep = (prep: PrepSummaryTO): void => setSheet({ open: true, mode: "edit", prepId: prep.id, prepName: prep.name });

    const query = search.trim().toLowerCase();
    // The unfinished ones first: they are the ones with something to do.
    const rows = useMemo(() => {
        const found = preps.filter(prep => prep.name.toLowerCase().includes(query));
        return [...found.filter(isIncomplete), ...found.filter(prep => !isIncomplete(prep))];
    }, [preps, query]);

    return (
        <Box data-testid="menu-preps">
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, mb: 1.5 }}>
                <TextField
                    size="small"
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                    placeholder={t("preps.search")}
                    sx={{ flex: 1, minWidth: 0, ...ROUNDED_SMALL_FIELD_SX }}
                    inputProps={{ "aria-label": t("preps.search"), "data-testid": "menu-preps-search" }}
                />
                <Button
                    variant="contained"
                    disableElevation
                    startIcon={<AddRoundedIcon />}
                    onClick={event => setMenuAnchor(event.currentTarget)}
                    aria-haspopup="menu"
                    aria-expanded={menuAnchor !== null}
                    sx={{ ...ADMIN_PRIMARY_BUTTON_SX, minHeight: 40, flexShrink: 0 }}
                    data-testid="menu-preps-add"
                >
                    {t("common.add")}
                </Button>
                <Menu anchorEl={menuAnchor} open={menuAnchor !== null} onClose={() => setMenuAnchor(null)} {...roundedMenuProps()}>
                    <MenuItem onClick={() => openAdd("create")} sx={{ minHeight: 44 }} data-testid="menu-preps-add-new">
                        {t("preps.newProduct")}
                    </MenuItem>
                    <MenuItem onClick={() => openAdd("existing")} sx={{ minHeight: 44 }} data-testid="menu-preps-add-existing">
                        {t("prep.existing")}
                    </MenuItem>
                </Menu>
            </Box>

            {status === "error" && error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1.5 }}
                    data-testid="menu-preps-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void reload()} data-testid="menu-preps-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("preps.loadFailed", { error })}
                </Alert>
            )}
            {preps.length === 0 && (status === "idle" || status === "loading") && <CircularProgress size={22} data-testid="menu-preps-loading" />}
            {status === "ready" && preps.length === 0 && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-preps-empty">
                    {t("preps.empty")}
                </Typography>
            )}

            {preps.length > 0 && rows.length === 0 && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-preps-no-match">
                    {t("preps.noMatch")}
                </Typography>
            )}
            {rows.length > 0 && (
                <Box sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 4, overflow: "hidden" }} data-testid="menu-preps-list">
                    {rows.map(prep => (
                        <PrepRow key={prep.id} prep={prep} onOpen={openPrep} />
                    ))}
                </Box>
            )}

            <PrepSheet
                open={sheet.open}
                mode={sheet.mode}
                prepId={sheet.prepId}
                prepName={sheet.prepName}
                onClose={() => setSheet(prev => ({ ...prev, open: false }))}
                onSaved={() => void reload()}
            />
        </Box>
    );
}
