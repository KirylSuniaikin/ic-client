import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { WorkingHoursSchedule } from "../../../../shared/api/management";
import type { UseScheduleResult } from "../../config/hooks/useSchedule";
import type { KeetaAvailableTimeTO } from "../types";
import {
    AvailableTimeConversionError,
    SCHEDULE_DAY_LABEL_KEYS,
    keetaWeeklyToSchedule,
    scheduleToKeetaWeekly,
} from "../utils/availableTime";

/**
 * Lets EditScheduleDialog, which is written against the branch store-hours hook, edit a Keeta weekly
 * selling window held in the product or category form instead of a branch's saved hours.
 *
 * The form owns `value`; this hook only holds the unsaved edit. `save()` never reaches a server: it
 * converts the edit to Keeta's seven weekly strings and hands the result to `onChange`. A schedule that
 * cannot be converted sets `error` (the dialog stays open on it) and leaves the edit dirty.
 */
export function useTimeWindowEditor(
    value: KeetaAvailableTimeTO | null,
    onChange: (next: KeetaAvailableTimeTO) => void
): UseScheduleResult {
    const { t } = useTranslation("keetaAdmin");
    const schedule = useMemo<WorkingHoursSchedule | null>(
        () => (value !== null && value.code === 1 ? keetaWeeklyToSchedule(value.values) : null),
        [value]
    );
    // undefined: nothing edited since the last save or reset, so the dialog shows the saved schedule.
    const [draft, setDraft] = useState<WorkingHoursSchedule | undefined>(undefined);
    const [error, setError] = useState<string | null>(null);
    const localSchedule = draft ?? schedule;

    const setLocalSchedule = useCallback((next: WorkingHoursSchedule): void => {
        setDraft(next);
    }, []);

    const reset = useCallback((): void => {
        setDraft(undefined);
        setError(null);
    }, []);

    const save = useCallback(async (): Promise<void> => {
        if (draft === undefined) return;
        setError(null);
        let values: string[];
        try {
            values = scheduleToKeetaWeekly(draft);
        } catch (failure) {
            if (!(failure instanceof AvailableTimeConversionError)) throw failure;
            const day = t(SCHEDULE_DAY_LABEL_KEYS[failure.day]);
            setError(
                failure.problem === "INVALID_TIME"
                    ? t("catalog.timeWindow.errors.INVALID_TIME", { day, value: failure.value ?? "" })
                    : t("catalog.timeWindow.errors.END_NOT_AFTER_START", { day })
            );
            return;
        }
        onChange({ code: 1, values });
        setDraft(undefined);
    }, [draft, onChange, t]);

    return {
        schedule,
        loading: false,
        error,
        localSchedule,
        setLocalSchedule,
        dirty: draft !== undefined,
        save,
        reset,
    };
}
