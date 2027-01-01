import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    archiveMenuItem,
    createMenuItem,
    fetchMenuItem,
    restoreMenuItem,
    updateMenuItem,
    uploadMenuPhoto,
} from "../../../../shared/api/menuAdmin";
import { describeError } from "../../_shared/utils/requestText";
import { useIngredientStore } from "../context/IngredientStoreContext";
import { useMenuNotice } from "../context/MenuNoticeContext";
import { hasErrorCode } from "../types";
import type { CategoryTO, CostPreviewRequest, IngredientTO, MenuItemGroupTO, MenuPhotoTO } from "../types";
import {
    draftFromGroup,
    emptyItemDraft,
    hasItemErrors,
    isItemDirty,
    isRenamed,
    itemErrors,
    toCostPreviewRequest,
    toSaveRequest,
    withCategory,
} from "../utils/itemDraft";
import type { ItemDraft, ItemDraftErrors } from "../utils/itemDraft";
import { isComboCategory } from "../utils/modifierGroupDraft";
import { toNewItemModifiersRequest } from "../utils/newItemModifiers";
import type { NewItemModifiers } from "../utils/newItemModifiers";
import type { ModifierGroupSummaryTO } from "../modifierGroupTypes";
import { ruleFor } from "../utils/menuRules";
import type { CategoryRule, SizeKey } from "../utils/menuRules";
import { CLEARED_PHOTO, uploadedPhoto } from "../utils/photoDraft";
import { addRecipeRow, removeRecipeRow, moveRecipeRows, setRecipeAmount, setRecipeRemovable, setRecipeShown } from "../utils/recipeDraft";
import type { RecipeDraft } from "../utils/recipeDraft";

/** What an `onSaved` call reports: the write the server has just made. */
export type ItemWriteKind = "created" | "updated" | "archived" | "restored";

type ItemConfirm = "archive" | "restore";
/** The texts and the switch of the basics; everything else has an action of its own. */
type EditableField = "name" | "nameAr" | "description" | "descriptionAr" | "bestSeller" | "isNew" | "onKeeta";

export interface UseItemFormResult {
    /** The stored group the form stands on: the one it read, then the server's answer to every write. Null for a new item. */
    group: MenuItemGroupTO | null;
    /** The group is being read. */
    loading: boolean;
    loadError: string | null;
    retryLoad: () => void;
    draft: ItemDraft;
    /** The rule of the draft's category, from the categories the form was given. */
    rule: CategoryRule;
    /** The group is archived: nothing can be edited or saved until it is restored. */
    readOnly: boolean;
    setField: <K extends EditableField>(key: K, value: ItemDraft[K]) => void;
    /** Create only: the exact `category` of one of the form's categories. */
    setCategory: (category: string) => void;
    setSizeField: (key: SizeKey, field: "price" | "keetaPrice", value: string) => void;
    toggleBranch: (branchId: string, on: boolean) => void;
    /** A new item's own modifier groups. */
    changeModifiers: (change: (chosen: NewItemModifiers) => NewItemModifiers) => void;
    /** Rejects with the server's refusal, which the photo field shows; the draft photo stays as it was. */
    uploadPhoto: (file: File, keepBackground: boolean) => Promise<MenuPhotoTO>;
    removePhoto: () => void;
    errors: ItemDraftErrors;
    /** Save was pressed: from then on a missing figure shows too (a malformed one shows from the first keystroke). */
    attempted: boolean;
    /** The form differs from what was last read or saved. */
    dirty: boolean;
    /** The stored name has been changed, which past orders, receipts and reports will show. */
    renamed: boolean;
    submitting: boolean;
    /** The server's refusal of the save, other than a taken name. */
    submitError: string | null;
    /** NAME_TAKEN, for the name field. */
    nameServerError: string | null;
    submit: () => Promise<void>;
    confirming: ItemConfirm | null;
    askArchive: () => void;
    askRestore: () => void;
    cancelConfirm: () => void;
    confirmAction: () => Promise<void>;
    /** The server's refusal of the archive or the restore, kept on the confirm sheet. */
    actionError: string | null;
    /** Appends the ingredient to the recipe with no amounts yet; one already in the recipe is left alone. */
    addIngredient: (ingredient: IngredientTO) => void;
    removeIngredient: (componentId: number) => void;
    /** Every ingredient's id in the wanted order, which is the order customers see them in. */
    reorderIngredients: (componentIds: readonly number[]) => void;
    /** An empty text takes the size out of the ingredient's use. */
    commitAmount: (componentId: number, key: SizeKey, raw: string) => void;
    /** Hiding an ingredient from customers also takes away their say in removing it. */
    setShown: (componentId: number, shown: boolean) => void;
    setRemovable: (componentId: number, removable: boolean) => void;
    /** What the cost panel asks about: the same object until the draft changes. Null when there is nothing to cost. */
    costRequest: CostPreviewRequest | null;
}

interface ItemFormOptions {
    /** The group to edit; null for a new item. A create does not change it: the form keeps the group it created. */
    groupId: number | null;
    /** The category a new item starts in: the exact `category` of one of `categories`. */
    initialCategory: string;
    /** The live categories (GET /categories): every rule the form applies comes from them. */
    categories: readonly CategoryTO[];
    /** The live modifier groups, which a new item's choice is read against; empty while they are switched off or unread. */
    modifierGroups?: readonly ModifierGroupSummaryTO[];
    /** Called after every successful write, with the server's answer; the editor closes on it. */
    onSaved: (group: MenuItemGroupTO, kind: ItemWriteKind) => void;
}

/**
 * The item editor's state and operations. Validation runs on Save (D3): a click with errors sends nothing. Every successful write (a create, a save, an archive, a restore)
 * raises a notice and hands the answer to `onSaved`, and the editor closes on it.
 */
export function useItemForm({ groupId, initialCategory, categories, modifierGroups = [], onSaved }: ItemFormOptions): UseItemFormResult {
    const { t } = useTranslation("menuAdmin");
    // Through refs, so the actions below always call the latest callbacks and message without being rebuilt.
    const requestFailed = useRef(t("common.requestFailed"));
    requestFailed.current = t("common.requestFailed");
    const onSavedRef = useRef(onSaved);
    onSavedRef.current = onSaved;
    const notify = useMenuNotice();
    const notifyRef = useRef(notify);
    notifyRef.current = notify;
    const ingredientStore = useIngredientStore();
    const ingredientStoreRef = useRef(ingredientStore);
    ingredientStoreRef.current = ingredientStore;
    // Through a ref, so the read of the group is not repeated when the category list is read again.
    const categoriesRef = useRef(categories);
    categoriesRef.current = categories;

    const [group, setGroup] = useState<MenuItemGroupTO | null>(null);
    const [loading, setLoading] = useState(groupId !== null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [initialDraft] = useState<ItemDraft>(() => emptyItemDraft(initialCategory, ruleFor(initialCategory, categories)));
    const [draft, setDraft] = useState<ItemDraft>(initialDraft);
    const [baseline, setBaseline] = useState<ItemDraft>(initialDraft);
    const [attempted, setAttempted] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [nameServerError, setNameServerError] = useState<string | null>(null);
    const [confirming, setConfirming] = useState<ItemConfirm | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    // The group is read at the opening and again only on Retry.
    useEffect(() => {
        if (groupId === null) return;
        let cancelled = false;
        setLoading(true);
        setLoadError(null);
        void (async (): Promise<void> => {
            try {
                const loaded = await fetchMenuItem(groupId);
                if (cancelled) return;
                const loadedDraft = draftFromGroup(loaded, ruleFor(loaded.category, categoriesRef.current));
                setGroup(loaded);
                setDraft(loadedDraft);
                setBaseline(loadedDraft);
                setLoading(false);
            } catch (failure) {
                if (cancelled) return;
                setLoadError(describeError(failure, requestFailed.current));
                setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [groupId, loadAttempt]);

    const creating = groupId === null && group === null;
    const readOnly = group !== null && group.archived;
    const nameLocked = group !== null && group.nameLocked;
    const rule = useMemo(() => ruleFor(draft.category, categories), [draft.category, categories]);
    const errors = useMemo(() => itemErrors(draft, creating, rule), [draft, creating, rule]);
    const dirty = useMemo(() => isItemDirty(draft, baseline), [draft, baseline]);
    const renamed = isRenamed(draft, group);
    const costRequest = useMemo(() => toCostPreviewRequest(draft, rule), [draft, rule]);

    const setField = useCallback(
        <K extends EditableField>(key: K, value: ItemDraft[K]): void => {
            // A locked name is how the apps recognise the item. Its input is disabled; this keeps it so for any other caller.
            if (key === "name" && nameLocked) return;
            setDraft(prev => ({ ...prev, [key]: value }));
            // A new name has not been refused yet.
            if (key === "name") setNameServerError(null);
        },
        [nameLocked]
    );

    const setCategory = useCallback(
        (category: string): void => {
            if (!creating) return;
            const nextRule = ruleFor(category, categoriesRef.current);
            setDraft(prev => withCategory(prev, category, nextRule));
        },
        [creating]
    );

    const setSizeField = useCallback((key: SizeKey, field: "price" | "keetaPrice", value: string): void => {
        setDraft(prev => ({
            ...prev,
            sizes: prev.sizes.map(row => {
                if (row.key !== key) return row;
                return field === "price" ? { ...row, price: value } : { ...row, keetaPrice: value };
            }),
        }));
    }, []);

    const toggleBranch = useCallback((branchId: string, on: boolean): void => {
        setDraft(prev => {
            const others = prev.visibleBranchIds.filter(id => id !== branchId);
            return { ...prev, visibleBranchIds: on ? [...others, branchId] : others };
        });
    }, []);

    const changeModifiers = useCallback((change: (chosen: NewItemModifiers) => NewItemModifiers): void => {
        setDraft(prev => ({ ...prev, modifiers: change(prev.modifiers) }));
    }, []);

    const uploadPhoto = useCallback(async (file: File, keepBackground: boolean): Promise<MenuPhotoTO> => {
        const uploaded = await uploadMenuPhoto(file, keepBackground);
        if (mounted.current) setDraft(prev => ({ ...prev, photo: uploadedPhoto(uploaded) }));
        return uploaded;
    }, []);

    const removePhoto = useCallback((): void => {
        setDraft(prev => ({ ...prev, photo: CLEARED_PHOTO }));
    }, []);

    // A recipe change that changes nothing hands back the same draft, so it neither re-renders nor makes the form unsaved.
    const changeRecipe = useCallback((change: (recipe: RecipeDraft) => RecipeDraft): void => {
        setDraft(prev => {
            const recipe = change(prev.recipe);
            return recipe === prev.recipe ? prev : { ...prev, recipe };
        });
    }, []);

    const addIngredient = useCallback(
        (ingredient: IngredientTO): void => changeRecipe(recipe => addRecipeRow(recipe, ingredient)),
        [changeRecipe]
    );
    const removeIngredient = useCallback(
        (componentId: number): void => changeRecipe(recipe => removeRecipeRow(recipe, componentId)),
        [changeRecipe]
    );
    const reorderIngredients = useCallback(
        (componentIds: readonly number[]): void => changeRecipe(recipe => moveRecipeRows(recipe, componentIds)),
        [changeRecipe]
    );
    const commitAmount = useCallback(
        (componentId: number, key: SizeKey, raw: string): void => changeRecipe(recipe => setRecipeAmount(recipe, componentId, key, raw)),
        [changeRecipe]
    );
    const setShown = useCallback(
        (componentId: number, shown: boolean): void => changeRecipe(recipe => setRecipeShown(recipe, componentId, shown)),
        [changeRecipe]
    );
    const setRemovable = useCallback(
        (componentId: number, removable: boolean): void => changeRecipe(recipe => setRecipeRemovable(recipe, componentId, removable)),
        [changeRecipe]
    );

    // D8: a save changes how many recipe lines use each ingredient, so a list that has been read is read again.
    // Through a ref, because the write may finish after the editor (and this render's store) is gone.
    const refreshIngredients = (): void => {
        const store = ingredientStoreRef.current;
        if (store.status === "ready") void store.reload();
    };

    const retryLoad = useCallback((): void => {
        setLoadAttempt(attempt => attempt + 1);
    }, []);

    const submit = async (): Promise<void> => {
        if (submitting || loading || readOnly) return;
        // An existing group that could not be read has nothing to save onto.
        if (!creating && group === null) return;
        setAttempted(true);
        if (hasItemErrors(errors)) return;
        setSubmitting(true);
        setSubmitError(null);
        setNameServerError(null);
        const kind: ItemWriteKind = group === null ? "created" : "updated";
        let saved: MenuItemGroupTO;
        try {
            if (group === null) {
                const modifiers = isComboCategory(draft.category) ? null : toNewItemModifiersRequest(draft.modifiers, modifierGroups, draft.category);
                saved = await createMenuItem(toSaveRequest(draft, rule, modifiers));
            } else {
                saved = await updateMenuItem(group.groupId, toSaveRequest(draft, rule));
            }
        } catch (failure) {
            if (!mounted.current) return;
            if (hasErrorCode(failure, "NAME_TAKEN")) setNameServerError(describeError(failure, requestFailed.current));
            else setSubmitError(describeError(failure, requestFailed.current));
            setSubmitting(false);
            return;
        }
        // `submitting` stays on: the editor is closing, and a second Save would repeat the write.
        // The write has happened whether or not the editor is still on screen, so the list and the owner must hear about it.
        notifyRef.current({ kind: kind === "created" ? "created" : "saved", name: saved.name, warnings: saved.warnings.map(warning => warning.message) });
        onSavedRef.current(saved, kind);
        refreshIngredients();
    };

    const confirmAction = async (): Promise<void> => {
        const action = confirming;
        if (action === null || group === null || submitting) return;
        setSubmitting(true);
        setActionError(null);
        let answer: MenuItemGroupTO;
        try {
            answer = action === "archive" ? await archiveMenuItem(group.groupId) : await restoreMenuItem(group.groupId);
        } catch (failure) {
            if (!mounted.current) return;
            setActionError(describeError(failure, requestFailed.current));
            setSubmitting(false);
            return;
        }
        // `submitting` stays on: the editor is closing, and a second click would repeat the write.
        const archived = action === "archive";
        notifyRef.current({ kind: archived ? "archived" : "restored", name: answer.name, warnings: answer.warnings.map(warning => warning.message) });
        onSavedRef.current(answer, archived ? "archived" : "restored");
        if (!archived) refreshIngredients();
    };

    return {
        group,
        loading,
        loadError,
        retryLoad,
        draft,
        rule,
        readOnly,
        setField,
        setCategory,
        setSizeField,
        toggleBranch,
        changeModifiers,
        uploadPhoto,
        removePhoto,
        errors,
        attempted,
        dirty,
        renamed,
        submitting,
        submitError,
        nameServerError,
        submit,
        confirming,
        askArchive: () => {
            setActionError(null);
            setConfirming("archive");
        },
        askRestore: () => {
            setActionError(null);
            setConfirming("restore");
        },
        cancelConfirm: () => {
            setConfirming(null);
            setActionError(null);
        },
        confirmAction,
        actionError,
        addIngredient,
        removeIngredient,
        reorderIngredients,
        commitAmount,
        setShown,
        setRemovable,
        costRequest,
    };
}
