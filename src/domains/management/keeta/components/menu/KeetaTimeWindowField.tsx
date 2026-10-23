import * as React from "react";
import { useState } from "react";
import { Box, Button, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import EditScheduleDialog from "../../../config/components/EditScheduleDialog";
import { useTimeWindowEditor } from "../../hooks/useTimeWindowEditor";
import type { KeetaAvailableTimeTO, KeetaTimeRangeTO } from "../../types";
import { KEETA_WEEK_DAYS, SCHEDULE_DAY_LABEL_KEYS, formatBahrainStamp } from "../../utils/availableTime";
import { KEETA_HAIRLINE, KEETA_PILL_BUTTON_SX, KEETA_TEXT, KEETA_TEXT_MUTED } from "../keetaStyles";

type WindowMode = "all" | "weekly";

interface KeetaTimeWindowFieldProps {
    value: KeetaAvailableTimeTO | null;
    onChange: (next: KeetaAvailableTimeTO | null) => void;
    disabled?: boolean;
}

/**
 * When a category or product is sold: all day, or a weekly window edited in the store-hours dialog. A
 * window set as date ranges (code 2) is only shown: it has no editor here, and "All day" clears it.
 */
export function KeetaTimeWindowField({ value, onChange, disabled = false }: KeetaTimeWindowFieldProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const [dialogOpen, setDialogOpen] = useState(false);
    const editor = useTimeWindowEditor(value, onChange);
    const { reset } = editor;

    const closeDialog = (): void => {
        // An edit that was not saved is dropped, so the next opening starts from the saved window.
        reset();
        setDialogOpen(false);
    };

    const chooseAllDay = (): void => {
        reset();
        onChange(null);
    };

    return (
        <Box data-testid="keeta-time-window">
            <Typography variant="caption" sx={{ color: KEETA_TEXT_MUTED, display: "block", mb: 0.5 }}>
                {t("catalog.timeWindow.title")}
            </Typography>

            {value !== null && value.code === 2 ? (
                <DateRanges ranges={value.available} disabled={disabled} onAllDay={chooseAllDay} />
            ) : (
                <>
                    <ToggleButtonGroup
                        exclusive
                        size="small"
                        value={modeOf(value)}
                        disabled={disabled}
                        // MUI types the emitted value as `any`; the buttons only emit a WindowMode, and a
                        // click on the selected one emits null, which keeps the choice where it is.
                        onChange={(_, next: WindowMode | null) => {
                            if (next === "all") chooseAllDay();
                            if (next === "weekly") setDialogOpen(true);
                        }}
                        sx={{ "& .MuiToggleButton-root": { textTransform: "none", px: 2, borderRadius: 999 } }}
                    >
                        <ToggleButton value="all" data-testid="keeta-time-window-all">{t("catalog.timeWindow.allDay")}</ToggleButton>
                        <ToggleButton value="weekly" data-testid="keeta-time-window-weekly">{t("catalog.timeWindow.weekly")}</ToggleButton>
                    </ToggleButtonGroup>
                    {value !== null && value.code === 1 && (
                        <WeeklySummary values={value.values} disabled={disabled} onEdit={() => setDialogOpen(true)} />
                    )}
                </>
            )}

            <EditScheduleDialog
                open={dialogOpen}
                onClose={closeDialog}
                scheduleHook={editor}
                title={t("catalog.timeWindow.dialogTitle")}
            />
        </Box>
    );
}

function modeOf(value: KeetaAvailableTimeTO | null): WindowMode {
    return value !== null && value.code === 1 ? "weekly" : "all";
}

interface WeeklySummaryProps {
    values: string[];
    disabled: boolean;
    onEdit: () => void;
}

function WeeklySummary({ values, disabled, onEdit }: WeeklySummaryProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return (
        <Box sx={{ mt: 1, border: `1px solid ${KEETA_HAIRLINE}`, borderRadius: 3, p: 1.5 }} data-testid="keeta-time-window-summary">
            {KEETA_WEEK_DAYS.map((day, index) => {
                const periods = (values[index] ?? "").trim();
                return (
                    <Box key={day} sx={{ display: "flex", gap: 1, py: 0.25 }}>
                        <Typography variant="body2" sx={{ width: 110, flexShrink: 0, color: KEETA_TEXT_MUTED }}>
                            {t(SCHEDULE_DAY_LABEL_KEYS[day])}
                        </Typography>
                        <Typography variant="body2" sx={{ color: KEETA_TEXT, fontWeight: 600 }}>
                            {periods === "" ? t("catalog.timeWindow.notSold") : periods}
                        </Typography>
                    </Box>
                );
            })}
            <Button size="small" onClick={onEdit} disabled={disabled} sx={{ ...KEETA_PILL_BUTTON_SX, mt: 1 }} data-testid="keeta-time-window-edit">
                {t("catalog.timeWindow.editHours")}
            </Button>
        </Box>
    );
}

interface DateRangesProps {
    ranges: KeetaTimeRangeTO[];
    disabled: boolean;
    onAllDay: () => void;
}

function DateRanges({ ranges, disabled, onAllDay }: DateRangesProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return (
        <Box sx={{ border: `1px solid ${KEETA_HAIRLINE}`, borderRadius: 3, p: 1.5 }} data-testid="keeta-time-window-ranges">
            <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED, mb: 0.5 }}>
                {t("catalog.timeWindow.dateRanges")}
            </Typography>
            {ranges.map(range => (
                <Typography key={`${range.startTimestamp}-${range.endTimestamp ?? ""}`} variant="body2" sx={{ color: KEETA_TEXT, fontWeight: 600 }}>
                    {range.endTimestamp === undefined || range.endTimestamp === null
                        ? t("catalog.timeWindow.openEnded", { start: formatBahrainStamp(range.startTimestamp) })
                        : t("catalog.timeWindow.range", {
                            start: formatBahrainStamp(range.startTimestamp),
                            end: formatBahrainStamp(range.endTimestamp),
                        })}
                </Typography>
            ))}
            <Button size="small" onClick={onAllDay} disabled={disabled} sx={{ ...KEETA_PILL_BUTTON_SX, mt: 1 }} data-testid="keeta-time-window-reset">
                {t("catalog.timeWindow.allDay")}
            </Button>
        </Box>
    );
}
