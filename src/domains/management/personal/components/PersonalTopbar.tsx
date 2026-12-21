import { Box, Button, ButtonBase, Typography } from "@mui/material";
import LogoutIcon from "@mui/icons-material/Logout";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import { BRAND_RED } from "../../../../shared/utils/theme";

type Props = {
    userName: string;
    onProfileOpen: () => void;
    logout: () => void;
};

// A cook's account has no sidebar: everything it needs is a card on the home itself, so the
// slot the menu button used to fill holds the sign-out instead.
export default function PersonalTopbar({ userName, onProfileOpen, logout }: Props): JSX.Element {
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

            <Button
                variant="outlined"
                size="small"
                onClick={logout}
                startIcon={<LogoutIcon sx={{ fontSize: "16px" }} />}
                sx={{
                    flexShrink: 0, whiteSpace: "nowrap", textTransform: "none", fontWeight: 600,
                    border: `1px solid ${BRAND_RED}`, borderRadius: "999px", padding: "4px 14px", color: BRAND_RED,
                    height: "40px", "&:hover": { backgroundColor: "#fff5f5", borderColor: BRAND_RED },
                }}
            >
                Sign out
            </Button>
        </Box>
    );
}
