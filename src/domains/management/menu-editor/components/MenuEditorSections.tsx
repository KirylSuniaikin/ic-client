import * as React from "react";
import { Box } from "@mui/material";
import { useTranslation } from "react-i18next";
import { FoldableCard } from "../../_shared/components/FoldableCard";
import { knownCount } from "../../_shared/utils/requestText";
import { IngredientStoreProvider, useIngredientStore } from "../context/IngredientStoreContext";
import { useAddons } from "../hooks/useAddons";
import { useMenuItems } from "../hooks/useMenuItems";
import { AddonsSection } from "./addons/AddonsSection";
import { AggregatorsSection } from "./aggregators/AggregatorsSection";
import { IngredientsSection } from "./ingredients/IngredientsSection";
import { ItemsSection } from "./items/ItemsSection";

interface MenuEditorSectionsProps {
    /** Today's Menu tab body, rendered unchanged in the first card. */
    availability: React.ReactNode;
    /** Called after every successful item write (not a reorder). */
    onMenuChanged: () => void;
}

/**
 * The owner's Config → Menu: the availability body of today in a folding card, then the editor's sections.
 * Every section but Availability starts folded and loads only once it is first opened, so a closed section
 * costs no request. What a card counts is read here, above the lazy cards, because a lazy card's children
 * cannot render the card's own count.
 */
export function MenuEditorSections({ availability, onMenuChanged }: MenuEditorSectionsProps): React.JSX.Element {
    return (
        <IngredientStoreProvider>
            <Sections availability={availability} onMenuChanged={onMenuChanged} />
        </IngredientStoreProvider>
    );
}

function Sections({ availability, onMenuChanged }: MenuEditorSectionsProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const ingredients = useIngredientStore();
    const items = useMenuItems();
    const addons = useAddons();

    return (
        <Box data-testid="menu-editor-sections" sx={{ display: "grid", gap: 2 }}>
            <FoldableCard
                title={t("sections.availability")}
                memoryKey="menuAdmin.section.availability"
                defaultExpanded
                testId="menu-section-availability"
            >
                {availability}
            </FoldableCard>
            <FoldableCard
                title={t("sections.items")}
                memoryKey="menuAdmin.section.items"
                defaultExpanded={false}
                lazy
                testId="menu-section-items"
                count={knownCount(items.groups.length, items.status !== "ready", items.status === "error")}
            >
                <ItemsSection items={items} onMenuChanged={onMenuChanged} />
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
            {/* No count on this card, so the section keeps its own hook inside the lazy body and nothing is read before the first open. */}
            <FoldableCard
                title={t("sections.aggregators")}
                memoryKey="menuAdmin.section.aggregators"
                defaultExpanded={false}
                lazy
                testId="menu-section-aggregators"
            >
                <AggregatorsSection />
            </FoldableCard>
        </Box>
    );
}
