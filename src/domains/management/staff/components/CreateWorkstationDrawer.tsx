import * as React from "react";
import { useEffect, useState } from "react";
import { Alert, Box, Button, MenuItem, TextField, Typography } from "@mui/material";
import { logger } from "../../../../shared/utils/logger";
import { fetchAccessibleBranches } from "../../../../shared/api/management";
import { useAuth } from "../../../auth/context/AuthProvider";
import { hasCityAccess } from "../../../auth/types";
import ResponsiveSheet, { SHEET_Z_INDEX } from "../../_shared/components/ResponsiveSheet";
import { BRAND_BUTTON_SX, ROUNDED_FIELD_SX, roundedMenuProps } from "../../_shared/components/roundedSelect";
import type { IBranch } from "../../inventory/types";
import { generatePassword } from "../utils/generatePassword";
import CredentialsRevealPanel from "./CredentialsRevealPanel";
import type { CreateWorkstationRequest, CreatedWorkstationTO } from "../types";

export interface CreateWorkstationDrawerProps {
    open: boolean;
    onClose: () => void;
    create: (request: CreateWorkstationRequest) => Promise<CreatedWorkstationTO>;
    /** Branch the roster is scoped to, pre-selected for a city-level caller. */
    defaultBranchId?: string;
}

export const WORKSTATION_NAME_HELPER =
    "The login name is generated from the branch name when you create it (for example ws-saar-1). It will not change if the branch is renamed later.";
export const WORKSTATION_NAME_FIXED_NOTE =
    "This login name is fixed. It stays the same even if the branch is renamed.";

export default function CreateWorkstationDrawer({ open, onClose, create, defaultBranchId }: CreateWorkstationDrawerProps): React.JSX.Element {
    const { role } = useAuth();
    const cityAccess = hasCityAccess(role);

    const [password, setPassword] = useState("");
    const [branches, setBranches] = useState<IBranch[]>([]);
    const [branchesLoaded, setBranchesLoaded] = useState(false);
    const [selectedBranchId, setSelectedBranchId] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [credentials, setCredentials] = useState<{ username: string; password: string } | null>(null);

    // Fetched here for the same reason HireStaffDrawer does: the ambient branch scope is not the
    // full list for a city-level caller.
    useEffect(() => {
        if (!open || !cityAccess) return;
        let cancelled = false;
        fetchAccessibleBranches(false)
            .then(all => { if (!cancelled) setBranches(all); })
            .catch(err => {
                if (cancelled) return;
                logger.error("Failed to load branches for the workstation:", err);
                setFormError("Failed to load branches");
            })
            .finally(() => { if (!cancelled) setBranchesLoaded(true); });
        return () => { cancelled = true; };
    }, [open, cityAccess]);

    useEffect(() => {
        if (!cityAccess || selectedBranchId !== "" || branches.length === 0) return;
        const seed = branches.find(b => String(b.id) === defaultBranchId) ?? branches[0];
        setSelectedBranchId(String(seed.id));
    }, [cityAccess, branches, selectedBranchId, defaultBranchId]);

    // One-time reveal: once dismissed nothing here keeps the plaintext password.
    useEffect(() => {
        if (open) return;
        setPassword("");
        setSelectedBranchId("");
        setBranchesLoaded(false);
        setFormError(null);
        setCredentials(null);
        setSubmitting(false);
    }, [open]);

    const canSubmit = password.trim() !== "" && (!cityAccess || selectedBranchId !== "");

    const handleSubmit = async (): Promise<void> => {
        if (!canSubmit) return;
        setSubmitting(true);
        setFormError(null);
        // A MANAGER's own branch is used server-side regardless, so branchId is sent for city roles only.
        const request: CreateWorkstationRequest = cityAccess ? { password, branchId: selectedBranchId } : { password };
        try {
            const created = await create(request);
            setCredentials({ username: created.username, password });
        } catch (err) {
            logger.error("Failed to create workstation:", err);
            setFormError(err instanceof Error ? err.message : "Failed to create workstation");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={credentials ? undefined : "Add workstation"}
            testId="create-workstation-drawer"
        >
            {credentials ? (
                <Box>
                    <CredentialsRevealPanel
                        title="Workstation created 🎉"
                        username={credentials.username}
                        password={credentials.password}
                        telegramLink={null}
                        onDone={onClose}
                        testIdPrefix="create-workstation"
                    />
                    <Typography
                        sx={{ mt: 2, fontSize: "0.82rem", color: "#6b7079", textAlign: "center" }}
                        data-testid="create-workstation-name-fixed"
                    >
                        {WORKSTATION_NAME_FIXED_NOTE}
                    </Typography>
                </Box>
            ) : (
                <Box>
                    {formError && (
                        <Alert severity="error" sx={{ mb: 2 }} data-testid="create-workstation-error">
                            {formError}
                        </Alert>
                    )}

                    <Typography
                        sx={{ mb: 2, fontSize: "0.85rem", color: "#6b7079" }}
                        data-testid="create-workstation-helper"
                    >
                        {WORKSTATION_NAME_HELPER}
                    </Typography>

                    <Box sx={{ display: "flex", gap: 1, mb: 2 }}>
                        <TextField
                            label="Password"
                            fullWidth
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            data-testid="create-workstation-password"
                        />
                        <Button
                            variant="outlined"
                            onClick={() => setPassword(generatePassword())}
                            data-testid="create-workstation-generate-password"
                            sx={{ borderRadius: "12px", whiteSpace: "nowrap", borderColor: "#d9d6cd", color: "#4a4f57" }}
                        >
                            Generate
                        </Button>
                    </Box>

                    {cityAccess && (
                        !branchesLoaded || branches.length > 0 ? (
                            <TextField
                                select
                                label="Branch"
                                fullWidth
                                value={selectedBranchId}
                                onChange={e => setSelectedBranchId(e.target.value)}
                                disabled={!branchesLoaded}
                                SelectProps={{ MenuProps: roundedMenuProps(SHEET_Z_INDEX + 10) }}
                                sx={{ mb: 2, ...ROUNDED_FIELD_SX }}
                                data-testid="create-workstation-branch-select"
                            >
                                {branches.map(b => (
                                    <MenuItem key={b.id} value={String(b.id)}>{b.branchName}</MenuItem>
                                ))}
                            </TextField>
                        ) : (
                            <Alert severity="warning" sx={{ mb: 2 }} data-testid="create-workstation-no-branches">
                                No branches available.
                            </Alert>
                        )
                    )}

                    <Button
                        fullWidth
                        variant="contained"
                        disableElevation
                        onClick={handleSubmit}
                        disabled={!canSubmit || submitting}
                        sx={BRAND_BUTTON_SX}
                        data-testid="create-workstation-submit"
                    >
                        Create workstation
                    </Button>
                </Box>
            )}
        </ResponsiveSheet>
    );
}
