import { Box, Button, Typography } from "@mui/material";
import DashboardOutlinedIcon from "@mui/icons-material/DashboardOutlined";
import ManageAccountsOutlinedIcon from "@mui/icons-material/ManageAccountsOutlined";
import { BRAND_RED } from "../../../shared/utils/theme";
import { AccountType } from "../accountType";

export type AccountTypeHeaderProps = {
    type: AccountType;
    // No onChange => no "Change" control (fixed account type).
    onChange?: () => void;
    // Locks "Change" while a login request is in flight.
    disabled?: boolean;
};

export function AccountTypeHeader({ type, onChange, disabled }: AccountTypeHeaderProps): JSX.Element {
    const isWorkstation = type === "WORKSTATION";
    return (
        <Box
            sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.5,
                mb: 3,
                p: 1.5,
                borderRadius: "12px",
                border: "1px solid #f1eae4",
            }}
        >
            <Box sx={{ color: BRAND_RED, display: "flex" }}>
                {isWorkstation ? <DashboardOutlinedIcon /> : <ManageAccountsOutlinedIcon />}
            </Box>
            <Typography fontWeight={700} color="#3b352c" sx={{ flex: 1 }}>
                {isWorkstation ? "Workstation" : "Personal account"}
            </Typography>
            {onChange && (
                <Button size="small" onClick={onChange} disabled={disabled} sx={{ textTransform: "none", color: BRAND_RED, fontWeight: 600 }}>
                    Change
                </Button>
            )}
        </Box>
    );
}
