import * as React from "react";
import { Alert, Box, Button, CircularProgress, IconButton, TextField, Typography } from "@mui/material";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { useTranslation } from "react-i18next";
import { AdminSegmentedControl } from "../../../_shared/components/AdminSegmentedControl";
import ResponsiveSheet from "../../../_shared/components/ResponsiveSheet";
import {
    ADMIN_HAIRLINE,
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../../_shared/components/adminStyles";
import type { TimeRange } from "../../../../../shared/api/management";
import type { KeetaAvailableTimeTO, KeetaTimeRangeTO } from "../../../keeta/types";
import type { UseKeetaSellingTimeResult } from "../../hooks/useKeetaSellingTime";
import { useBranchWorkingHours } from "../../hooks/useBranchWorkingHours";
import { useKeetaSellingTimeForm } from "../../hooks/useKeetaSellingTimeForm";
import type { UseKeetaSellingTimeFormResult } from "../../hooks/useKeetaSellingTimeForm";
import { KEETA_DAY_KEYS, KEETA_WEEK_DAYS, formatBahrainStamp, isPeriodTime } from "../../utils/keetaSellingTime";
import type { ScheduleDay } from "../../utils/keetaSellingTime";
import { useManagementBranchScope } from "../../../_shared/context/ManagementBranchScope";
import { ItemSwitchRow } from "./ItemSwitchRow";
import { MenuHint } from "../MenuHint";
import { ROUNDED_SMALL_FIELD_SX } from "../menuFieldSx";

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

interface SellingTimeFormProps {
    stored: KeetaAvailableTimeTO | null;
    itemName: string;
    save: UseKeetaSellingTimeResult["save"];
    onDone: () => void;
}

function SellingTimeForm({ stored, itemName, save, onDone }: SellingTimeFormProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    // Keeta sells by default whenever the store is open, so custom hours start from the working hours of the branch
    // chosen in the top bar. Read only while the sheet is open (it mounts this body per opening).
    const { homeBranch } = useManagementBranchScope();
    const prefill = useBranchWorkingHours(homeBranch?.id ?? null);
    const form = useKeetaSellingTimeForm({ stored, itemName, save, prefill, onDone });
    const { mode, submitting } = form;

    return (
        <Box>
            {form.error && (
                <Alert severity="error" sx={{ mb: 2 }} data-testid={`${TEST_ID}-error`}>
                    {form.error}
                </Alert>
            )}

            {stored !== null && stored.code === 2 && (
                <Box
                    data-testid={`${TEST_ID}-ranges-current`}
                    sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.5, mb: 2, display: "flex", alignItems: "flex-start", gap: 1 }}
                >
                    <Box sx={{ flexGrow: 1, minWidth: 0, display: "grid", gap: 0.5 }}>
                        <DateRangeLines ranges={stored.available} />
                    </Box>
                    <MenuHint text={t("item.keetaTime.rangesReplace")} label={t("item.keetaTime.summaryRanges")} testId={`${TEST_ID}-ranges-hint`} />
                </Box>
            )}

            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
                <AdminSegmentedControl<ChosenMode>
                    ariaLabel={t("item.keetaTime.title")}
                    value={mode === "ranges" ? null : mode}
                    onChange={form.setMode}
                    disabled={submitting}
                    options={[
                        { value: "all", label: t("item.keetaTime.allDay"), testId: `${TEST_ID}-mode-all` },
                        { value: "weekly", label: t("item.keetaTime.weekly"), testId: `${TEST_ID}-mode-weekly` },
                    ]}
                />
                {mode === "weekly" && (
                    <MenuHint text={t("item.keetaTime.weeklyHint")} label={t("item.keetaTime.weekly")} testId={`${TEST_ID}-weekly-hint`} />
                )}
            </Box>

            {mode === "weekly" && (
                <Box data-testid={`${TEST_ID}-week`} sx={{ display: "grid", gap: 1, mb: 2 }}>
                    {KEETA_WEEK_DAYS.map(day => (
                        <WeekDay key={day} day={day} form={form} />
                    ))}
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
                sx={{ width: 104, ...ROUNDED_SMALL_FIELD_SX }}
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
                sx={{ width: 104, ...ROUNDED_SMALL_FIELD_SX }}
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
