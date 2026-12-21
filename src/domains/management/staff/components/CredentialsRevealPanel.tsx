import * as React from "react";
import { useEffect, useState } from "react";
import { Alert, Box, Button, TextField, Typography } from "@mui/material";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import { logger } from "../../../../shared/utils/logger";
import { BRAND_BUTTON_SX, NEUTRAL_BUTTON_SX } from "../../_shared/components/roundedSelect";
import { copyToClipboard } from "../utils/copyToClipboard";


export interface CredentialsRevealPanelProps {
    /** Heading above the credentials, e.g. "Successfully added" or "Password reset". */
    title: string;
    username: string;
    password: string;
    onDone: () => void;
    /** Prefix for this panel's data-testids, so each host keeps its own stable selectors. */
    testIdPrefix: string;
    /**
     * Telegram connect link for the account this panel is revealing credentials for.
     * Optional and backward compatible: omitted or null/undefined means "no link to show or
     * copy" — the panel behaves exactly as it does today (this is ResetPasswordDrawer's case,
     * always, and HireStaffDrawer's case when link generation was skipped or failed).
     */
    telegramLink?: string | null;
    /**
     * "loginCode" for a workstation: `password` then holds its 6-digit code, shown large and
     * spaced so it can be read off one screen and typed on a kitchen tablet. Defaults to "password".
     */
    secretKind?: "password" | "loginCode";
}

// "042195" -> "042 195": two groups of three are far easier to read aloud and retype.
function formatLoginCode(code: string): string {
    return code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
}

// The one-time reveal of a plaintext password. Extracted from HireStaffDrawer so the reset flow
// shows the identical thing rather than a second, subtly different copy -- the clipboard failure
// path in particular carries a real invariant: copyToClipboard THROWS on a failed execCommand,
// and a password the user believes was copied but wasn't is unrecoverable, because this is the
// only time it is ever displayed.
export default function CredentialsRevealPanel({
    title,
    username,
    password,
    onDone,
    testIdPrefix,
    telegramLink,
    secretKind = "password",
}: CredentialsRevealPanelProps): React.JSX.Element {
    const isLoginCode = secretKind === "loginCode";
    const [copied, setCopied] = useState(false);
    const [autoCopied, setAutoCopied] = useState(false);
    const [copyError, setCopyError] = useState<string | null>(null);

    // Two shapes: the legacy two-part string, unchanged, or the three-line format the manager
    // needs to forward to a freshly hired staff member -- login, password, and the mandatory
    // Telegram link, in that order.
    const buildCopyText = (): string =>
        telegramLink
            ? `login: ${username}\npassword: ${password}\ntelegram link to receive updates(mandatory to click): ${telegramLink}`
            : `${username} / ${password}`;

    // Copy the moment the credentials appear: this is the only time the password is ever shown,
    // and the copy is what the manager is here for.
    //
    // A refusal is NOT surfaced as an error. Some WebViews reject a clipboard write outside a
    // user gesture, and this one runs after an await, so refusal is expected rather than
    // exceptional -- the button below is still there and unchanged. The only unrecoverable
    // outcome would be claiming a copy that did not happen, which is why success is set from the
    // resolved promise and nowhere else.
    useEffect(() => {
        let cancelled = false;
        void (async (): Promise<void> => {
            try {
                await copyToClipboard(buildCopyText());
                if (cancelled) return;
                setCopied(true);
                setAutoCopied(true);
            } catch (err) {
                logger.warn("Automatic clipboard copy was refused; the copy button still works:", err);
            }
        })();
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [username, password, telegramLink]);

    const handleCopy = async (): Promise<void> => {
        try {
            await copyToClipboard(buildCopyText());
            setCopyError(null);
            setCopied(true);
        } catch (err) {
            logger.error("Failed to copy credentials to clipboard:", err);
            setCopied(false);
            setCopyError(err instanceof Error ? err.message : "Failed to copy to clipboard");
        }
    };

    return (
        <Box data-testid={`${testIdPrefix}-credentials`}>
            <Typography sx={{ fontSize: "1.15rem", fontWeight: 700, mb: 2, textAlign: "center", color: "#1f2430" }}>
                {title}
            </Typography>
            <TextField
                label="Login"
                fullWidth
                value={username}
                InputProps={{ readOnly: true }}
                sx={{ mb: 2 }}
                data-testid={`${testIdPrefix}-credentials-username`}
            />
            {isLoginCode ? (
                <Box
                    sx={{
                        mb: 2,
                        py: 2,
                        px: 1,
                        borderRadius: "12px",
                        border: "1px solid #d9d6cd",
                        backgroundColor: "#faf9f6",
                        textAlign: "center",
                    }}
                >
                    <Typography sx={{ fontSize: "0.8rem", color: "#6b7079", mb: 0.5 }}>
                        Login code
                    </Typography>
                    <Typography
                        component="div"
                        sx={{
                            fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
                            fontSize: { xs: "2.25rem", sm: "2.75rem" },
                            fontWeight: 700,
                            letterSpacing: "0.12em",
                            color: "#1f2430",
                            whiteSpace: "pre",
                            lineHeight: 1.2,
                        }}
                        data-testid={`${testIdPrefix}-credentials-code`}
                    >
                        {formatLoginCode(password)}
                    </Typography>
                </Box>
            ) : (
                <TextField
                    label="Password"
                    fullWidth
                    value={password}
                    InputProps={{ readOnly: true }}
                    sx={{ mb: 2 }}
                    data-testid={`${testIdPrefix}-credentials-password`}
                />
            )}
            {telegramLink && (
                <TextField
                    label="Telegram link"
                    fullWidth
                    value={telegramLink}
                    InputProps={{ readOnly: true }}
                    sx={{ mb: 2 }}
                    data-testid={`${testIdPrefix}-credentials-telegram-link`}
                />
            )}
            {autoCopied && (
                <Box
                    sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        mb: 2,
                        px: 1.5,
                        py: 1.25,
                        borderRadius: "12px",
                        backgroundColor: "#eefaf3",
                        color: "#1f6f4a",
                    }}
                    data-testid={`${testIdPrefix}-auto-copied`}
                >
                    <CheckCircleRoundedIcon sx={{ fontSize: "1.1rem" }} />
                    <Typography sx={{ fontSize: "0.85rem", fontWeight: 600 }}>
                        Copied to your clipboard.
                    </Typography>
                </Box>
            )}

            <Alert severity="warning" sx={{ mb: 2, borderRadius: "12px" }}>
                {isLoginCode
                    ? "This code will not be shown again. Write it down or copy it now."
                    : "This password will not be shown again."}
            </Alert>
            {copyError && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid={`${testIdPrefix}-copy-error`}>
                    {copyError}
                </Alert>
            )}
            <Button
                fullWidth
                variant="contained"
                onClick={handleCopy}
                disableElevation
                sx={{ ...BRAND_BUTTON_SX, mb: 1 }}
                data-testid={`${testIdPrefix}-copy-button`}
            >
                {copied ? "Copied!" : isLoginCode ? "Copy login and code" : "Copy credentials"}
            </Button>
            <Button fullWidth variant="outlined" onClick={onDone} sx={NEUTRAL_BUTTON_SX}>
                Done
            </Button>
        </Box>
    );
}
