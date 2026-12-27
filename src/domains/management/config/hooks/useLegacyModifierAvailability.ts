import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    fetchStaffAddonAvailability,
    fetchStaffKeetaOptions,
    saveStaffAddonAvailability,
    setStaffKeetaOptionEnabled,
} from "../../../../shared/api/staffModifiers";
import { describeError } from "../../_shared/utils/requestText";
import type { KeetaRequiredGroupEffectTO, KeetaStatusChangeTO } from "../../keeta/types";
import { describeStatusChange } from "../../keeta/utils/keetaStatusText";
import type {
    ModifierNotice,
    ModifierRow,
    ModifierSaveResult,
    StaffDrizzleTO,
    StaffExtraTO,
    StaffKeetaOptionGroupTO,
} from "../modifierAvailabilityTypes";
import type { KeetaOptionGroupRows } from "./useModifierAvailability";

export interface LegacyModifierAvailability {
    loaded: boolean;
    loadError: string | null;
    saving: boolean;
    extras: ModifierRow[];
    drizzles: ModifierRow[];
    keetaGroups: KeetaOptionGroupRows[];
    dirty: boolean;
    notices: ModifierNotice[];
    toggleExtra(id: number): void;
    toggleDrizzle(id: number): void;
    toggleKeetaOption(id: number): void;
    save(): Promise<ModifierSaveResult>;
    discard(): void;
}

// These outcomes leave the database holding the new value; the other three revert it.
const KEPT_OUTCOMES: readonly string[] = ["PUSHED", "PARTIAL", "SAVED_NOT_PUSHED"];

function row(prefix: string, id: number, name: string, enabled: boolean): ModifierRow {
    return { key: `${prefix}-${id}`, id, name, enabled, originalEnabled: enabled };
}

function extraRows(extras: StaffExtraTO[]): ModifierRow[] {
    return extras.map(extra => row("extra", extra.groupId, extra.name, extra.available));
}

function drizzleRows(drizzles: StaffDrizzleTO[]): ModifierRow[] {
    return drizzles.map(drizzle => row("drizzle", drizzle.id, drizzle.name, drizzle.available));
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

function resetGroups(groups: KeetaOptionGroupRows[]): KeetaOptionGroupRows[] {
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

function productNames(effect: KeetaRequiredGroupEffectTO): string {
    return effect.products.map(product => product.displayName ?? product.code).join(", ");
}

/**
 * The staff Modifiers section's state while modifier groups are switched off: the loaded lists, the staged switches,
 * and the one Save that sends them. It lives in the screen that owns the Save button (a branch switch replaces the
 * section while it reloads), and the data is global, so it is read once and never again. With `active` false nothing
 * is requested.
 */
export function useLegacyModifierAvailability(active: boolean = true): LegacyModifierAvailability {
    const { t } = useTranslation("menuAdmin");
    const { t: tKeeta } = useTranslation("keetaAdmin");
    const [loaded, setLoaded] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [extras, setExtras] = useState<ModifierRow[]>([]);
    const [drizzles, setDrizzles] = useState<ModifierRow[]>([]);
    const [keetaGroups, setKeetaGroups] = useState<KeetaOptionGroupRows[]>([]);
    const [notices, setNotices] = useState<ModifierNotice[]>([]);
    const savingRef = useRef(false);
    const translate = useRef(t);
    translate.current = t;

    useEffect(() => {
        if (!active) return;
        let cancelled = false;
        async function load(): Promise<void> {
            const [addons, options] = await Promise.allSettled([fetchStaffAddonAvailability(), fetchStaffKeetaOptions()]);
            if (cancelled) return;
            if (addons.status === "fulfilled") {
                setExtras(extraRows(addons.value.extras));
                setDrizzles(drizzleRows(addons.value.drizzles));
            }
            if (options.status === "fulfilled") setKeetaGroups(keetaGroupRows(options.value));
            const failure = [addons, options].find(result => result.status === "rejected");
            if (failure !== undefined && failure.status === "rejected") {
                setLoadError(translate.current("modifierAvailability.loadFailed", {
                    error: describeError(failure.reason, translate.current("common.requestFailed")),
                }));
            }
            setLoaded(true);
        }
        void load();
        return () => {
            cancelled = true;
        };
    }, [active]);

    const toggleExtra = useCallback((id: number): void => {
        setNotices([]);
        setExtras(prev => flip(prev, id));
    }, []);

    const toggleDrizzle = useCallback((id: number): void => {
        setNotices([]);
        setDrizzles(prev => flip(prev, id));
    }, []);

    const toggleKeetaOption = useCallback((id: number): void => {
        setNotices([]);
        setKeetaGroups(prev => prev.map(group => ({ ...group, options: flip(group.options, id) })));
    }, []);

    const discard = useCallback((): void => {
        setNotices([]);
        setExtras(reset);
        setDrizzles(reset);
        setKeetaGroups(resetGroups);
    }, []);

    const dirty = extras.some(isStaged) || drizzles.some(isStaged) || keetaGroups.some(group => group.options.some(isStaged));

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

    async function saveBatch(): Promise<ModifierNotice[] | null> {
        const request = {
            extras: extras.filter(isStaged).map(extra => ({ groupId: extra.id, available: extra.enabled })),
            drizzles: drizzles.filter(isStaged).map(drizzle => ({ id: drizzle.id, available: drizzle.enabled })),
        };
        if (request.extras.length === 0 && request.drizzles.length === 0) return [];
        const result = await saveStaffAddonAvailability(request);
        setExtras(extraRows(result.extras));
        setDrizzles(drizzleRows(result.drizzles));
        return result.requiredGroups.map(effect => ({
            id: `required-${effect.groupId}`,
            severity: "warning",
            text: tKeeta("modifiers.status.toast.requiredGroup", { products: productNames(effect) }),
        }));
    }

    async function runSave(): Promise<ModifierSaveResult> {
        const collected: ModifierNotice[] = [];
        try {
            const batchNotices = await saveBatch();
            collected.push(...(batchNotices ?? []));
        } catch (error) {
            const failure: ModifierNotice = {
                id: "batch",
                severity: "error",
                text: t("modifierAvailability.saveFailed", { error: describeError(error, t("common.requestFailed")) }),
            };
            return { ok: false, notices: [failure] };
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
        loaded, loadError, saving, extras, drizzles, keetaGroups, dirty, notices,
        toggleExtra, toggleDrizzle, toggleKeetaOption, save, discard,
    };
}
