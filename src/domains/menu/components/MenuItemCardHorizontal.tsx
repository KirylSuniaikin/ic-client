import { logger } from "../../../shared/utils/logger";
import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
    Card,
    CardContent,
    CardMedia,
    Box,
    IconButton,
    Skeleton,
    Typography
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import {TextTitle, TextSecondary, TextTitleWithoutVariant} from "../../../shared/components/typography";
import { useLocalizedItem } from "../../../shared/hooks/useLocalizedItem";
import { useTapGuard } from "../../../shared/hooks/useTapGuard";
import { pickDefaultItem } from "../../../shared/utils/menuUtils";
import type { Group, CartItem, MenuItem } from '../types';
import { NewBadge } from "./NewBadge";

// Group at runtime always carries `category` and `isAvailable` (MenuGroup is a superset of Group).
// This local type reflects the actual runtime shape passed from menu_service.
export type GroupWithCategory = Group & { category: string; isAvailable: boolean };

// Using an intersection type to reflect the actual runtime shape without changing logic.
type CartItemWithDiscount = CartItem & { discount?: number };

interface MenuItemCardHorizontalProps {
    group: GroupWithCategory;
    // item is optional because this component calls onSelect with only the group;
    // the full (group, item) signature is used by parent components when opening popup
    onSelect: (group: GroupWithCategory, item?: MenuItem) => void;
    isBestSellerBlock?: boolean;
    handleRemoveItemFromCart: (item: CartItem) => void;
    handleAddToCart: (item: CartItem) => void;
    handleChangeQuantity: (item: CartItem, delta: number) => void;
    cartItems: CartItemWithDiscount[];
    isAdmin: boolean;
}

const colorText = "#1A1A1A";
const highlightColor = "#E44B4C";

function MenuItemCardHorizontal({
                                    group,
                                    onSelect,
                                    isBestSellerBlock,
                                    handleAddToCart,
                                    handleRemoveItemFromCart,
                                    handleChangeQuantity,
                                    cartItems,
                                    isAdmin
                                }: MenuItemCardHorizontalProps): JSX.Element | null {
    const { t } = useTranslation("menu");
    const { name: localizeName } = useLocalizedItem();
    const guardTap = useTapGuard();
    const defaultItem = pickDefaultItem(group);
    const { name, price, photo, is_best_seller, is_new } = defaultItem;
    // Display-only: Arabic when active (falls back to English when name_ar is null).
    // `name` stays the canonical English value used for cart matching below.
    const displayName = localizeName(defaultItem);
    const is_ramadan = defaultItem.category === "Ramadan";
    const isAvailable = group.isAvailable;
    const displayPrice = `${price}`;
    const [selected, setSelected] = useState(false);
    // Drives the skeleton below. An error settles it too — a broken photo should leave an empty
    // card, not a skeleton pulsing forever.
    const [photoSettled, setPhotoSettled] = useState(false);
    const isSimpleGroup = ["Sides", "Sauces", "Beverages"].includes(group.category);
    const cartItem = cartItems.find(i => i.name === name && (i.discount || 0) === 0);

    const handleClick = () => {
        if (!isAvailable && !isAdmin) return;
        if (isSimpleGroup) {
            if (!selected) {
                // Cast is needed: for simple items (sides/sauces/beverages), CartItem
                // fields like isThinDough/isGarlicCrust are irrelevant and default to undefined at runtime.
                // The parent only reads name/quantity/amount for these items.
                handleAddToCart({
                    ...defaultItem,
                    amount: price,
                    quantity: 1,
                    discountAmount: 0
                } as unknown as CartItem);
            }
        } else {
            if (onSelect) onSelect(group);
        }
    };

    useEffect(() => {
        if (cartItem && isSimpleGroup) setSelected(true);
        if (!cartItem && isSimpleGroup) setSelected(false);
    }, [cartItem, isSimpleGroup]);

    if (!group || !group.items || group.items.length === 0) {
        logger.error("Invalid group passed to MenuItemCardHorizontal:", group);
        return null;
    }


    const handleQuantityChange = (delta: number) => {
        const newQty = (cartItem?.quantity || 1) + delta;
        if (newQty <= 0) {
            handleRemoveItemFromCart(cartItem!);
        } else {
            handleChangeQuantity(cartItem!, newQty);
        }
    };

    return (
        <Card
            onClick={guardTap(handleClick)}
            sx={{
                borderRadius: 3,
                border: selected ? `2px solid ${highlightColor}` : "2px solid transparent",
                boxShadow: "0 1px 4px rgba(0,0,0,0.05)",
                width: 160,
                cursor: isAvailable ? "pointer" : "default",
                overflow: "hidden",
                flexShrink: 0,
                mx: 0.65,
                transition: "border 0.2s ease-in-out"
            }}
        >
            <Box sx={{ position: "relative" }}>
                {is_new && isAvailable && <NewBadge />}

                {is_best_seller && isAvailable && (
                    <Box
                        sx={{
                            position: "absolute",
                            top: 8,
                            right: 8,
                            backgroundColor: "#E44B4C",
                            color: "#fff",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            px: 1.2,
                            py: 0.3,
                            borderRadius: "999px",
                            zIndex: 2,
                            letterSpacing: 0.5,
                        }}
                    >
                        {t("card.bestseller")}
                    </Box>
                )}

                {is_ramadan && (
                    <Box
                        sx={{
                            position: "absolute",
                            top: 8,
                            right: 8,
                            backgroundColor: "#E44B4C",
                            color: "#fff",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            px: 1.2,
                            py: 0.3,
                            borderRadius: "999px",
                            zIndex: 2,
                            letterSpacing: 0.5,
                        }}
                    >
                        {t("card.ramadanTime")}
                    </Box>
                )}

                <CardMedia
                    component="img"
                    image={photo}
                    alt={displayName}
                    loading="lazy"
                    decoding="async"
                    onLoad={() => setPhotoSettled(true)}
                    onError={() => setPhotoSettled(true)}
                    sx={{
                        width: "100%",
                        height: 180,
                        objectFit: "contain",
                        filter: isAdmin ? "none" : isAvailable ? "none" : "blur(3px)",
                        transition: "filter 0.2s ease-in-out",
                    }}
                />
                {/* Sits on top of the image slot rather than replacing it, so the card keeps its
                    height and the row never reflows as photos arrive. Skipped when the item has no
                    photo at all — that <img> may fire neither load nor error, and a skeleton nobody
                    can dismiss is worse than the empty slot it was meant to hide. */}
                {photo && !photoSettled && (
                    <Skeleton
                        variant="rectangular"
                        animation="wave"
                        sx={{ position: "absolute", top: 0, left: 0, width: "100%", height: 180 }}
                    />
                )}
                {!isAvailable && !isAdmin && (
                    <>
                        <Box
                            sx={{
                                position: "absolute",
                                inset: 0,
                                backgroundColor: "rgba(255,255,255,0.55)",
                            }}
                        />
                        <Box
                            sx={{
                                position: "absolute",
                                top: 14,
                                right: -22,
                                backgroundColor: "#E44B4C",
                                color: "#fff",
                                fontSize: "0.6rem",
                                fontWeight: 800,
                                letterSpacing: "0.05em",
                                px: "28px",
                                py: "4px",
                                transform: "rotate(35deg)",
                                zIndex: 3,
                                whiteSpace: "nowrap",
                                pointerEvents: "none",
                            }}
                        >
                            {t("card.soldOut")}
                        </Box>
                    </>
                )}
            </Box>
            <CardContent sx={{ px: 1.5, py: 1 , '&:last-child': { pb: 0.2 }}}>
                <TextTitle
                    sx={{
                        fontSize: "1rem",
                        lineHeight: 1.3,
                        mb: 1,
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                        minHeight: "2.6em",
                    }}
                >
                    {displayName}
                </TextTitle>

                <Box
                    sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        fontWeight: 600,
                        color: colorText,
                    }}
                >
                    < TextSecondary>{displayPrice}</TextSecondary>

                    {!isSimpleGroup ? (
                        <TextTitleWithoutVariant
                            component="span"
                            variant="body2"
                            sx={{
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: 14,
                                fontWeight: 500,
                                color: "text.secondary",
                                border: "1.5px solid #e0e0e0",
                                borderRadius: "20px",
                                px: 1.5,
                                py: 0.25,
                                lineHeight: 1,
                                height: 28,
                                minWidth: 70,
                            }}
                        >
                            {t("card.select")}
                        </TextTitleWithoutVariant>
                    ) : (
                        cartItem ? (
                            <Box
                                onClick={e => e.stopPropagation()}
                                sx={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    gap: 0.5,
                                    borderRadius: 99,
                                }}
                            >
                                <IconButton
                                    size="small"
                                    onClick={() => handleQuantityChange(-1)}
                                    sx={{ p: 0.5 }}
                                >
                                    <RemoveIcon fontSize="small" />
                                </IconButton>
                                <TextSecondary>{cartItem.quantity}</TextSecondary>
                                <IconButton
                                    size="small"
                                    onClick={() => handleQuantityChange(1)}
                                    sx={{ p: 0.5 }}
                                >
                                    <AddIcon fontSize="small" />
                                </IconButton>
                            </Box>
                        ) : (
                            <AddIcon fontSize="small" />
                        )
                    )}
                </Box>
            </CardContent>
        </Card>
    );
}

export default MenuItemCardHorizontal;
