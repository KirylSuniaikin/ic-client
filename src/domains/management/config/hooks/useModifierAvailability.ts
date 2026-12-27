import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    fetchStaffKeetaOptions,
    fetchStaffOptionGroups,
    previewStaffOptionAvailability,
    saveStaffOptionAvailability,
    setStaffKeetaOptionEnabled,
} from "../../../../shared/api/staffModifiers";
import { describeError } from "../../_shared/utils/requestText";
import type { KeetaStatusChangeTO } from "../../keeta/types";
import { describeStatusChange } from "../../keeta/utils/keetaStatusText";
import type { WarningTO } from "../../menu-editor/types";
import { requiredGroupSentence } from "../../menu-editor/utils/optionBranchPlan";
import type {
    ModifierNotice,
    ModifierRow,
    ModifierSaveResult,
    StaffKeetaOptionGroupTO,
    StaffOptionAvailabilityRequest,
    StaffOptionGroupTO,
} from "../modifierAvailabilityTypes";

export interface KeetaOptionGroupRows {
    groupId: number;
    groupName: string;
    options: ModifierRow[];
}

export interface OptionGroupRows {
    groupId: number;
    groupName: string;
    options: ModifierRow[];
}

export interface ModifierAvailability {
    loaded: boolean;
    loadError: string | null;
    saving: boolean;
    /** For the branch the hook was given. */
    optionGroups: OptionGroupRows[];
    /** Global, read once. */
    keetaGroups: KeetaOptionGroupRows[];
    allBranches: boolean;
    setAllBranches(on: boolean): void;
    dirty: boolean;
    notices: ModifierNotice[];
    toggleOption(id: number): void;
    toggleKeetaOption(id: number): void;
    /** Dry run of the staged option rows; makes no call and answers [] when none is staged. */
    preview(): Promise<WarningTO[]>;
    save(): Promise<ModifierSaveResult>;
    discard(): void;
}

// These outcomes leave the database holding the new value; the other three revert it.
const KEPT_OUTCOMES: readonly string[] = ["PUSHED", "PARTIAL", "SAVED_NOT_PUSHED"];

function row(prefix: string, id: number, name: string, enabled: boolean): ModifierRow {
    return { key: `${prefix}-${id}`, id, name, enabled, originalEnabled: enabled };
}

function optionGroupRows(groups: StaffOptionGroupTO[]): OptionGroupRows[] {
    return groups.map(group => ({
        groupId: group.groupId,
        groupName: group.groupName,
        options: group.options.map(option => row("option", option.optionId, option.name, option.available)),
    }));
}

function keetaGroupRows(groups: StaffKeetaOptionGroupTO[]): KeetaOptionGroupRows[] {
    return groups.map(group => ({
        groupId: group.groupId,
        groupName: group.groupName,
        options: group.options.map(option => row("keeta", option.optionId, option.name, option.enabled)),
    }));
}

function isStaged(candidate: ModifierRow): boolean {
    return candidate.enabled !== candidate.originalEnabled;
}

function flip(rows: ModifierRow[], id: number): ModifierRow[] {
    return rows.map(candidate => (candidate.id === id ? { ...candidate, enabled: !candidate.enabled } : candidate));
}

function reset(rows: ModifierRow[]): ModifierRow[] {
    return rows.map(candidate => (isStaged(candidate) ? { ...candidate, enabled: candidate.originalEnabled } : candidate));
}

function resetGroups<G extends { options: ModifierRow[] }>(groups: G[]): G[] {
    return groups.map(group => ({ ...group, options: reset(group.options) }));
}

/** The row after Keeta answered: the new value is both its value and its baseline. */
function settle(groups: KeetaOptionGroupRows[], optionId: number, enabled: boolean): KeetaOptionGroupRows[] {
    return groups.map(group => ({
        ...group,
        options: group.options.map(candidate =>
            candidate.id === optionId ? { ...candidate, enabled, originalEnabled: enabled } : candidate
        ),
    }));
}

/**
 * The staff Modifiers section's state: the option groups of one branch, the Keeta-only list, the staged switches,
 * and the one Save that sends them. It lives in the screen that owns the Save button (a branch switch replaces the
 * section while it reloads). The option groups are read again on every branch change, with a sequence guard so a
 * slow earlier answer cannot overwrite a newer one; the Keeta-only list is global and read once. With `active`
 * false nothing is requested.
 */
export function useModifierAvailability(branchId: string, active: boolean = true): ModifierAvailability {
    const { t } = useTranslation("menuAdmin");
    const { t: tKeeta } = useTranslation("keetaAdmin");
    const [keetaLoaded, setKeetaLoaded] = useState(false);
    const [optionsLoaded, setOptionsLoaded] = useState(false);
    const [keetaError, setKeetaError] = useState<string | null>(null);
    const [optionsError, setOptionsError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [optionGroups, setOptionGroups] = useState<OptionGroupRows[]>([]);
    const [keetaGroups, setKeetaGroups] = useState<KeetaOptionGroupRows[]>([]);
    const [allBranches, setAllBranchesState] = useState(false);
    const [notices, setNotices] = useState<ModifierNotice[]>([]);
    const savingRef = useRef(false);
    const optionSequence = useRef(0);
    // What the last dry run already told the user, so the answer to the real write does not repeat it.
    const shownMessages = useRef<string[]>([]);
    const translate = useRef(t);
    translate.current = t;

    useEffect(() => {
        if (!active) return;
        let cancelled = false;
        fetchStaffKeetaOptions().then(
            groups => {
                if (cancelled) return;
                setKeetaGroups(keetaGroupRows(groups));
                setKeetaLoaded(true);
            },
            (failure: unknown) => {
                if (cancelled) return;
                setKeetaError(describeError(failure, translate.current("common.requestFailed")));
                setKeetaLoaded(true);
            }
        );
        return () => {
            cancelled = true;
        };
    }, [active]);

    useEffect(() => {
        if (!active) return;
        const sequence = ++optionSequence.current;
        setOptionsLoaded(false);
        setAllBranchesState(false);
        fetchStaffOptionGroups(branchId).then(
            groups => {
                if (sequence !== optionSequence.current) return;
                setOptionGroups(optionGroupRows(groups));
                setOptionsError(null);
                setOptionsLoaded(true);
            },
            (failure: unknown) => {
                if (sequence !== optionSequence.current) return;
                setOptionsError(describeError(failure, translate.current("common.requestFailed")));
                setOptionsLoaded(true);
            }
        );
        return () => {
            // Unmount, or a newer read: this answer is stale.
            optionSequence.current++;
        };
    }, [branchId, active]);

    const loaded = keetaLoaded && optionsLoaded;
    const failure = optionsError ?? keetaError;
    const loadError = loaded && failure !== null ? t("modifierAvailability.loadFailed", { error: failure }) : null;

    const toggleOption = useCallback((id: number): void => {
        setNotices([]);
        setOptionGroups(prev => prev.map(group => ({ ...group, options: flip(group.options, id) })));
    }, []);

    const toggleKeetaOption = useCallback((id: number): void => {
        setNotices([]);
        setKeetaGroups(prev => prev.map(group => ({ ...group, options: flip(group.options, id) })));
    }, []);

    const setAllBranches = useCallback((on: boolean): void => {
        setNotices([]);
        setAllBranchesState(on);
    }, []);

    const discard = useCallback((): void => {
        setNotices([]);
        setAllBranchesState(false);
        setOptionGroups(resetGroups);
        setKeetaGroups(resetGroups);
    }, []);

    const stagedOptions = optionGroups.flatMap(group => group.options).filter(isStaged);
    const dirty = stagedOptions.length > 0 || keetaGroups.some(group => group.options.some(isStaged));

    function optionRequest(): StaffOptionAvailabilityRequest {
        return {
            branchId,
            allBranches,
            options: stagedOptions.map(option => ({ optionId: option.id, available: option.enabled })),
        };
    }

    const preview = async (): Promise<WarningTO[]> => {
        shownMessages.current = [];
        if (stagedOptions.length === 0) return [];
        const answer = await previewStaffOptionAvailability(optionRequest());
        shownMessages.current = answer.warnings.map(warning => warning.message);
        return answer.warnings;
    };

    function optionNotice(option: ModifierRow, severity: ModifierNotice["severity"], text: string): ModifierNotice {
        return {
            id: `keeta-${option.id}`,
            severity,
            text: t("modifierAvailability.optionNotice", { name: option.name, text }),
        };
    }

    function noticeForAnswer(option: ModifierRow, change: KeetaStatusChangeTO): ModifierNotice | null {
        const words = describeStatusChange(change, (key, values) => tKeeta(key, values));
        if (words === null) return optionNotice(option, "error", change.message);
        if (words.severity === "success") return null;
        return optionNotice(option, words.severity === "error" ? "error" : "warning", words.text);
    }

    async function saveKeetaOption(option: ModifierRow): Promise<ModifierNotice | null> {
        try {
            const change = await setStaffKeetaOptionEnabled(option.id, option.enabled);
            if (KEPT_OUTCOMES.includes(change.outcome)) {
                setKeetaGroups(prev => settle(prev, option.id, change.enabled));
            }
            return noticeForAnswer(option, change);
        } catch (error) {
            return optionNotice(option, "error", describeError(error, t("common.requestFailed")));
        }
    }

    async function saveBatch(): Promise<ModifierNotice[]> {
        if (stagedOptions.length === 0) return [];
        const result = await saveStaffOptionAvailability(optionRequest());
        setOptionGroups(optionGroupRows(result.groups));
        setAllBranchesState(false);
        const required: ModifierNotice[] = result.requiredGroups.map(effect => ({
            id: `required-${effect.groupId}`,
            severity: "warning",
            text: requiredGroupSentence(effect, (key, values) => tKeeta(key, values)),
        }));
        const late: ModifierNotice[] = result.warnings
            .filter(warning => !shownMessages.current.includes(warning.message))
            .map(warning => ({ id: `warning-${warning.code}-${warning.message}`, severity: "warning", text: warning.message }));
        return [...required, ...late];
    }

    async function runSave(): Promise<ModifierSaveResult> {
        const collected: ModifierNotice[] = [];
        try {
            collected.push(...(await saveBatch()));
        } catch (error) {
            const failed: ModifierNotice = {
                id: "batch",
                severity: "error",
                text: t("modifierAvailability.saveFailed", { error: describeError(error, t("common.requestFailed")) }),
            };
            return { ok: false, notices: [failed] };
        }
        for (const option of keetaGroups.flatMap(group => group.options).filter(isStaged)) {
            const notice = await saveKeetaOption(option);
            if (notice !== null) collected.push(notice);
        }
        return { ok: collected.length === 0, notices: collected };
    }

    const save = async (): Promise<ModifierSaveResult> => {
        if (savingRef.current) return { ok: false, notices };
        savingRef.current = true;
        setSaving(true);
        setNotices([]);
        try {
            const result = await runSave();
            setNotices(result.notices);
            return result;
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    };

    return {
        loaded, loadError, saving, optionGroups, keetaGroups, allBranches, setAllBranches, dirty, notices,
        toggleOption, toggleKeetaOption, preview, save, discard,
    };
}
