import { Box, Button, Typography } from "@mui/material";
import ReceiptLongRoundedIcon from "@mui/icons-material/ReceiptLongRounded";
import { BRAND_RED } from "../../../../shared/utils/theme";

type Props = {
    onOpen: () => void;
};

// Same card chrome as ShiftsLauncherCard (DESIGN.md card surface).
export default function MySalarySlipsCard({ onOpen }: Props): JSX.Element {
    return (
        <Box
            data-testid="personal-salary-slips-card"
            sx={{
                borderRadius: 4,
                border: "1px solid #f1eae4",
                bgcolor: "#ffffff",
                boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
                p: 2,
                mt: 2,
                display: "flex",
                alignItems: "center",
                gap: 2,
            }}
        >
            <Box
                sx={{
                    width: 48, height: 48, borderRadius: "50%", bgcolor: "#FCE9E9", color: BRAND_RED,
                    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                }}
            >
                <ReceiptLongRoundedIcon />
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ color: "#3b352c", fontWeight: 600 }}>My salary slips</Typography>
                <Typography variant="body2" sx={{ color: "#8a807a" }}>Download the slips issued to you.</Typography>
            </Box>
            <Button onClick={onOpen} sx={{ textTransform: "none", fontWeight: 700, color: BRAND_RED }}>
                Open
            </Button>
        </Box>
    );
}
