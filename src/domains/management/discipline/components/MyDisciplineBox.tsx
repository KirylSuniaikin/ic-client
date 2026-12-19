import React, { useEffect, useRef } from "react";
import { Box, Typography } from "@mui/material";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { logger } from "../../../../shared/utils/logger";
import { useMyDiscipline } from "../hooks/useMyDiscipline";
import { partitionViolations } from "../violations";
import ViolationList from "./ViolationList";

export type MyDisciplineBoxProps = {
    onOpen: () => void;
    // true while the host's MyProfileDrawer is open; the box re-fetches when this goes true -> false.
    drawerOpen: boolean;
};

// Shown only while the person has active or pending violations. The whole box is one control that
// opens the full profile popup, so the rows inside are read-only.
const MyDisciplineBox: React.FC<MyDisciplineBoxProps> = ({ onOpen, drawerOpen }) => {
    const { record, error, refresh } = useMyDiscipline(true);

    // The drawer owns its own fetch, so an explanation submitted inside it is invisible here until
    // we re-read after it closes.
    const wasOpenRef = useRef<boolean>(drawerOpen);
    useEffect(() => {
        if (wasOpenRef.current && !drawerOpen) refresh();
        wasOpenRef.current = drawerOpen;
    }, [drawerOpen, refresh]);

    useEffect(() => {
        if (error !== null) logger.error("Failed to load own discipline for the discipline box:", error);
    }, [error]);

    if (error !== null || record === null) return null;
    const { active, pending } = partitionViolations(record.violations);
    const shown = [...active, ...pending];
    if (shown.length === 0) return null;

    return (
        <Box
            role="button"
            tabIndex={0}
            aria-label="Open my profile"
            data-testid="my-discipline-box"
            onClick={onOpen}
            onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>): void => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpen();
                }
            }}
            sx={{
                bgcolor: "#ffffff",
                border: "1px solid #f1eae4",
                borderLeft: `4px solid ${BRAND_RED}`,
                borderRadius: 4,
                boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
                p: 2,
                mb: 2,
                cursor: "pointer",
                minWidth: 0,
                // Many rows must not push the page content off a phone screen.
                maxHeight: { xs: "40vh", sm: "50vh" },
                overflowY: "auto",
            }}
        >
            <Typography sx={{ fontWeight: 700, fontSize: 15, mb: 1 }}>
                {`Violations (${shown.length})`}
            </Typography>
            {active.length > 0 && (
                <ViolationList violations={active} emptyText="" testIdPrefix="box-active-violation" />
            )}
            {pending.length > 0 && (
                <ViolationList violations={pending} emptyText="" testIdPrefix="box-pending-violation" />
            )}
        </Box>
    );
};

export default MyDisciplineBox;
