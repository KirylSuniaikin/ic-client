import React, { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Box } from "@mui/material";
import SectionRow from "./SectionRow";
import type { CartItem, MenuItem } from '../types';
import type { GroupWithCategory } from './MenuItemCardHorizontal';
import type { MenuSectionModel } from '../../../shared/utils/menuUtils';
import { useLocalizedItem } from "../../../shared/hooks/useLocalizedItem";

// The 8 built-in categories keep their `menu` namespace titles; any other category is titled from
// the snapshot, so a custom category never needs a locale key. A Map, not an object literal: the
// owner types category names, and a name like "constructor" must not hit Object.prototype.
const BUILT_IN_SECTION_TITLE_KEYS: ReadonlyMap<string, string> = new Map([
    ["Ramadan", "sections.ramadanOffers"],
    ["Baguette Pizzas", "sections.baguettePizzas"],
    ["Brick Pizzas", "sections.detroitBrickPizzas"],
    ["Combo Deals", "sections.comboDeals"],
    ["Pizzas", "sections.pizzas"],
    ["Sides", "sections.sides"],
    ["Sauces", "sections.sauces"],
    ["Beverages", "sections.beverages"],
]);

interface MenuSectionsProps {
    sections: MenuSectionModel[];
    handleOpenPopup: (group: GroupWithCategory, item?: MenuItem) => void;
    handleRemoveItemFromCart: (item: CartItem) => void;
    handleAddToCart: (item: CartItem) => void;
    handleChangeQuantity: (item: CartItem, delta: number) => void;
    cartItems: CartItem[];
    isAdmin: boolean;
}

export default function MenuSections({
    sections,
    handleOpenPopup,
    handleRemoveItemFromCart,
    handleAddToCart,
    handleChangeQuantity,
    cartItems,
    isAdmin,
}: MenuSectionsProps): JSX.Element {
    const { t } = useTranslation("menu");
    const { name: localizeName } = useLocalizedItem();
    const bestRef = useRef<HTMLDivElement | null>(null);

    function titleOf(section: MenuSectionModel): string {
        if (section.kind === "bestsellers") return t("sections.bestsellers");
        const key = BUILT_IN_SECTION_TITLE_KEYS.get(section.name);
        if (key) return t(key);
        return section.category ? localizeName(section.category) : section.name;
    }

    return (
        <Box sx={{ pt: 1.3, pb: 12 }}>
            {sections.map((section, idx, arr) => {
                const isBestSellerBlock = section.kind === "bestsellers";
                return (
                    <SectionRow
                        key={section.key}
                        section={{
                            title: titleOf(section),
                            items: section.groups,
                            ...(isBestSellerBlock ? { isBestSellerBlock: true } : {}),
                        }}
                        idx={idx}
                        isLast={idx === arr.length - 1}
                        bestRef={isBestSellerBlock ? bestRef : null}
                        handleOpenPopup={handleOpenPopup}
                        handleRemoveItemFromCart={handleRemoveItemFromCart}
                        handleAddToCart={handleAddToCart}
                        handleChangeQuantity={handleChangeQuantity}
                        cartItems={cartItems}
                        isAdmin={isAdmin}
                    />
                );
            })}
        </Box>
    );
}
