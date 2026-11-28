import * as React from "react";
import { Alert, Box, Button, CircularProgress, IconButton, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { useTranslation } from "react-i18next";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import {
    ADMIN_HAIRLINE,
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../../_shared/components/adminStyles";
import { ROUNDED_FIELD_SX } from "../../../_shared/components/roundedSelect";
import type { TimeRange } from "../../../../../shared/api/management";
import type { KeetaAvailableTimeTO, KeetaTimeRangeTO } from "../../../keeta/types";
import type { UseKeetaSellingTimeResult } from "../../hooks/useKeetaSellingTime";
import { useKeetaSellingTimeForm } from "../../hooks/useKeetaSellingTimeForm";
import type { UseKeetaSellingTimeFormResult } from "../../hooks/useKeetaSellingTimeForm";
import { KEETA_DAY_KEYS, KEETA_WEEK_DAYS, formatBahrainStamp, isPeriodTime } from "../../utils/keetaSellingTime";
import type { ScheduleDay } from "../../utils/keetaSellingTime";
import { ItemSwitchRow } from "./ItemSwitchRow";

const TEST_ID = "menu-item-keeta-time";

interface KeetaSellingTimeSheetProps {
    open: boolean;
    /** The stored value the sheet starts from; null is all day. */
    stored: KeetaAvailableTimeTO | null;
    itemName: string;
    save: UseKeetaSellingTimeResult["save"];
    onClose: () => void;
}

/** Sets an item's Keeta selling time with its own Save, apart from the item's: all day, or periods per weekday. */
export function KeetaSellingTimeSheet({ open, stored, itemName, save, onClose }: KeetaSellingTimeSheetProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <ResponsiveSheet open={open} onClose={onClose} title={t("item.keetaTime.title")} maxWidth={560} testId={`${TEST_ID}-sheet`}>
            {/* The sheet mounts its body only while open, so every opening starts from the stored value. */}
            <SellingTimeForm stored={stored} itemName={itemName} save={save} onDone={onClose} />
        </ResponsiveSheet>
    );
}

type ChosenMode = "all" | "weekly";

function asChosenMode(value: unknown): ChosenMode | null {
    return value === "all" || value === "weekly" ? value : null;
}

interface SellingTimeFormProps {
    stored: KeetaAvailableTimeTO | null;
    itemName: string;
    save: UseKeetaSellingTimeResult["save"];
    onDone: () => void;
}

function SellingTimeForm({ stored, itemName, save, onDone }: SellingTimeFormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const form = useKeetaSellingTimeForm({ stored, itemName, save, onDone });
    const { mode, submitting } = form;

    return (
        <Box>
            {form.error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid={`${TEST_ID}-error`}>
                    {form.error}
                </Alert>
            )}

            {stored !== null && stored.code === 2 && (
                <Box sx={{ mb: 2 }}>
                    <Box
                        data-testid={`${TEST_ID}-ranges-current`}
                        sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.5, mb: 0.75, display: "grid", gap: 0.5 }}
                    >
                        <DateRangeLines ranges={stored.available} />
                    </Box>
                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block" }}>
                        {t("item.keetaTime.rangesReplace")}
                    </Typography>
                </Box>
            )}

            <Box sx={{ mb: 2 }}>
                <ToggleButtonGroup
                    exclusive
                    size="small"
                    aria-label={t("item.keetaTime.title")}
                    value={mode === "ranges" ? null : mode}
                    // MUI types the emitted value as `any`; narrowed by asChosenMode, and a click on the selected
                    // button emits null, which keeps the mode where it is.
                    onChange={(_, next: unknown) => {
                        const chosen = asChosenMode(next);
                        if (chosen !== null) form.setMode(chosen);
                    }}
                    disabled={submitting}
                    sx={{ flexWrap: "wrap", "& .MuiToggleButton-root": { textTransform: "none", px: 2 } }}
                >
                    <ToggleButton value="all" data-testid={`${TEST_ID}-mode-all`}>
                        {t("item.keetaTime.allDay")}
                    </ToggleButton>
                    <ToggleButton value="weekly" data-testid={`${TEST_ID}-mode-weekly`}>
                        {t("item.keetaTime.weekly")}
                    </ToggleButton>
                </ToggleButtonGroup>
            </Box>

            {mode === "weekly" && (
                <Box sx={{ mb: 2 }}>
                    <Box data-testid={`${TEST_ID}-week`} sx={{ display: "grid", gap: 1, mb: 0.75 }}>
                        {KEETA_WEEK_DAYS.map(day => (
                            <WeekDay key={day} day={day} form={form} />
                        ))}
                    </Box>
                    <Typography variant="caption" sx={{ color: ADMIN_TEXT_MUTED, display: "block" }}>
                        {t("item.keetaTime.weeklyHint")}
                    </Typography>
                </Box>
            )}

            <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, flexWrap: "wrap" }}>
                <Button onClick={onDone} disabled={submitting} sx={ADMIN_PILL_BUTTON_SX} data-testid={`${TEST_ID}-cancel`}>
                    {t("common.cancel")}
                </Button>
                <Button
                    variant="contained"
                    disableElevation
                    onClick={() => void form.submit()}
                    disabled={submitting}
                    startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
                    sx={ADMIN_PRIMARY_BUTTON_SX}
                    data-testid={`${TEST_ID}-save`}
                >
                    {t("common.save")}
                </Button>
            </Box>
        </Box>
    );
}

interface WeekDayProps {
    day: ScheduleDay;
    form: UseKeetaSellingTimeFormResult;
}

function WeekDay({ day, form }: WeekDayProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { t: tKeeta } = useTranslation("keetaAdmin");
    const key = KEETA_DAY_KEYS[day];
    const dayName = tKeeta(`days.${key}`);
    const schedule = form.week[day];
    const { submitting } = form;

    return (
        <Box sx={{ display: "grid", gap: 1 }}>
            <ItemSwitchRow
                label={dayName}
                checked={schedule.isOpen}
                disabled={submitting}
                onChange={checked => form.setDayOpen(day, checked)}
                testId={`${TEST_ID}-switch-${key}`}
            />
            {schedule.isOpen && (
                <Box sx={{ display: "grid", gap: 1, pl: 1 }}>
                    {schedule.shifts.map((shift, index) => (
                        <PeriodRow
                            // Periods have no id of their own; the position is what the form edits them by.
                            key={index}
                            day={day}
                            dayKey={key}
                            dayName={dayName}
                            index={index}
                            shift={shift}
                            form={form}
                        />
                    ))}
                    <Box>
                        <Button
                            size="small"
                            startIcon={<AddRoundedIcon />}
                            onClick={() => form.addPeriod(day)}
                            disabled={submitting}
                            sx={ADMIN_PILL_BUTTON_SX}
                            data-testid={`${TEST_ID}-${key}-add`}
                        >
                            {t("item.keetaTime.addPeriod")}
                        </Button>
                    </Box>
                </Box>
            )}
        </Box>
    );
}

interface PeriodRowProps {
    day: ScheduleDay;
    dayKey: string;
    dayName: string;
    index: number;
    shift: TimeRange;
    form: UseKeetaSellingTimeFormResult;
}

function PeriodRow({ day, dayKey, dayName, index, shift, form }: PeriodRowProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { submitting, attempted } = form;
    const prefix = `${TEST_ID}-${dayKey}-${index}`;
    // The banner names only the first bad time; the outline marks every one, as long as it stays unreadable.
    const startInvalid = attempted && !isPeriodTime(shift[0], false);
    const endInvalid = attempted && !isPeriodTime(shift[1], true);

    return (
        <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
            <TextField
                size="small"
                value={shift[0]}
                placeholder="HH:mm"
                onChange={event => form.setPeriodTime(day, index, false, event.target.value)}
                error={startInvalid}
                disabled={submitting}
                sx={{ width: 104, ...ROUNDED_FIELD_SX }}
                inputProps={{
                    inputMode: "numeric",
                    "aria-label": t("item.keetaTime.startLabel", { day: dayName }),
                    "data-testid": `${prefix}-start`,
                }}
            />
            <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                {t("item.keetaTime.to")}
            </Typography>
            <TextField
                size="small"
                value={shift[1]}
                placeholder="HH:mm"
                onChange={event => form.setPeriodTime(day, index, true, event.target.value)}
                error={endInvalid}
                disabled={submitting}
                sx={{ width: 104, ...ROUNDED_FIELD_SX }}
                inputProps={{
                    inputMode: "numeric",
                    "aria-label": t("item.keetaTime.endLabel", { day: dayName }),
                    "data-testid": `${prefix}-end`,
                }}
            />
            <IconButton
                size="small"
                onClick={() => form.removePeriod(day, index)}
                disabled={submitting}
                aria-label={t("item.keetaTime.removePeriod")}
                data-testid={`${prefix}-remove`}
                sx={{ color: ADMIN_TEXT_MUTED }}
            >
                <DeleteOutlineRoundedIcon fontSize="small" />
            </IconButton>
        </Box>
    );
}

/** Each stored date range on its own line, in Bahrain time; shared by the card's summary and the sheet. */
export function DateRangeLines({ ranges }: { ranges: KeetaTimeRangeTO[] }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <>
            <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                {t("item.keetaTime.dateRanges")}
            </Typography>
            {ranges.map(range => (
                <Typography
                    key={`${range.startTimestamp}-${range.endTimestamp ?? ""}`}
                    variant="body2"
                    sx={{ color: ADMIN_TEXT, fontWeight: 600, wordBreak: "break-word", minWidth: 0 }}
                >
                    {range.endTimestamp === undefined || range.endTimestamp === null
                        ? t("item.keetaTime.openEnded", { start: formatBahrainStamp(range.startTimestamp) })
                        : t("item.keetaTime.range", {
                            start: formatBahrainStamp(range.startTimestamp),
                            end: formatBahrainStamp(range.endTimestamp),
                        })}
                </Typography>
            ))}
        </>
    );
}
