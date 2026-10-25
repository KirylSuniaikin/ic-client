import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, ButtonBase, Chip, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import { useTranslation } from "react-i18next";
import type { UseKeetaCatalogResult } from "../../hooks/useKeetaCatalog";
import { useKeetaGroups } from "../../hooks/useKeetaGroups";
import { groupLimits } from "../../utils/groupDraft";
import { knownCount } from "../../utils/keetaFormat";
import { KeetaCard } from "../KeetaCard";
import { KEETA_HAIRLINE, KEETA_PRIMARY_BUTTON_SX, KEETA_TEXT, KEETA_TEXT_MUTED } from "../keetaStyles";
import { KeetaGroupSheet } from "./KeetaGroupSheet";

/** The sheet's state. The group outlives `open`, so the sheet keeps its content while it fades out. */
interface SheetState {
    open: boolean;
    /** The group to edit; null for a new one. */
    groupId: number | null;
}

/** The choice groups products can offer (extras, drizzles, combo picks), each opening its editor. */
export function KeetaGroupManager({ catalog }: { catalog: UseKeetaCatalogResult }): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const actions = useKeetaGroups(catalog.reloadGroups);
    const [sheet, setSheet] = useState<SheetState>({ open: false, groupId: null });

    return (
        <>
            <KeetaCard
                title={t("catalog.groups.title")}
                subtitle={t("catalog.groups.hint")}
                testId="keeta-group-manager"
                sectionKey="groups"
                // No loading flag exists for groups, so the count can read 0 until the first read answers.
                count={knownCount(catalog.groups.length, false, catalog.groupsError !== null)}
                actions={
                    <Button
                        variant="contained"
                        disableElevation
                        startIcon={<AddRoundedIcon />}
                        onClick={() => setSheet({ open: true, groupId: null })}
                        sx={KEETA_PRIMARY_BUTTON_SX}
                        data-testid="keeta-group-add"
                    >
                        {t("catalog.groups.add")}
                    </Button>
                }
            >
                {catalog.groupsError && (
                    <Alert
                        severity="error"
                        sx={{ mb: 1.5 }}
                        data-testid="keeta-groups-error"
                        action={
                            <Button color="inherit" size="small" onClick={() => void catalog.reloadGroups()}>
                                {t("common.retry")}
                            </Button>
                        }
                    >
                        {t("catalog.groups.loadFailed", { error: catalog.groupsError })}
                    </Alert>
                )}

                <Box sx={{ display: "grid", gap: 1 }}>
                    {catalog.groups.map(group => {
                        const limits = groupLimits(group);
                        return (
                            <Box
                                key={group.id}
                                data-testid={`keeta-group-row-${group.id}`}
                                sx={{ border: `1px solid ${KEETA_HAIRLINE}`, borderRadius: 3 }}
                            >
                                <ButtonBase
                                    onClick={() => setSheet({ open: true, groupId: group.id })}
                                    data-testid={`keeta-group-open-${group.id}`}
                                    sx={{ width: "100%", display: "block", textAlign: "left", p: 1.5, borderRadius: 3 }}
                                >
                                    <Typography sx={{ fontWeight: 700, color: KEETA_TEXT, wordBreak: "break-word" }}>
                                        {group.displayName ?? group.code}
                                    </Typography>
                                    {group.displayNameAr && (
                                        <Typography variant="body2" dir="rtl" sx={{ color: KEETA_TEXT_MUTED, textAlign: "left" }}>
                                            {group.displayNameAr}
                                        </Typography>
                                    )}
                                    <Box sx={{ display: "flex", gap: 0.75, mt: 0.5, flexWrap: "wrap" }}>
                                        <Chip size="small" color="primary" variant="outlined" label={t(`catalog.roles.${group.role}`)} />
                                        <Chip size="small" label={t(`catalog.groups.${limits.key}`, limits.values)} />
                                        <Chip size="small" label={t("catalog.groups.optionTotal", { total: group.optionCount })} />
                                        <Chip
                                            size="small"
                                            label={t("catalog.groups.usedBy", { total: group.productCount + group.nestingOptionCount })}
                                        />
                                    </Box>
                                </ButtonBase>
                            </Box>
                        );
                    })}
                </Box>
            </KeetaCard>

            <KeetaGroupSheet
                open={sheet.open}
                groupId={sheet.groupId}
                catalog={catalog}
                actions={actions}
                onClose={() => setSheet(prev => ({ ...prev, open: false }))}
            />
        </>
    );
}
