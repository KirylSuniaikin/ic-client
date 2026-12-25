import { ButtonBase, Box, Typography } from "@mui/material";
import DashboardOutlinedIcon from "@mui/icons-material/DashboardOutlined";
import ManageAccountsOutlinedIcon from "@mui/icons-material/ManageAccountsOutlined";
import { BRAND_RED } from "../../../shared/utils/theme";
import { AccountType } from "../accountType";

export type AccountTypeChooserProps = {
    onSelect: (type: AccountType) => void;
    disabled?: boolean;
};

type Option = { type: AccountType; title: string; subtitle: string; icon: JSX.Element };

const OPTIONS: ReadonlyArray<Option> = [
    {
        type: "WORKSTATION",
        title: "Workstation",
        subtitle: "Kitchen tablet or till of a branch",
        icon: <DashboardOutlinedIcon />,
    },
    {
        type: "PERSONAL",
        title: "Personal account",
        subtitle: "Your score, shifts and salary slips",
        icon: <ManageAccountsOutlinedIcon />,
    },
];

export function AccountTypeChooser({ onSelect, disabled }: AccountTypeChooserProps): JSX.Element {
    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Typography variant="h6" component="h2" fontWeight="bold" color="#3b352c">
                How are you signing in?
            </Typography>
            {OPTIONS.map(({ type, title, subtitle, icon }) => {
                const titleId = `account-type-${type}-title`;
                const subtitleId = `account-type-${type}-subtitle`;
                return (
                    <ButtonBase
                        key={type}
                        disabled={disabled}
                        onClick={() => onSelect(type)}
                        aria-labelledby={titleId}
                        aria-describedby={subtitleId}
                        sx={{
                            width: "100%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "flex-start",
                            gap: 2,
                            textAlign: "left",
                            p: 2.5,
                            borderRadius: "16px",
                            border: "1px solid #f1eae4",
                            boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
                            "&:hover, &:focus-visible": { borderColor: BRAND_RED },
                        }}
                    >
                        <Box sx={{ color: BRAND_RED, display: "flex" }}>{icon}</Box>
                        <Box>
                            <Typography id={titleId} fontWeight={700} color="#3b352c">
                                {title}
                            </Typography>
                            <Typography id={subtitleId} variant="body2" color="#8a807a">
                                {subtitle}
                            </Typography>
                        </Box>
                    </ButtonBase>
                );
            })}
        </Box>
    );
}
