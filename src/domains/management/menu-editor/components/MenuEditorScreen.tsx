import * as React from "react";
import { Box, Dialog } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ADMIN_PAGE_BG } from "../../_shared/components/adminStyles";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { MenuNoticeProvider } from "../context/MenuNoticeContext";
import { MenuEditorSections } from "./MenuEditorSections";

interface MenuEditorScreenProps {
    open: boolean;
    onClose: () => void;
}

/** The owner's Menu screen: items, extras & drizzles and ingredients. OWNER-only is decided by whoever mounts this. */
export function MenuEditorScreen({ open, onClose }: MenuEditorScreenProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");

    return (
        <Dialog
            fullScreen
            open={open}
            onClose={onClose}
            PaperProps={{ sx: { backgroundColor: ADMIN_PAGE_BG } }}
            data-testid="menu-editor-screen"
        >
            <MenuNoticeProvider>
                <ManagementTopBar title={t("screens.menu")} onBack={onClose} />
                <Box sx={{ maxWidth: 1000, width: "100%", mx: "auto", px: { xs: 1.5, sm: 3 }, py: { xs: 1.5, sm: 2.5 }, boxSizing: "border-box" }}>
                    <MenuEditorSections />
                </Box>
            </MenuNoticeProvider>
        </Dialog>
    );
}
