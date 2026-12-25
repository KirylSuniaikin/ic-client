import React, { useEffect, useState } from "react";
import { Box, Typography, Switch, CircularProgress } from "@mui/material";

import { putDoughWidgetEnabled } from "../../../../shared/api/management";
import { logger } from "../../../../shared/utils/logger";
import { BRAND_RED } from "../../../../shared/utils/theme";

interface DoughWidgetSwitchProps {
    branchId: string;
    /** Undefined when the branch object did not come from a branch fetch — see IBranch. */
    doughWidgetEnabled: boolean | undefined;
    /** Lets the parent keep its own branch copy in step, so switching tabs does not revert. */
    onChanged?: (branchId: string, doughWidgetEnabled: boolean) => void;
}

/**
 * The per-branch switch for the dough count on the Dough station of the kitchen tablets.
 * Same shape and behaviour as DeliverySwitch, which it sits beside.
 */
export default function DoughWidgetSwitch({
    branchId,
    doughWidgetEnabled,
    onChanged,
}: DoughWidgetSwitchProps): JSX.Element {
    const [enabled, setEnabled] = useState<boolean | undefined>(doughWidgetEnabled);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Switching branches must re-seed this control rather than leave the previous branch's answer.
    useEffect(() => {
        setEnabled(doughWidgetEnabled);
        setError(null);
    }, [branchId, doughWidgetEnabled]);

    async function handleToggle(next: boolean): Promise<void> {
        setSaving(true);
        setError(null);
        // Optimistic, then reverted on failure: the switch is the only feedback the manager gets.
        setEnabled(next);
        try {
            const response = await putDoughWidgetEnabled(branchId, next);
            setEnabled(response.doughWidgetEnabled);
            onChanged?.(branchId, response.doughWidgetEnabled);
        } catch (e) {
            setEnabled(!next);
            setError("Could not change the dough widget for this branch.");
            logger.error("putDoughWidgetEnabled failed:", e);
        } finally {
            setSaving(false);
        }
    }

    const unknown = enabled === undefined;

    return (
        <Box
            sx={{
                backgroundColor: "#fff",
                borderRadius: 2,
                boxShadow: "0 1px 4px rgba(0,0,0,0.1)",
                p: 2,
                mb: 2,
            }}
        >
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <Box sx={{ pr: 2 }}>
                    <Typography variant="h6" fontWeight="bold">
                        Dough widget
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        {unknown
                            ? "Dough widget state was not reported for this branch."
                            : "Shows the dough count on the Dough station of the kitchen tablets."}
                    </Typography>
                </Box>
                {saving ? (
                    <CircularProgress size={20} />
                ) : (
                    <Switch
                        checked={enabled === true}
                        disabled={unknown}
                        onChange={(e) => { void handleToggle(e.target.checked); }}
                        slotProps={{ input: { "aria-label": "Dough widget for this branch" } }}
                    />
                )}
            </Box>
            {error !== null && (
                <Typography variant="body2" sx={{ mt: 1, color: BRAND_RED }}>
                    {error}
                </Typography>
            )}
        </Box>
    );
}
