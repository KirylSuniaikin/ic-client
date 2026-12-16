import { useState } from "react";
import { Box, ButtonBase, IconButton, Typography } from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import AdminNavDrawer from "../../_shared/components/AdminNavDrawer";
import { StaffRoles } from "../../../auth/types";
import { BRAND_RED } from "../../../../shared/utils/theme";

type Props = {
    userName: string;
    onShiftsOpen: () => void;
    onProfileOpen: () => void;
    onWriteOffsOpen: () => void;
    logout: () => void;
};

export default function PersonalTopbar({
    userName, onShiftsOpen, onProfileOpen, onWriteOffsOpen, logout,
}: Props): JSX.Element {
    const [navOpen, setNavOpen] = useState<boolean>(false);

    return (
        <Box
            sx={{
                display: "flex", alignItems: "center", gap: 1, px: 1, py: 1,
                backgroundColor: "#fbfaf6", borderBottom: "1px solid #ddd",
                position: "sticky", top: 0, zIndex: 10,
            }}
        >
            <ButtonBase
                aria-label="My profile"
                data-testid="personal-topbar-profile-button"
                onClick={onProfileOpen}
                sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0, pl: 0.5, textAlign: "left" }}
            >
                <PersonOutlineIcon sx={{ fontSize: "1.1rem", color: "#8a8f98" }} />
                <Box sx={{ minWidth: 0 }}>
                    <Typography noWrap data-testid="personal-topbar-user"
                        sx={{ fontSize: "0.9rem", fontWeight: 600, color: "#1f2430", lineHeight: 1.2 }}>
                        {userName}
                    </Typography>
                    <Typography noWrap sx={{ fontSize: "0.7rem", color: "#8a8f98", textTransform: "capitalize", lineHeight: 1.2 }}>
                        cook
                    </Typography>
                </Box>
            </ButtonBase>

            <Box sx={{ flexGrow: 1 }} />

            <IconButton
                aria-label="Menu"
                onClick={() => setNavOpen(true)}
                size="small"
                sx={{
                    border: `1px solid ${BRAND_RED}`, borderRadius: "999px", padding: "4px 10px", color: BRAND_RED,
                    height: "40px", "&:hover": { backgroundColor: "#fff5f5", borderColor: BRAND_RED },
                }}
            >
                <MenuIcon sx={{ fontSize: "16px" }} />
            </IconButton>

            <AdminNavDrawer
                open={navOpen}
                onClose={() => setNavOpen(false)}
                role={StaffRoles.COOK}
                userName={userName}
                activeTab="orders"
                handlers={{ onShiftManagementPageOpen: onShiftsOpen, onWriteOffsOpen, logout }}
            />
        </Box>
    );
}
