import React from "react";
import {Box, Grid, Tooltip, Typography} from "@mui/material";
import type {KpiBlock} from "../../types";
import {formatKpiValue, longMonthLabel} from "./businessFormat";
import {TrendChip} from "../performance/TrendChip";

type Props = {
    blocks: KpiBlock[];
};

// Of the KPIs the server sends a previous month for, the ones where a rise is the bad direction.
const LOWER_IS_BETTER = new Set(["foodCost", "foodCostRecipe"]);

/**
 * The newest month of the range at a glance: one block per KPI. The KPI view has the same figures
 * month by month; this one answers "how is this month going" without reading a table.
 *
 * <p>A KPI that could not be computed renders an em dash with the reason on hover — never a zero.
 */
export default function KpiOverviewCard({blocks}: Props): React.JSX.Element {
    const latest = blocks[blocks.length - 1];

    if (!latest) {
        return (
            <Typography variant="body2" sx={{color: '#8a807a'}}>
                No months in this range.
            </Typography>
        );
    }

    return (
        <>
            <Typography variant="body2" sx={{color: '#8a807a', mb: 2}}>
                {longMonthLabel(latest.period)}
            </Typography>

            <Grid container spacing={2}>
                {latest.kpis.map(kpi => (
                    <Grid key={kpi.key} size={{xs: 6, sm: 4, md: 3}}>
                        <Box
                            data-testid={`overview-kpi-${kpi.key}`}
                            sx={{border: '1px solid #f1eae4', borderRadius: 3, p: 1.5, height: '100%'}}
                        >
                            <Typography variant="caption" sx={{color: '#8a807a', display: 'block'}}>
                                {kpi.label}
                            </Typography>

                            <Box sx={{display: 'flex', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 1}}>
                                <Tooltip title={kpi.unavailableReason ?? ""}>
                                    <Typography
                                        variant="h5"
                                        component="span"
                                        fontWeight="bold"
                                        sx={{color: kpi.value === null ? '#8a807a' : '#3b352c'}}
                                    >
                                        {formatKpiValue(kpi)}
                                    </Typography>
                                </Tooltip>
                                {kpi.value !== null && kpi.previousValue !== null && (
                                    // A share moves in points, as in the KPI table. TrendChip takes
                                    // points as fractions; the server sends percentages.
                                    <TrendChip
                                        current={kpi.unit === "%" ? kpi.value / 100 : kpi.value}
                                        previous={kpi.unit === "%" ? kpi.previousValue / 100 : kpi.previousValue}
                                        unit={kpi.unit === "%" ? "points" : "percent"}
                                        higherIsBetter={!LOWER_IS_BETTER.has(kpi.key)}
                                    />
                                )}
                            </Box>

                            {kpi.detail && (
                                <Typography variant="caption" sx={{color: '#8a807a'}}>
                                    {kpi.detail}
                                </Typography>
                            )}
                        </Box>
                    </Grid>
                ))}
            </Grid>
        </>
    );
}
