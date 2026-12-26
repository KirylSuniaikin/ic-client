import * as React from "react";
import { useCallback, useMemo, useRef } from "react";
import { Box, CircularProgress } from "@mui/material";
import { useTranslation } from "react-i18next";
import { StaffRoles } from "../../../auth/types";
import { FoldableCard } from "../../_shared/components/FoldableCard";
import { useModifierGroupsFeature } from "../../_shared/hooks/useModifierGroupsFeature";
import { knownCount } from "../../_shared/utils/requestText";
import { IngredientStoreProvider, useIngredientStore } from "../context/IngredientStoreContext";
import { useAddons } from "../hooks/useAddons";
import { useMenuCategories } from "../hooks/useMenuCategories";
import type { UseMenuCategoriesResult } from "../hooks/useMenuCategories";
import { useMenuItems } from "../hooks/useMenuItems";
import type { CategoryRenameRequest, CategoryTO } from "../types";
import { CategoriesSection } from "./categories/CategoriesSection";
import { IngredientsSection } from "./ingredients/IngredientsSection";
import { ItemsSection } from "./items/ItemsSection";
import { ManagerModifiersSection } from "./modifiers/ManagerModifiersSection";
import { MenuModifiersSection } from "./modifiers/MenuModifiersSection";
import { PrepsSection } from "./preps/PrepsSection";
import { RecipesSection } from "./recipes/RecipesSection";

const SECTIONS_SX = { display: "grid", gap: 2 };

/**
 * The Menu screen body, in folding cards. The owner gets the editor's sections (Modifiers holds the modifier groups,
 * or the extras and drizzles while those are switched off, and the Keeta choice groups) and Prep products; a manager
 * gets Recipes, Prep products and, while modifier groups are on, Modifiers. Every section starts folded and
 * loads only once it is first opened, so a closed section costs no request. What a card counts is read here, above
 * the lazy cards, because a lazy card's children cannot render the card's own count.
 */
export function MenuEditorSections({ role }: { role: StaffRoles }): React.JSX.Element {
    return (
        <IngredientStoreProvider>
            {role === StaffRoles.OWNER ? <OwnerSections /> : <ManagerSections />}
        </IngredientStoreProvider>
    );
}

/** A component of its own, so none of the owner's hooks runs for a manager. */
function ManagerSections(): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { enabled: modifierGroupsEnabled } = useModifierGroupsFeature();
    return (
        <Box data-testid="menu-editor-sections" sx={SECTIONS_SX}>
            <FoldableCard
                title={t("sections.recipes")}
                memoryKey="menuAdmin.section.recipes"
                defaultExpanded={false}
                lazy
                testId="menu-section-recipes"
            >
                <RecipesSection />
            </FoldableCard>
            <PrepsCard />
            {modifierGroupsEnabled && (
                <FoldableCard
                    title={t("sections.modifiers")}
                    memoryKey="menuAdmin.section.modifiers"
                    defaultExpanded={false}
                    lazy
                    testId="menu-section-modifiers"
                >
                    <ManagerModifiersSection />
                </FoldableCard>
            )}
        </Box>
    );
}

function PrepsCard(): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <FoldableCard
            title={t("sections.preps")}
            memoryKey="menuAdmin.section.preps"
            defaultExpanded={false}
            lazy
            testId="menu-section-preps"
        >
            <PrepsSection />
        </FoldableCard>
    );
}

function OwnerSections(): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const ingredients = useIngredientStore();
    const menuCategories = useMenuCategories();
    const categoryOrder = useMemo(() => menuCategories.categories.map(category => category.category), [menuCategories.categories]);
    const items = useMenuItems(categoryOrder);
    const addons = useAddons();
    const modifierGroups = useModifierGroupsFeature();

    // A rename moves the category's items to the new name and a delete takes its archived items away, so an Items
    // list that has been read is read again. Through a ref, so the wrapped actions stay the same functions.
    const itemsRef = useRef(items);
    itemsRef.current = items;
    const { rename: renameCategory, remove: removeCategory } = menuCategories;
    const rename = useCallback(
        async (id: number, request: CategoryRenameRequest): Promise<CategoryTO> => {
            const saved = await renameCategory(id, request);
            if (itemsRef.current.status !== "idle") void itemsRef.current.reload();
            return saved;
        },
        [renameCategory]
    );
    const remove = useCallback(
        async (id: number): Promise<void> => {
            await removeCategory(id);
            if (itemsRef.current.status !== "idle") void itemsRef.current.reload();
        },
        [removeCategory]
    );
    const categories = useMemo<UseMenuCategoriesResult>(() => ({ ...menuCategories, rename, remove }), [menuCategories, rename, remove]);

    return (
        <Box data-testid="menu-editor-sections" sx={SECTIONS_SX}>
            <FoldableCard
                title={t("sections.categories")}
                info={t("categoryList.builtInHint")}
                memoryKey="menuAdmin.section.categories"
                defaultExpanded={false}
                lazy
                testId="menu-section-categories"
                count={knownCount(categories.categories.length, categories.status !== "ready", categories.status === "error")}
            >
                <CategoriesSection categories={categories} />
            </FoldableCard>
            <FoldableCard
                title={t("sections.items")}
                memoryKey="menuAdmin.section.items"
                defaultExpanded={false}
                lazy
                testId="menu-section-items"
                count={knownCount(items.groups.length, items.status !== "ready", items.status === "error")}
            >
                <ItemsSection items={items} categories={categories} />
            </FoldableCard>
            <FoldableCard
                title={t("sections.modifiers")}
                memoryKey="menuAdmin.section.modifiers"
                defaultExpanded={false}
                lazy
                testId="menu-section-modifiers"
            >
                {/* The panels depend on the flag, so none mounts (and reads) before it is known. */}
                {modifierGroups.loading
                    ? <CircularProgress size={24} data-testid="menu-modifiers-loading" />
                    : <MenuModifiersSection addons={modifierGroups.enabled ? undefined : addons} />}
            </FoldableCard>
            <FoldableCard
                title={t("sections.ingredients")}
                memoryKey="menuAdmin.section.ingredients"
                defaultExpanded={false}
                lazy
                testId="menu-section-ingredients"
                count={knownCount(ingredients.ingredients.length, ingredients.status !== "ready", ingredients.status === "error")}
            >
                <IngredientsSection />
            </FoldableCard>
            <PrepsCard />
        </Box>
    );
}
