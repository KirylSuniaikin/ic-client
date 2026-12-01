import React, {useState} from "react";
import {Capacitor} from "@capacitor/core";
import {
    Box, Button, Card, CardContent, Checkbox, CircularProgress, FormControlLabel, FormGroup, Grid, Typography,
} from "@mui/material";
import {StaffRoles, hasCityAccess} from "../../../auth/types";
import {downloadReportExport} from "../../../../shared/api/management";
import {downloadBlob} from "../../discipline/utils/downloadBlob";
import {BRAND_RED} from "../../../../shared/utils/theme";
import type {ReportExportType} from "../types";
import {
    REPORT_EXPORT_OPTIONS, currentCalendarMonth, inCanonicalOrder, isYearMonth, previousCalendarMonth,
} from "../reportExport";
import {inputStyle} from "./VatReportCard";

export interface ReportsExportCardProps {
    branchId: string;
    role: StaffRoles | null;
}

const captionSx = {ml: 0.5, mb: 0.5, display: "block", fontWeight: 600, color: "text.secondary"};

// The gate lives in an outer component so the body's hooks are never called conditionally.
export function ReportsExportCard(props: ReportsExportCardProps): JSX.Element | null {
    const canExport = props.role === StaffRoles.MANAGER || hasCityAccess(props.role);
    // The native shell cannot save a blob download (see DisciplinaryDocumentActions).
    if (!canExport || Capacitor.isNativePlatform()) return null;
    return <ReportsExportCardBody {...props}/>;
}

function ReportsExportCardBody({branchId, role}: ReportsExportCardProps): JSX.Element {
    const [month, setMonth] = useState<string>(() => previousCalendarMonth(new Date()));
    const [selected, setSelected] = useState<Set<ReportExportType>>(() => new Set());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const options = REPORT_EXPORT_OPTIONS.filter((option) => !option.ownerOnly || role === StaffRoles.OWNER);
    const canDownload = selected.size > 0 && isYearMonth(month) && !busy;

    const toggle = (type: ReportExportType): void => {
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(type)) next.delete(type);
            else next.add(type);
            return next;
        });
    };

    const handleDownload = async (): Promise<void> => {
        setBusy(true);
        setError(null);
        try {
            const {blob, filename} = await downloadReportExport(branchId, month, inCanonicalOrder(selected));
            downloadBlob(blob, filename);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : "Something went wrong");
        } finally {
            setBusy(false);
        }
    };

    return (
        <Card variant="outlined"
              sx={{mb: 2, borderRadius: 3, borderColor: '#eee', backgroundColor: '#fff', boxShadow: 3, mt: 1}}>
            <CardContent sx={{pb: 2, "&:last-child": {pb: 2}}}>
                <Box sx={{display: "flex", alignItems: "center", gap: 1, mb: 2}}>
                    <Typography variant="subtitle1" fontWeight="bold">
                        Download reports
                    </Typography>
                </Box>

                <Grid container spacing={2} alignItems="flex-end">
                    <Grid size={{xs: 12, sm: 3}}>
                        <Typography variant="caption" component="label" htmlFor="reports-export-month" sx={captionSx}>
                            Month
                        </Typography>
                        <input
                            id="reports-export-month"
                            type="month"
                            value={month}
                            max={currentCalendarMonth(new Date())}
                            onChange={(e) => setMonth(e.target.value)}
                            style={inputStyle}
                        />
                    </Grid>

                    <Grid size={{xs: 12, sm: 6}}>
                        <FormGroup row>
                            {options.map((option) => (
                                <FormControlLabel
                                    key={option.type}
                                    control={
                                        <Checkbox
                                            checked={selected.has(option.type)}
                                            onChange={() => toggle(option.type)}
                                        />
                                    }
                                    label={option.label}
                                />
                            ))}
                        </FormGroup>
                    </Grid>

                    <Grid size={{xs: 12, sm: 3}}>
                        <Button
                            variant="contained"
                            fullWidth
                            onClick={() => void handleDownload()}
                            disabled={!canDownload}
                            startIcon={busy ? <CircularProgress size={20} color="inherit"/> : undefined}
                            sx={{
                                backgroundColor: BRAND_RED,
                                color: '#fff',
                                py: 1.2,
                                borderRadius: 2,
                                textTransform: 'none',
                                fontWeight: 'bold',
                                boxShadow: "none",
                                '&:hover': {
                                    backgroundColor: '#c73c3d',
                                    boxShadow: "0 4px 12px rgba(228, 75, 76, 0.2)"
                                },
                            }}
                        >
                            Download
                        </Button>
                        {error && (
                            <Typography role="alert" color="error" variant="body2" sx={{mt: 0.5}}>
                                {error}
                            </Typography>
                        )}
                    </Grid>
                </Grid>
            </CardContent>
        </Card>
    );
}
