import { Box, Button, Typography } from "@mui/material";
import SchoolRoundedIcon from "@mui/icons-material/SchoolRounded";
import { useNavigate } from "react-router-dom";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { LEARN_BASE } from "../../../learning/learnRoute";

// Card chrome from DESIGN.md, the same as SpoilageCard. It asks the server for nothing: Learn loads when it opens.
export default function LearnCard(): JSX.Element {
    const navigate = useNavigate();
    return (
        <Box
            data-testid="learn-card"
            sx={{
                borderRadius: 4, border: "1px solid #f1eae4", bgcolor: "#ffffff",
                boxShadow: "0 2px 12px rgba(0,0,0,0.08)", p: 2,
            }}
        >
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                <Box
                    sx={{
                        width: 48, height: 48, borderRadius: "50%", bgcolor: "#FCE9E9", color: BRAND_RED,
                        display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                    }}
                >
                    <SchoolRoundedIcon />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ color: "#3b352c", fontWeight: 800, fontSize: "1.5rem", lineHeight: 1.2 }}>Learn</Typography>
                    <Typography variant="body2" sx={{ color: "#8a807a" }}>Lessons and courses</Typography>
                </Box>
            </Box>
            <Button
                fullWidth
                onClick={() => navigate(LEARN_BASE)}
                sx={{ mt: 1.5, textTransform: "none", fontWeight: 700, color: BRAND_RED, bgcolor: "#FCE9E9", borderRadius: 3 }}
            >
                Open lessons ›
            </Button>
        </Box>
    );
}
