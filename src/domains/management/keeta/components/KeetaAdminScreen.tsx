import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, Dialog, ToggleButton, ToggleButtonGroup } from "@mui/material";
import { useTranslation } from "react-i18next";
import { LoadingIndicator } from "../../../../shared/components/LoadingIndicator";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { useKeetaStatus } from "../hooks/useKeetaStatus";
import { KeetaMenuTab } from "./menu/KeetaMenuTab";
import { KEETA_PAGE_BG, KEETA_TABS_SX } from "./keetaStyles";
import { KeetaStatusTab } from "./status/KeetaStatusTab";

type KeetaTab = "menu" | "status";

interface KeetaAdminScreenProps {
    open: boolean;
    onClose: () => void;
}

/**
 * The owner's Keeta area: a Menu tab (the catalog editor and Sync to Keeta) and a Status tab. The
 * status is read once here and shared by both tabs. OWNER-only is decided by whoever mounts this.
 */
export function KeetaAdminScreen({ open, onClose }: KeetaAdminScreenProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const keeta = useKeetaStatus();
    const [tab, setTab] = useState<KeetaTab>("menu");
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
                <Box sx={{ pb: 1.5, overflowX: "auto", whiteSpace: "nowrap" }}>
                    <ToggleButtonGroup
                        exclusive
                        size="small"
                        value={tab}
                        // MUI types the emitted value as `any`; the buttons only emit a KeetaTab, and a
                        // click on the selected one emits null, which keeps the tab where it is.
                        onChange={(_, next: KeetaTab | null) => {
                            if (next !== null) setTab(next);
                        }}
                        sx={KEETA_TABS_SX}
                    >
                        <ToggleButton value="menu" data-testid="keeta-tab-menu">{t("tabs.menu")}</ToggleButton>
                        <ToggleButton value="status" data-testid="keeta-tab-status">{t("tabs.status")}</ToggleButton>
                    </ToggleButtonGroup>
                </Box>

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
                    : tab === "menu"
                        ? <KeetaMenuTab status={status} />
                        : <KeetaStatusTab status={status} keeta={keeta} />}
            </Box>
        </Dialog>
    );
}
