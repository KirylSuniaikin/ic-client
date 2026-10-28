import * as React from "react";
import { Box } from "@mui/material";
import { useTranslation } from "react-i18next";
import { FoldableCard } from "../../_shared/components/FoldableCard";
import { knownCount } from "../../_shared/utils/requestText";
import { IngredientStoreProvider, useIngredientStore } from "../context/IngredientStoreContext";
import { useAddons } from "../hooks/useAddons";
import { useMenuItems } from "../hooks/useMenuItems";
import { AddonsSection } from "./addons/AddonsSection";
import { IngredientsSection } from "./ingredients/IngredientsSection";
import { ItemsSection } from "./items/ItemsSection";

/**
 * The owner's Menu screen body: the editor's three sections in folding cards. Every section starts folded and
 * loads only once it is first opened, so a closed section costs no request. What a card counts is read here, above
 * the lazy cards, because a lazy card's children cannot render the card's own count.
 */
export function MenuEditorSections(): React.JSX.Element {
    return (
        <IngredientStoreProvider>
            <Sections />
        </IngredientStoreProvider>
    );
}

function Sections(): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const ingredients = useIngredientStore();
    const items = useMenuItems();
    const addons = useAddons();

    return (
        <Box data-testid="menu-editor-sections" sx={{ display: "grid", gap: 2 }}>
            <FoldableCard
                title={t("sections.items")}
                memoryKey="menuAdmin.section.items"
                defaultExpanded={false}
                lazy
                testId="menu-section-items"
                count={knownCount(items.groups.length, items.status !== "ready", items.status === "error")}
            >
                <ItemsSection items={items} />
            </FoldableCard>
            <FoldableCard
                title={t("sections.extras")}
                memoryKey="menuAdmin.section.extras"
                defaultExpanded={false}
                lazy
                testId="menu-section-addons"
                count={knownCount(addons.extras.length + addons.toppings.length, addons.status !== "ready", addons.status === "error")}
            >
                <AddonsSection addons={addons} />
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
        </Box>
    );
}
