import React, { useEffect, useState } from "react";
import { Box, Button, CircularProgress, Drawer, Typography, useMediaQuery } from "@mui/material";
import { StaffRoles } from "../../../auth/types";
import theme, { BRAND_RED } from "../../../../shared/utils/theme";
import MySalarySlipsSheet from "../../personal/components/MySalarySlipsSheet";
import ResponsiveSheet, { SHEET_Z_INDEX } from "../../_shared/components/ResponsiveSheet";
import { useMyMonthHours } from "../../personal/hooks/useMyMonthHours";
import type { UseMyMonthHoursResult } from "../../personal/hooks/useMyMonthHours";
import { useMyDiscipline } from "../hooks/useMyDiscipline";
import type { UseStaffDisciplineResult } from "../hooks/useStaffDiscipline";
import { partitionViolations } from "../violations";
import ProfileHeader from "./ProfileHeader";
import ProfileStats from "./ProfileStats";
import MyViolationSections from "./MyViolationSections";
import ViolationFocusSheet from "./ViolationFocusSheet";

export type MyProfileDrawerProps = {
    open: boolean;
    onClose: () => void;
    userName: string;
    role: StaffRoles | null;
    /** The violation a notification is about: shown in its own sheet above the profile once the record has it. */
    focusViolationId?: number;
};

const ErrorText: React.FC<{ message: string }> = ({ message }) => (
    <Typography role="alert" variant="body2" color="error" sx={{ mb: 1 }}>{message}</Typography>
);

const DESKTOP_MAX_WIDTH = 560;

// The same content in both presentations; only the shell around it differs.
type ProfileBodyProps = Pick<MyProfileDrawerProps, "userName" | "role"> & {
    discipline: UseStaffDisciplineResult;
    hours: UseMyMonthHoursResult;
    onOpenSalarySlips: () => void;
};

// REVIEWER and WORKSTATION get 403 from the self-slip endpoints; neither normally sees this popup.
const hasSalarySlips = (role: StaffRoles | null): boolean =>
    role !== null && role !== StaffRoles.REVIEWER && role !== StaffRoles.WORKSTATION;

const ProfileBody: React.FC<ProfileBodyProps> = ({ userName, role, discipline, hours, onOpenSalarySlips }) => {
    const { record } = discipline;
    const { active } = partitionViolations(record?.violations ?? []);

    return (
        <Box data-testid="my-profile-drawer">
            <ProfileHeader name={userName} role={role} zone={record?.zone ?? null} />
            <ProfileStats
                score={record?.score ?? null}
                zone={record?.zone ?? null}
                activeCount={record === null ? null : active.length}
                hours={hours.hours}
            />

            {hasSalarySlips(role) && (
                <Button
                    onClick={onOpenSalarySlips}
                    variant="outlined"
                    fullWidth
                    sx={{ mt: 2, textTransform: "none", fontWeight: 700, color: BRAND_RED, borderColor: BRAND_RED, borderRadius: "12px" }}
                >
                    My salary slips
                </Button>
            )}

            {discipline.error !== null && <ErrorText message={discipline.error} />}
            {hours.error !== null && <ErrorText message={hours.error} />}
            {(discipline.loading || hours.loading) && <CircularProgress size={20} />}

            {record !== null && <MyViolationSections record={record} onChanged={discipline.refresh} showHistory />}
        </Box>
    );
};

// Phones keep the bottom sheet from DESIGN.md. From 600 px it is a centred dialog through
// ResponsiveSheet (no title: ProfileHeader is the heading), because a bottom sheet strands its
// content against the bottom edge of a wide screen. Both sit at SHEET_Z_INDEX so the popup paints
// above the full-screen Shifts view the cook has open behind it.
const MyProfileDrawer: React.FC<MyProfileDrawerProps> = ({ open, onClose, userName, role, focusViolationId }) => {
    const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
    // Hooks live here, not in the body: the sheets unmount their children while closing, and the
    // data must not blank out mid-animation.
    const discipline = useMyDiscipline(open);
    const hours = useMyMonthHours(open);
    const [slipsOpen, setSlipsOpen] = useState<boolean>(false);
    const body = (
        <ProfileBody
            userName={userName}
            role={role}
            discipline={discipline}
            hours={hours}
            onOpenSalarySlips={() => setSlipsOpen(true)}
        />
    );
    // Once closed, the profile underneath is what the employee came back to; it does not pop up again.
    const [dismissedFocusId, setDismissedFocusId] = useState<number | null>(null);
    // A later notification about the same violation, after the popup was closed, opens it again.
    useEffect(() => {
        if (!open) setDismissedFocusId(null);
    }, [open]);
    // A violation not on the record (cancelled away, someone else's) leaves just the profile.
    const focusViolation = focusViolationId === undefined
        ? null
        : discipline.record?.violations.find((v) => v.id === focusViolationId) ?? null;
    // After the profile shell so it is the newest modal and paints above it.
    const slipsSheet = hasSalarySlips(role)
        ? <MySalarySlipsSheet open={open && slipsOpen} onClose={() => setSlipsOpen(false)} />
        : null;
    const focusSheet = focusViolation !== null ? (
        <ViolationFocusSheet
            open={open && dismissedFocusId !== focusViolation.id}
            violation={focusViolation}
            onClose={() => setDismissedFocusId(focusViolation.id)}
            onChanged={discipline.refresh}
        />
    ) : null;

    if (!isMobile) {
        return (
            <>
                <ResponsiveSheet open={open} onClose={onClose} maxWidth={DESKTOP_MAX_WIDTH}>
                    {body}
                </ResponsiveSheet>
                {slipsSheet}
                {focusSheet}
            </>
        );
    }

    return (
        <>
        <Drawer
            anchor="bottom"
            open={open}
            onClose={onClose}
            sx={{ zIndex: SHEET_Z_INDEX }}
            PaperProps={{
                sx: {
                    borderTopLeftRadius: 16,
                    borderTopRightRadius: 16,
                    maxHeight: "90vh",
                    overflowY: "auto",
                    maxWidth: { sm: 500 },
                    mx: { sm: "auto" },
                },
            }}
        >
            <Box sx={{ p: 3, pb: 4 }}>
                <Box sx={{ width: 40, height: 4, bgcolor: "grey.300", borderRadius: 2, mx: "auto", mb: 2 }} />
                {body}
            </Box>
        </Drawer>
        {slipsSheet}
        {focusSheet}
        </>
    );
};

export default MyProfileDrawer;
