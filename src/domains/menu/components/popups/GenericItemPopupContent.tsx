// Assumed: the custom size switch sits in the body directly above the quantity stepper, spaced like
// the stepper (mb: 2); the spec gives the selector's look (the pizza toggle) but not its place.
import React, {useEffect, useState} from "react";
import {useTranslation} from "react-i18next";
import {
    Box,
    Typography,
    Button, Checkbox, FormControlLabel, TextField
} from "@mui/material";
import {useLocalizedItem} from "../../../../shared/hooks/useLocalizedItem";
import {BetterTogetherComponent} from "../../../order/components/BetterTogetherComponent";
import type { MenuItem, CartItem, ExtraIngr, Group, PublicMenuCategory, RecipeComponent } from '../../types';
import {RecipeComponentsLine} from "../RecipeComponentsLine";
import {ItemPopupShell} from "./ItemPopupShell";
import {ItemSizeSelector} from "./ItemSizeSelector";
import {pickDefaultItem} from "../../../../shared/utils/menuUtils";
import {
    buildRemovalTokens,
    intersectRemovals,
    toRemoveCustomizations,
    RemovedComponent,
} from "../../utils/customizations";

const SIZE_ORDER = ["S", "M", "L"];

// A custom popup opens on the row the menu card shows (its S price). When that row is sold out the
// popup sells an available one instead (spec §7: one available size of three sells that row), taken
// in the selector's S, M, L order rather than the backend's row order.
function initialCustomRow(group: Group): MenuItem {
    const cardRow = pickDefaultItem(group);
    if (cardRow.available) return cardRow;
    const available = group.items.filter(row => row.available);
    for (const size of SIZE_ORDER) {
        const row = available.find(candidate => candidate.size === size);
        if (row) return row;
    }
    return available[0] ?? cardRow;
}

const brandRed = "#E44B4C";
const brandGray = "#f3f3f3";

interface GenericItemPopupContentProps {
    open: boolean;
    onClose: () => void;
    group: Group;
    extraIngredients?: ExtraIngr[];
    onAddToCart: (products: CartItem[]) => void;
    crossSellItems: MenuItem[];
    /** Staff order-edit popup: text-only, no photo and no description (ItemPopupShell.hidePhoto). */
    hidePhoto?: boolean;
    /** The group's snapshot category. Only a custom one (built_in false) changes anything here. */
    category?: PublicMenuCategory | null;
}

function GenericItemPopupContent({
                                     open,
                                     onClose,
                                     group,
                                     extraIngredients = [],
                                     onAddToCart,
                                     crossSellItems,
                                     hidePhoto = false,
                                     category = null
}: GenericItemPopupContentProps): JSX.Element | null {
    const {t} = useTranslation("menu");
    const {name: localizeName, description: localizeDescription} = useLocalizedItem();
    const isCustom = category !== null && category.built_in === false;
    const customRemovable = isCustom && category.removable_shown;
    // The open-time effect is keyed on the row the popup opened on, not the selected row: a custom
    // size switch must keep the quantity and must not count as a new ViewContent. For a built-in the
    // two are always the same row.
    const [openedItem] = useState<MenuItem>(() => isCustom ? initialCustomRow(group) : group.items[0]);
    const [item, setItem] = useState<MenuItem>(openedItem);
    const [quantity, setQuantity] = useState(1);
    const [description, setDescription] = useState("");
    const [selectedToppings, setSelectedToppings] = useState<string[]>([""]);
    const [crossSellMap, setSelectedCrossSellItems] = useState<Record<string, number>>({});
    const [note, setNote] = useState( "");
    const [removedComponents, setRemovedComponents] = useState<RemovedComponent[]>([]);

    useEffect(() => {
        const TT_PIXEL_ID = 'D1SBUPRC77U25MKH1E40';

        if (!window.ttq) {
            // as unknown as TikTokBootstrap — TikTok's own bootstrap pattern uses a hybrid array/object
            type TikTokBootstrap = {
                methods: string[];
                setAndDefer: (t: Record<string, unknown>, e: string) => void;
                load: (e: string, n?: unknown) => void;
                page: () => void;
                [key: string]: unknown;
            };
            (function (w, d, t) {
                w.TiktokAnalyticsObject = t;
                const ttq = (w[t] = w[t] || []) as unknown as TikTokBootstrap;
                ttq.methods = [
                    "page", "track", "identify", "instances", "debug", "on", "off",
                    "once", "ready", "alias", "group", "enableCookie", "disableCookie",
                    "holdConsent", "revokeConsent", "grantConsent"
                ];
                ttq.setAndDefer = function (t: Record<string, unknown>, e: string) {
                    t[e] = function () {
                        // eslint-disable-next-line prefer-rest-params
                        // as unknown as unknown[] — TikTok bootstrap mutates ttq as both map and array
                        (t as unknown as unknown[]).push([e].concat(Array.prototype.slice.call(arguments, 0)));
                    };
                };
                for (let i = 0; i < ttq.methods.length; i++) {
                    ttq.setAndDefer(ttq as unknown as Record<string, unknown>, ttq.methods[i]);

                }

                ttq.load = function (e: string, n?: unknown) {
                    const r = "https://analytics.tiktok.com/i18n/pixel/events.js";
                    const script = d.createElement("script");
                    script.type = "text/javascript";
                    script.async = true;
                    script.src = `${r}?sdkid=${e}&lib=${t}`;
                    const f = d.getElementsByTagName("script")[0];
                    f.parentNode!.insertBefore(script, f);
                };

                ttq.load(TT_PIXEL_ID);
                ttq.page();
            })(window, document, 'ttq')
        }
        if (open && openedItem) {
            setQuantity(1);
            if (openedItem.name === "Pizza Rolls") {
                setSelectedToppings(["Pepperoni"]);
                setDescription("Pepperoni");
            } else {
                setSelectedToppings([]);
                setDescription("");
            }
            window.ttq?.track('ViewContent', {
                content_id: openedItem.name,
                content_type: 'product',
                content_name: openedItem.name,
                currency: 'BHD',
                value: openedItem.price
            });
        }
    }, [open, openedItem]);

    // Only the open state resets removals: the row changes only on a custom size switch, which
    // intersects them instead (handleSizeChange) rather than wiping the customer's choices.
    useEffect(() => {
        setRemovedComponents([]);
    }, [open]);

    if (!item) return null;

    const recipeComponents: RecipeComponent[] = item.recipe_components ?? [];

    const availableSizes = new Set(group.items.filter(row => row.available).map(row => row.size));
    const sizes = isCustom ? SIZE_ORDER.filter(size => availableSizes.has(size)) : [];

    function handleSizeChange(size: string): void {
        const row = group.items.find(candidate => candidate.size === size);
        if (!row) return;
        setItem(row);
        setRemovedComponents(prev => intersectRemovals(prev, row.recipe_components ?? []));
    }

    function handleToggleComponent(component: RecipeComponent): void {
        setRemovedComponents(prev => prev.some(r => r.id === component.id)
            ? prev.filter(r => r.id !== component.id)
            : [...prev, {id: component.id, name: component.name}]);
    }

    const finalPizzaPricePerItem = item.price;

    function getFinalPriceOnPopup(): string {
        let price = 0;
        crossSellItems.forEach((item => {
            const count = crossSellMap[item.name];
            if (count) {
                price += item.price * count;
            }
        }))
        return (finalPizzaPricePerItem * quantity + price).toFixed(2);
    }

    function lineDescription(): string {
        // Removal tokens only — the free-text note lives on CartItem.note, never folded in here.
        if (isCustom) return customRemovable ? buildRemovalTokens(removedComponents) : "";
        return item.category === "Brick Pizzas" ? buildRemovalTokens(removedComponents) : description;
    }

    function lineCustomizations(): CartItem["customizations"] {
        if (isCustom) return customRemovable ? toRemoveCustomizations(removedComponents) : [];
        return item.category === "Brick Pizzas" ? toRemoveCustomizations(removedComponents) : [];
    }

    function handleAdd(): void {
        const products: CartItem[] = [{
            ...item,
            name: item.name,
            size: item.size,
            category: item.category,
            quantity: quantity,
            amount: finalPizzaPricePerItem,
            description: lineDescription(),
            isThinDough: false,
            isGarlicCrust: false,
            extraIngredients: [],
            toppings: [],
            // Assumed: note was previously folded into brickDescription (unprefixed) with no
            // separate CartItem.note assignment for this popup — a genuine gap where a typed
            // Brick Pizza note was silently dropped from CartItem.note. Wiring it here (like
            // every other popup already does) is required so the note keeps flowing at all
            // now that it can no longer live inside the description string.
            note: item.category === "Brick Pizzas" ? note : "",
            discountAmount: 0,
            comboItems: [],
            customizations: lineCustomizations(),
        }];
        crossSellItems.forEach((item => {
            const count = crossSellMap[item.name];
            if (count) {
                products.push({
                    ...item,
                    quantity: count,
                    amount: item.price,
                    isThinDough: false,
                    isGarlicCrust: false,
                    extraIngredients: [],
                    toppings: [],
                    note: "",
                    description: "",
                    discountAmount: 0,
                    comboItems: [],
                });
            }
        }))
        onAddToCart?.(products);
        onClose?.();
    }

    function increaseQuantityOnCrossSell(name: string): void {
        setSelectedCrossSellItems(prev => ({
            ...prev,
            [name]: (prev[name] || 0) + 1
        }));
    }

    function decreaseQuantityOnCrossSell(name: string): void {
        setSelectedCrossSellItems(prev => {
            const currentCount = prev[name] || 0;
            if (currentCount <= 1) {
                const {[name]: _, ...rest} = prev;
                return rest;
            } else {
                return {
                    ...prev,
                    [name]: currentCount - 1
                };
            }
        });
    }

    return (
        <ItemPopupShell
            open={open}
            onClose={onClose}
            hidePhoto={hidePhoto}
            legacy={{
                paperSx: {
                    position: "absolute",
                    top: "3%",
                    bottom: 0,
                    width: {xs: "100%", md: 400},
                    maxHeight: "98vh",
                    bgcolor: "#fff",
                    borderTopLeftRadius: 16,
                    borderTopRightRadius: 16,
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column"
                },
                scrollSx: {
                    flex: 1,
                    overflowY: "auto",
                    scrollbarWidth: "none",
                    boxSizing: "border-box",
                    "&::-webkit-scrollbar": {
                        display: "none"
                    }
                },
                media: (
                    <Box sx={{width: "100%",
                        aspectRatio: "5 / 3",
                        maxHeight: {
                            xs: 400,
                            sm: 800,
                            md: 1000,
                            lg: 420
                        },
                        overflow: "hidden"}}>
                        <img
                            src={item.photo}
                            alt={localizeName(item)}
                            style={{width: "100%", height: "100%", objectFit: "cover"}}
                        />
                    </Box>
                ),
            }}
            desktop={{photo: {src: item.photo, alt: localizeName(item)}}}
            footer={
                <Box
                    sx={{
                        borderTop: "1px solid #eee",
                        p: 2
                    }}
                >
                    <Button
                        variant="contained"
                        fullWidth
                        sx={{
                            backgroundColor: brandRed,
                            color: "#fff",
                            textTransform: "none",
                            fontSize: "16px",
                            borderRadius: 4,
                            "&:hover": {
                                backgroundColor: "#d23f40"
                            }
                        }}
                        onClick={handleAdd}
                    >
                        {t("genericPopup.add", {price: getFinalPriceOnPopup()})}
                    </Button>
                </Box>
            }
        >
            <Box
                sx={{
                    flex: 1,
                    overflowY: "auto",
                    px: {xs: 2, md: 3},
                    pt: 2,
                    pb: 2
                }}
            >
                <Typography variant="h6" sx={{fontWeight: "bold", mb: 1}}>
                    {localizeName(item)}
                </Typography>
                {!hidePhoto && <Typography
                    variant="body2"
                    sx={{
                        mb: 2,
                        color: "#444",
                        lineHeight: 1.4,
                        fontSize: "14px"
                    }}
                >
                    {localizeDescription(item)}
                </Typography>}
                {item.name === "Pizza Rolls" && (
                    <>
                        <FormControlLabel
                            label={
                                <Typography variant="body1" sx={{fontWeight: "bold"}}>
                                    Pepperoni
                                </Typography>
                            }
                            control={
                                <Checkbox
                                    checked={selectedToppings.includes("Pepperoni")}
                                    onChange={(e) => {
                                        if (e.target.checked) {
                                            setSelectedToppings(["Pepperoni"]);
                                            setDescription("Pepperoni");
                                        } else {
                                            setSelectedToppings([]);
                                            setDescription("");
                                        }
                                    }}
                                    sx={{
                                        color: brandRed,
                                        "&.Mui-checked": {color: brandRed},
                                    }}
                                />
                            }
                        />
                        <FormControlLabel
                            label={
                                <Typography variant="body1" sx={{fontWeight: "bold"}}>
                                    Smoked Turkey
                                </Typography>
                            }
                            control={
                                <Checkbox
                                    checked={selectedToppings.includes("Smoked Turkey")}
                                    onChange={(e) => {
                                        if (e.target.checked) {
                                            setSelectedToppings(["Smoked Turkey"]);
                                            setDescription("Smoked Turkey");
                                        } else {
                                            setSelectedToppings([]);
                                            setDescription("");
                                        }
                                    }}
                                    sx={{
                                        color: brandRed,
                                        "&.Mui-checked": {color: brandRed},
                                    }}
                                />
                            }
                        />
                    </>
                )}

                {sizes.length > 1 && (
                    <Box sx={{mb: 2}}>
                        <ItemSizeSelector sizes={sizes} value={item.size} onChange={handleSizeChange}/>
                    </Box>
                )}

                <Box
                    sx={{
                        backgroundColor: brandGray,
                        borderRadius: "9999px",
                        p: "4px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "4px",
                        height: 34,
                        mb: 2,
                        maxWidth: "130px",
                        mx: "auto"
                    }}
                >
                    <Button
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        sx={{
                            minWidth: 40,
                            height: 26,
                            backgroundColor: "transparent",
                            color: "#666",
                            fontSize: "16px",
                            textTransform: "none",
                            borderRadius: "9999px",
                            p: 0,
                            "&:hover": {
                                backgroundColor: "rgba(0,0,0,0.1)"
                            }
                        }}
                    >
                        –
                    </Button>
                    <Box
                        sx={{
                            minWidth: 30,
                            textAlign: "center",
                            fontSize: "15px",
                            color: "#666"
                        }}
                    >
                        {quantity}
                    </Box>
                    <Button
                        onClick={() => setQuantity((q) => q + 1)}
                        sx={{
                            minWidth: 40,
                            height: 26,
                            backgroundColor: "transparent",
                            color: "#666",
                            fontSize: "16px",
                            textTransform: "none",
                            borderRadius: "9999px",
                            p: 0,
                            "&:hover": {
                                backgroundColor: "rgba(0,0,0,0.1)"
                            }
                        }}
                    >
                        +
                    </Button>
                </Box>
                {item.category === "Brick Pizzas" &&
                    <Box>

                        <RecipeComponentsLine
                            components={recipeComponents}
                            removedIds={removedComponents.map(r => r.id)}
                            onToggle={handleToggleComponent}
                        />

                        <TextField
                            label={t("genericPopup.addNote")}
                            fullWidth
                            multiline
                            rows={2}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            sx={{mb: 3}}
                            InputProps={{sx: {borderRadius: 4}}}
                        />

                        <BetterTogetherComponent
                            betterTogether={crossSellItems}
                            selectedItems={crossSellMap}
                            increaseQuantityOnCrossSell={increaseQuantityOnCrossSell}
                            decreaseQuantityOnCrossSell={decreaseQuantityOnCrossSell}
                            title={t("genericPopup.betterTogether")}
                        />
                    </Box>
                }
                {/* Custom categories get the removal line only: no note field and no Better Together. */}
                {customRemovable &&
                    <RecipeComponentsLine
                        components={recipeComponents}
                        removedIds={removedComponents.map(r => r.id)}
                        onToggle={handleToggleComponent}
                    />
                }

            </Box>
        </ItemPopupShell>
    );
}

export default GenericItemPopupContent;
