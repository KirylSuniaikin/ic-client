import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, CircularProgress, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { useTranslation } from "react-i18next";
import { toStockUnitCost } from "../../../../../shared/utils/unitFormat";
import { ADMIN_HAIRLINE, ADMIN_PILL_BUTTON_SX, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { formatBd } from "../../../statistics/components/business/businessFormat";
import { usePreps } from "../../hooks/usePreps";
import { costBasisKey, unitLabelKey } from "../../utils/menuLabels";
import { formatAmount } from "../../utils/costFormat";
import { CostSourceChip } from "../ingredients/IngredientSheet";
import { PrepSheet } from "./PrepSheet";
import type { PrepSheetMode } from "./PrepSheet";

/** The sheet's state. The mode and id outlive `open`, so the sheet keeps its title and content while it fades out. */
interface SheetState {
    open: boolean;
    mode: PrepSheetMode;
    prepId: number | null;
}

/** The prep products (batch recipes), for managers and the owner: what each yields, what it is made of, what it costs. */
export function PrepsSection(): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { preps, status, error, reload } = usePreps();
    const [sheet, setSheet] = useState<SheetState>({ open: false, mode: "create", prepId: null });
    const open = (mode: PrepSheetMode, prepId: number | null): void => setSheet({ open: true, mode, prepId });

    return (
        <Box data-testid="menu-preps">
            <Box sx={{ display: "flex", justifyContent: "flex-end", flexWrap: "wrap", gap: 1, mb: 1.5 }}>
                <Button onClick={() => open("existing", null)} sx={ADMIN_PILL_BUTTON_SX} data-testid="menu-preps-add-existing">
                    {t("preps.addToExisting")}
                </Button>
                <Button
                    variant="contained"
                    disableElevation
                    startIcon={<AddRoundedIcon />}
                    onClick={() => open("create", null)}
                    sx={ADMIN_PRIMARY_BUTTON_SX}
                    data-testid="menu-preps-add"
                >
                    {t("preps.add")}
                </Button>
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

            <Box sx={{ display: "grid", gap: 1 }}>
                {preps.map(prep => {
                    const unitKey = unitLabelKey(prep.unit);
                    const unitText = unitKey === null ? prep.unit : t(unitKey);
                    return (
                        <Box key={prep.id} data-testid={`menu-prep-row-${prep.id}`} sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3 }}>
                            <ButtonBase
                                onClick={() => open("edit", prep.id)}
                                data-testid={`menu-prep-open-${prep.id}`}
                                sx={{ width: "100%", display: "flex", justifyContent: "flex-start", textAlign: "start", p: 1.25, borderRadius: 3 }}
                            >
                                <Box sx={{ minWidth: 0 }}>
                                    <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }}>{prep.name}</Typography>
                                    <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap", alignItems: "center" }}>
                                        <Chip
                                            size="small"
                                            label={prep.batchYield === null ? t("preps.noYield") : t("preps.yield", { amount: formatAmount(prep.batchYield), unit: unitText })}
                                            data-testid={`menu-prep-yield-${prep.id}`}
                                        />
                                        <CostSourceChip source={prep.costSource} testId={`menu-prep-source-${prep.id}`} />
                                        <Typography variant="caption" sx={{ color: ADMIN_TEXT }} data-testid={`menu-prep-cost-${prep.id}`}>
                                            {t("preps.unitCost", { cost: formatBd(toStockUnitCost(prep.unitCost, prep.unit)), basis: t(costBasisKey(prep.unit)) })}
                                        </Typography>
                                        <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED }} data-testid={`menu-prep-lines-${prep.id}`}>
                                            {t("preps.lines", { total: prep.lineCount })}
                                        </Typography>
                                    </Box>
                                </Box>
                            </ButtonBase>
                        </Box>
                    );
                })}
            </Box>

            <PrepSheet
                open={sheet.open}
                mode={sheet.mode}
                prepId={sheet.prepId}
                onClose={() => setSheet(prev => ({ ...prev, open: false }))}
                onSaved={() => void reload()}
            />
        </Box>
    );
}
