import * as React from "react";
import { useEffect, useState } from "react";
import { Alert, Box, Button, Stack, TextField, Typography } from "@mui/material";
import ResponsiveSheet from "../../_shared/components/ResponsiveSheet";
import { BRAND_BUTTON_SX, NEUTRAL_BUTTON_SX } from "../../_shared/components/roundedSelect";
import { logger } from "../../../../shared/utils/logger";
import { shortStaffName, staffDisplayName } from "../../../../shared/utils/staffName";
import { generatePassword } from "../utils/generatePassword";
import type { StaffAdminTO } from "../types";
import { StaffRoles } from "../../../auth/types";
import CredentialsRevealPanel from "./CredentialsRevealPanel";


export interface ResetPasswordDrawerProps {
    open: boolean;
    target: StaffAdminTO | null;
    onClose: () => void;
    resetPassword: (id: number, password: string) => Promise<void>;
    /** Workstations only: the server generates the new 6-digit code and this resolves to it. */
    resetWorkstationCode: (id: number) => Promise<string>;
}

export default function ResetPasswordDrawer({
    open,
    target,
    onClose,
    resetPassword,
    resetWorkstationCode,
}: ResetPasswordDrawerProps): React.JSX.Element {
    // A workstation never gets a typed password: its 6-digit code is generated server-side.
    const isWorkstation = target?.role === StaffRoles.WORKSTATION;
    const [password, setPassword] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [revealed, setRevealed] = useState(false);

    // Seeded on open: unlike hire, where the manager is filling five fields anyway, a reset has
    // exactly one input and the generated value is the answer almost every time.
    useEffect(() => {
        if (open && !isWorkstation) setPassword(generatePassword());
    }, [open, isWorkstation]);

    // One-time reveal: once dismissed, nothing here still holds the plaintext.
    useEffect(() => {
        if (open) return;
        setPassword("");
        setSubmitting(false);
        setFormError(null);
        setRevealed(false);
    }, [open]);

    const handleSubmit = async (): Promise<void> => {
        if (!target || (!isWorkstation && password.trim() === "")) return;
        setSubmitting(true);
        setFormError(null);
        try {
            if (isWorkstation) {
                // The code lives only in this drawer's state; the close effect wipes it.
                setPassword(await resetWorkstationCode(target.id));
            } else {
                await resetPassword(target.id, password);
            }
            setRevealed(true);
        } catch (err) {
            logger.error("Failed to reset staff password:", err);
            // The field is deliberately not cleared: the manager may want to retry the same value.
            setFormError(err instanceof Error ? err.message : "Failed to reset the password");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <ResponsiveSheet
            open={open}
            onClose={onClose}
            title={revealed ? undefined : isWorkstation ? "New login code" : "Reset password"}
            subtitle={revealed ? undefined : `${target ? shortStaffName(staffDisplayName(target)) : undefined} (${target?.username})`}
            testId="reset-password-drawer"
        >
            {revealed && target ? (
                <CredentialsRevealPanel
                    title={isWorkstation ? "New login code" : "Password reset"}
                    username={target.username}
                    password={password}
                    secretKind={isWorkstation ? "loginCode" : "password"}
                    onDone={onClose}
                    testIdPrefix="reset-password"
                />
            ) : (
                <Box>
                    {formError && (
                        <Alert severity="error" sx={{ mb: 2 }} data-testid="reset-password-error">
                            {formError}
                        </Alert>
                    )}

                    {isWorkstation ? (
                        <Typography
                            sx={{ mb: 2, fontSize: "0.9rem", color: "#4a4f57" }}
                            data-testid="reset-password-code-helper"
                        >
                            A new 6-digit login code will be generated and shown once. The old code
                            stops working straight away.
                        </Typography>
                    ) : (
                        <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
                            <TextField
                                label="New password"
                                fullWidth
                                value={password}
                                onChange={e => setPassword(e.target.value)}
                                data-testid="reset-password-field"
                            />
                            <Button
                                variant="outlined"
                                onClick={() => setPassword(generatePassword())}
                                sx={{ whiteSpace: "nowrap", borderRadius: "12px", borderColor: "#d9d6cd", color: "#4a4f57" }}
                                data-testid="reset-password-generate"
                            >
                                Generate
                            </Button>
                        </Stack>
                    )}

                    {/* Says the true thing: there is no passwordChangedAt and no revocation
                        list, so a token issued before this reset keeps working until it
                        expires. Deactivation is the action that cuts access immediately. */}
                    <Alert severity="info" sx={{ mb: 2.5 }}>
                        {isWorkstation
                            ? "Tablets that are already signed in stay signed in. To sign them out, deactivate the workstation."
                            : "Resetting does not sign this person out. To end their current session, deactivate the account."}
                    </Alert>

                    <Button
                        fullWidth
                        variant="contained"
                        disableElevation
                        disabled={submitting || (!isWorkstation && password.trim() === "")}
                        onClick={() => { void handleSubmit(); }}
                        sx={{ ...BRAND_BUTTON_SX, mb: 1 }}
                        data-testid="reset-password-submit"
                    >
                        {isWorkstation ? "Generate new code" : "Reset password"}
                    </Button>
                    <Button
                        fullWidth
                        variant="outlined"
                        onClick={onClose}
                        disabled={submitting}
                        sx={NEUTRAL_BUTTON_SX}
                    >
                        Cancel
                    </Button>
                </Box>
            )}
        </ResponsiveSheet>
    );
}
