import * as React from "react";
import { Box, Dialog } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ADMIN_PAGE_BG } from "../../_shared/components/adminStyles";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { MenuNoticeProvider } from "../context/MenuNoticeContext";
import { MenuChannelStrip, MenuSyncButton, useMenuChannelSync } from "./channels/MenuChannelSync";
import { MenuEditorSections } from "./MenuEditorSections";

interface MenuEditorScreenProps {
    open: boolean;
    onClose: () => void;
    /** A manager's view: only the Modifiers section, and no call to an owner-only endpoint. */
    modifiersOnly?: boolean;
}

/**
 * The Menu screen: for the owner everything we sell (categories, items, modifiers, ingredients) and the one Sync to
 * channels button; with `modifiersOnly` just the Modifiers section. Who gets which is decided by whoever mounts this.
 */
export function MenuEditorScreen({ open, onClose, modifiersOnly = false }: MenuEditorScreenProps): React.JSX.Element {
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
                {modifiersOnly
                    ? <ManagerMenuBody onClose={onClose} title={t("screens.menu")} />
                    : <MenuEditorBody onClose={onClose} title={t("screens.menu")} />}
            </MenuNoticeProvider>
        </Dialog>
    );
}

/** A manager's body: no channel sync (it reads owner-only endpoints), only the Modifiers section. */
function ManagerMenuBody({ onClose, title }: { onClose: () => void; title: string }): React.JSX.Element {
    return (
        <>
            <ManagementTopBar title={title} onBack={onClose} />
            <Box sx={{ maxWidth: 1000, width: "100%", mx: "auto", px: { xs: 1.5, sm: 3 }, py: { xs: 1.5, sm: 2.5 }, boxSizing: "border-box" }}>
                <MenuEditorSections modifiersOnly />
            </Box>
        </>
    );
}

/** Inside the dialog, so the channels are read only while the screen is open. */
function MenuEditorBody({ onClose, title }: { onClose: () => void; title: string }): React.JSX.Element {
    const sync = useMenuChannelSync();
    return (
        <>
            <ManagementTopBar title={title} onBack={onClose} actions={<MenuSyncButton sync={sync} />} />
            <Box sx={{ maxWidth: 1000, width: "100%", mx: "auto", px: { xs: 1.5, sm: 3 }, py: { xs: 1.5, sm: 2.5 }, boxSizing: "border-box" }}>
                <MenuChannelStrip sync={sync} />
                <MenuEditorSections />
            </Box>
        </>
    );
}
