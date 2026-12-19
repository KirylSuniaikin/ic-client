import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { WorkingHoursSchedule } from "../../../../shared/api/management";
import { describeError } from "../../_shared/utils/requestText";
import type { KeetaAvailableTimeTO } from "../../keeta/types";
import { useMenuNotice } from "../context/MenuNoticeContext";
import {
    AvailableTimeConversionError,
    KEETA_DAY_KEYS,
    addPeriod as addPeriodTo,
    modeOf,
    removePeriod as removePeriodFrom,
    sameSellingTime,
    setDayOpen as setDayOpenIn,
    setPeriodTime as setPeriodTimeIn,
    toSellingTimeRequest,
    weekOf,
} from "../utils/keetaSellingTime";
import type { ScheduleDay, SellingTimeMode } from "../utils/keetaSellingTime";
import type { UseKeetaSellingTimeResult } from "./useKeetaSellingTime";

export interface UseKeetaSellingTimeFormResult {
    /** "ranges" only while a stored date-range value is untouched: no button stands for it. */
    mode: SellingTimeMode;
    setMode: (mode: "all" | "weekly") => void;
    week: WorkingHoursSchedule;
    setDayOpen: (day: ScheduleDay, open: boolean) => void;
    addPeriod: (day: ScheduleDay) => void;
    removePeriod: (day: ScheduleDay, index: number) => void;
    setPeriodTime: (day: ScheduleDay, index: number, end: boolean, text: string) => void;
    submitting: boolean;
    /** Save was pressed once; from then on a time that does not read as one is marked on its field. */
    attempted: boolean;
    /** A period the client cannot send, worded with its day, or the server's refusal verbatim. */
    error: string | null;
    submit: () => Promise<void>;
}

interface KeetaSellingTimeFormOptions {
    /** The value the sheet opened with; the sheet remounts its body on every opening. */
    stored: KeetaAvailableTimeTO | null;
    itemName: string;
    save: UseKeetaSellingTimeResult["save"];
    /**
     * The branch's working hours: the week the owner starts from when a value with no week of its own (the default,
     * same as working hours, or date ranges) turns into weekly hours. Null keeps every day closed.
     */
    prefill?: WorkingHoursSchedule | null;
    /** Called once the time is saved, or there was nothing to save, and the sheet can close. */
    onDone: () => void;
}

/**
 * The selling-time sheet's draft: all day, or a week of periods. Save checks only that each period reads as a time
 * and ends after it starts; every other rule is the server's, shown as it words it. Saved by its own call.
 */
export function useKeetaSellingTimeForm({ stored, itemName, save, prefill = null, onDone }: KeetaSellingTimeFormOptions): UseKeetaSellingTimeFormResult {
    const { t } = useTranslation("menuAdmin");
    const { t: tKeeta } = useTranslation("keetaAdmin");
    const notify = useMenuNotice();
    const [mode, setModeState] = useState<SellingTimeMode>(() => modeOf(stored));
    const [week, setWeek] = useState<WorkingHoursSchedule>(() => weekOf(stored));
    // Set at the first change to the week: working hours that arrive later never overwrite what the owner typed.
    const weekEdited = useRef(false);
    const [submitting, setSubmitting] = useState(false);
    const [attempted, setAttempted] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const mounted = useRef(true);
    // A ref as well as the state: two clicks in one tick both see the state from before the first.
    const submittingRef = useRef(false);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    // A stored week is the owner's own; only a value without one starts from the branch's working hours.
    const storedHasWeek = modeOf(stored) === "weekly";
    useEffect(() => {
        if (prefill === null || storedHasWeek || weekEdited.current) return;
        setWeek(prefill);
    }, [prefill, storedHasWeek]);

    const editWeek = useCallback((change: (prev: WorkingHoursSchedule) => WorkingHoursSchedule): void => {
        weekEdited.current = true;
        setWeek(change);
    }, []);
    const setMode = useCallback((next: "all" | "weekly"): void => setModeState(next), []);
    const setDayOpen = useCallback((day: ScheduleDay, open: boolean): void => editWeek(prev => setDayOpenIn(prev, day, open)), [editWeek]);
    const addPeriod = useCallback((day: ScheduleDay): void => editWeek(prev => addPeriodTo(prev, day)), [editWeek]);
    const removePeriod = useCallback((day: ScheduleDay, index: number): void => editWeek(prev => removePeriodFrom(prev, day, index)), [editWeek]);
    const setPeriodTime = useCallback(
        (day: ScheduleDay, index: number, end: boolean, text: string): void => editWeek(prev => setPeriodTimeIn(prev, day, index, end, text)),
        [editWeek]
    );

    const describeProblem = (failure: AvailableTimeConversionError): string => {
        const day = tKeeta(`days.${KEETA_DAY_KEYS[failure.day]}`);
        return t(`item.keetaTime.errors.${failure.problem}`, { day, value: failure.value ?? "" });
    };

    const submit = async (): Promise<void> => {
        if (submittingRef.current) return;
        setAttempted(true);
        // A stored date range nobody replaced: nothing was chosen, so nothing is sent.
        if (mode === "ranges") {
            onDone();
            return;
        }
        let request: KeetaAvailableTimeTO | null;
        try {
            request = toSellingTimeRequest(mode, week);
        } catch (failure) {
            if (!(failure instanceof AvailableTimeConversionError)) throw failure;
            setError(describeProblem(failure));
            return;
        }
        if (sameSellingTime(request, stored)) {
            onDone();
            return;
        }
        submittingRef.current = true;
        setSubmitting(true);
        setError(null);
        try {
            await save(request);
        } catch (failure) {
            submittingRef.current = false;
            if (!mounted.current) return;
            setError(describeError(failure, t("common.requestFailed")));
            setSubmitting(false);
            return;
        }
        // `submitting` stays on: the sheet is closing, and a second Save would repeat the write.
        notify({ kind: "saved", name: t("item.keetaTime.noticeName", { name: itemName }), warnings: [] });
        onDone();
    };

    return { mode, setMode, week, setDayOpen, addPeriod, removePeriod, setPeriodTime, submitting, attempted, error, submit };
}
