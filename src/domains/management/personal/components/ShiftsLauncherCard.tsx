import { Box, Button, Typography } from "@mui/material";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import { BRAND_RED } from "../../../../shared/utils/theme";

type Props = {
    onOpen: () => void;
};

// Card chrome from DESIGN.md (the same surface the old hours card used): radius 4 (16 px),
// #f1eae4 hairline, soft card shadow, tinted roundel. It is what the cook lands on after leaving
// the full-screen Shifts view, so the page is never blank.
export default function ShiftsLauncherCard({ onOpen }: Props): JSX.Element {
    return (
        <Box
            data-testid="personal-shifts-card"
            sx={{
                borderRadius: 4,
                border: "1px solid #f1eae4",
                bgcolor: "#ffffff",
                boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
                p: 2,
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
                <ScheduleRoundedIcon />
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography sx={{ color: "#3b352c", fontWeight: 600 }}>Shifts</Typography>
                <Typography variant="body2" sx={{ color: "#8a807a" }}>Add or correct your own shift hours.</Typography>
            </Box>
            <Button onClick={onOpen} sx={{ textTransform: "none", fontWeight: 700, color: BRAND_RED }}>
                Open shifts
            </Button>
        </Box>
    );
}
