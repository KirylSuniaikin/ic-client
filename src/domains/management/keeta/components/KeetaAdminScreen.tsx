import * as React from "react";
import { Alert, Box, Button, Dialog } from "@mui/material";
import { useTranslation } from "react-i18next";
import { LoadingIndicator } from "../../../../shared/components/LoadingIndicator";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { useKeetaStatus } from "../hooks/useKeetaStatus";
import { KEETA_PAGE_BG } from "./keetaStyles";
import { KeetaStatusTab } from "./status/KeetaStatusTab";

interface KeetaAdminScreenProps {
    open: boolean;
    onClose: () => void;
}

/**
 * The owner's Keeta area: the integration status with the menu sync history, read once here. The menu is
 * sent from Config → Menu → Aggregators. OWNER-only is decided by whoever mounts this.
 */
export function KeetaAdminScreen({ open, onClose }: KeetaAdminScreenProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const keeta = useKeetaStatus();
    const { status } = keeta;

    return (
        <Dialog
            fullScreen
            open={open}
            onClose={onClose}
            PaperProps={{ sx: { backgroundColor: KEETA_PAGE_BG } }}
            data-testid="keeta-admin-screen"
        >
            <ManagementTopBar title={t("title")} onBack={onClose} />
            <Box sx={{ maxWidth: 1000, width: "100%", mx: "auto", px: { xs: 1.5, sm: 3 }, py: { xs: 1.5, sm: 2.5 }, boxSizing: "border-box" }}>
                {status && !status.enabled && (
                    <Alert severity="warning" sx={{ mb: 2 }} data-testid="keeta-disabled-banner">
                        {t("disabledBanner")}
                    </Alert>
                )}

                {keeta.error && (
                    <Alert
                        severity="error"
                        sx={{ mb: 2 }}
                        data-testid="keeta-status-error"
                        action={
                            <Button color="inherit" size="small" onClick={() => void keeta.reload()} disabled={keeta.loading}>
                                {t("common.retry")}
                            </Button>
                        }
                    >
                        {t("status.loadFailed", { error: keeta.error })}
                    </Alert>
                )}

                {status === null
                    ? !keeta.error && <LoadingIndicator minHeight={240} />
                    : <KeetaStatusTab status={status} keeta={keeta} />}
            </Box>
        </Dialog>
    );
}
