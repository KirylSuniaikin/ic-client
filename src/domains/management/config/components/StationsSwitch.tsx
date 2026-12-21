import React, { useEffect, useState } from "react";
import { Box, Typography, Switch, CircularProgress } from "@mui/material";

import { putStationsEnabled } from "../../../../shared/api/management";
import { logger } from "../../../../shared/utils/logger";
import { BRAND_RED } from "../../../../shared/utils/theme";

interface StationsSwitchProps {
    branchId: string;
    /** Undefined when the branch object did not come from a branch fetch — see IBranch. */
    stationsEnabled: boolean | undefined;
    /** Lets the parent keep its own branch copy in step, so switching tabs does not revert. */
    onChanged?: (branchId: string, stationsEnabled: boolean) => void;
}

/**
 * The per-branch switch for the kitchen station screens. Same shape and behaviour as
 * DoughWidgetSwitch, which it sits beside.
 */
export default function StationsSwitch({
    branchId,
    stationsEnabled,
    onChanged,
}: StationsSwitchProps): JSX.Element {
    const [enabled, setEnabled] = useState<boolean | undefined>(stationsEnabled);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Switching branches must re-seed this control rather than leave the previous branch's answer.
    useEffect(() => {
        setEnabled(stationsEnabled);
        setError(null);
    }, [branchId, stationsEnabled]);

    async function handleToggle(next: boolean): Promise<void> {
        setSaving(true);
        setError(null);
        // Optimistic, then reverted on failure: the switch is the only feedback the manager gets.
        setEnabled(next);
        try {
            const response = await putStationsEnabled(branchId, next);
            setEnabled(response.stationsEnabled);
            onChanged?.(branchId, response.stationsEnabled);
        } catch (e) {
            setEnabled(!next);
            setError("Could not change stations for this branch.");
            logger.error("putStationsEnabled failed:", e);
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
                        Stations
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        {unknown
                            ? "Stations state was not reported for this branch."
                            : "Turns the kitchen station screens on for this branch's tablets. Off: tablets show the order board. Reload the tablets after changing."}
                    </Typography>
                </Box>
                {saving ? (
                    <CircularProgress size={20} />
                ) : (
                    <Switch
                        checked={enabled === true}
                        disabled={unknown}
                        onChange={(e) => { void handleToggle(e.target.checked); }}
                        slotProps={{ input: { "aria-label": "Stations for this branch" } }}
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
