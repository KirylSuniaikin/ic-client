import * as React from "react";
import { Box, Dialog } from "@mui/material";
import { useTranslation } from "react-i18next";
import { StaffRoles } from "../../../auth/types";
import { ADMIN_PAGE_BG } from "../../_shared/components/adminStyles";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { MenuNoticeProvider } from "../context/MenuNoticeContext";
import { MenuChannelStrip, MenuSyncButton, useMenuChannelSync } from "./channels/MenuChannelSync";
import { MenuEditorSections } from "./MenuEditorSections";

const BODY_SX = { maxWidth: 1000, width: "100%", mx: "auto", px: { xs: 1.5, sm: 3 }, py: { xs: 1.5, sm: 2.5 }, boxSizing: "border-box" };

interface MenuEditorScreenProps {
    open: boolean;
    onClose: () => void;
    role: StaffRoles | null;
}

/**
 * The Menu screen. The owner gets everything we sell (categories, items, modifiers, ingredients, prep products) and
 * the one Sync to channels button that sends it to every delivery channel. A manager gets recipes, prep products
 * and, while modifier groups are on, modifiers. Who may open it at all is decided by whoever mounts this.
 */
export function MenuEditorScreen({ open, onClose, role }: MenuEditorScreenProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const title = t("screens.menu");

    return (
        <Dialog
            fullScreen
            open={open}
            onClose={onClose}
            PaperProps={{ sx: { backgroundColor: ADMIN_PAGE_BG } }}
            data-testid="menu-editor-screen"
        >
            <MenuNoticeProvider>
                {role === StaffRoles.OWNER
                    ? <OwnerMenuBody onClose={onClose} title={title} />
                    : <ManagerMenuBody onClose={onClose} title={title} />}
            </MenuNoticeProvider>
        </Dialog>
    );
}

interface MenuBodyProps {
    onClose: () => void;
    title: string;
}

/** Inside the dialog, so the channels are read only while the screen is open. */
function OwnerMenuBody({ onClose, title }: MenuBodyProps): React.JSX.Element {
    const sync = useMenuChannelSync();
    return (
        <>
            <ManagementTopBar title={title} onBack={onClose} actions={<MenuSyncButton sync={sync} />} />
            <Box sx={BODY_SX}>
                <MenuChannelStrip sync={sync} />
                <MenuEditorSections role={StaffRoles.OWNER} />
            </Box>
        </>
    );
}

/** No channel sync: its reads and writes are the owner's alone. */
function ManagerMenuBody({ onClose, title }: MenuBodyProps): React.JSX.Element {
    return (
        <>
            <ManagementTopBar title={title} onBack={onClose} />
            <Box sx={BODY_SX}>
                <MenuEditorSections role={StaffRoles.MANAGER} />
            </Box>
        </>
    );
}
