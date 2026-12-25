import * as React from "react";
import { Box, ButtonBase, Typography } from "@mui/material";
import DashboardOutlinedIcon from "@mui/icons-material/DashboardOutlined";
import ManageAccountsOutlinedIcon from "@mui/icons-material/ManageAccountsOutlined";
import { BRAND_RED } from "../../../../shared/utils/theme";
import ResponsiveSheet from "../../_shared/components/ResponsiveSheet";

export type AddAccountKind = "WORKSTATION" | "PERSONAL";

export type AddAccountSheetProps = {
    open: boolean;
    onClose: () => void;
    onSelect: (kind: AddAccountKind) => void;
};

type Option = { kind: AddAccountKind; title: string; subtitle: string; icon: React.JSX.Element };

// Same two choices, icons and wording as the login page, so "workstation" means one thing everywhere.
const OPTIONS: ReadonlyArray<Option> = [
    {
        kind: "WORKSTATION",
        title: "Workstation",
        subtitle: "Kitchen tablet or till of a branch",
        icon: <DashboardOutlinedIcon />,
    },
    {
        kind: "PERSONAL",
        title: "Personal account",
        subtitle: "A manager or cook with their own login",
        icon: <ManageAccountsOutlinedIcon />,
    },
];

export default function AddAccountSheet({ open, onClose, onSelect }: AddAccountSheetProps): React.JSX.Element {
    return (
        <ResponsiveSheet open={open} onClose={onClose} title="Add account" maxWidth={440} testId="add-account-sheet">
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                {OPTIONS.map(({ kind, title, subtitle, icon }) => (
                    <ButtonBase
                        key={kind}
                        data-testid={`add-account-${kind.toLowerCase()}`}
                        onClick={() => onSelect(kind)}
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
                            bgcolor: "#fff",
                            boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
                            "&:hover, &:focus-visible": { borderColor: BRAND_RED },
                        }}
                    >
                        <Box sx={{ color: BRAND_RED, display: "flex" }}>{icon}</Box>
                        <Box>
                            <Typography fontWeight={700} color="#3b352c">{title}</Typography>
                            <Typography variant="body2" color="#8a807a">{subtitle}</Typography>
                        </Box>
                    </ButtonBase>
                ))}
            </Box>
        </ResponsiveSheet>
    );
}
