import {Box, Typography} from "@mui/material";
import type {OrderItem, OrderType, ComboItemTO} from '../../../order/types';
import { buildTicketLines, resolveKitchenNote } from '../../../menu/utils/orderLines';

const colorRed = '#E44B4C';

const CATEGORY_ORDER = [
    "Combo Deals",
    "Pizzas",
    "Brick Pizzas",
    "Baguette Pizzas",
    "Sides",
    "Sauces",
    "Beverages",
];

export function sortItemsByCategory(items: OrderItem[]): OrderItem[] {
    if (!items || !items.length) return [];

    return [...items].sort((a, b) => {
        const aIndex = CATEGORY_ORDER.indexOf(a.category);
        const bIndex = CATEGORY_ORDER.indexOf(b.category);

        const safeA = aIndex === -1 ? CATEGORY_ORDER.length : aIndex;
        const safeB = bIndex === -1 ? CATEGORY_ORDER.length : bIndex;

        return safeA - safeB;
    });
}

function renderComboDescription(comboItems: ComboItemTO[]): JSX.Element[] {
    return comboItems.map((item, idx) => {
        const lines = buildTicketLines(item);
        const note = resolveKitchenNote(item);

        return (
            <Box key={idx} sx={{mt: 1, ml: 1}}>
                <Typography variant="body2" fontWeight="bold">
                    {item.name} {item.size ? "(" + item.size + ")" : ""}
                </Typography>

                {lines.map((line, i) => (
                    <Typography
                        key={i}
                        variant="body2"
                        sx={{color: colorRed, ml: 1}}
                    >
                        {line}
                    </Typography>
                ))}
                {note && (
                    <Typography variant="body2" sx={{color: colorRed, ml: 1}}>
                        + {note}
                    </Typography>
                )}
            </Box>
        );
    });
}

/**
 * K30: only the Keeta mapper writes a combo line's own options into its note. A website/POS combo
 * line can still carry a note (OrderMapper stores it verbatim, and resolveKitchenNote parses legacy
 * descriptions), so the row is gated on Keeta to leave every other card unchanged.
 */
function renderComboLineNote(item: OrderItem, orderType?: OrderType): JSX.Element | null {
    if (orderType !== "Keeta") return null;
    const note = resolveKitchenNote(item);
    return note ? (
        <Box sx={{mt: 1, ml: 1}}>
            <Typography variant="body2" sx={{color: colorRed}}>
                + {note}
            </Typography>
        </Box>
    ) : null;
}

export function renderItemDetails(item: OrderItem, orderType?: OrderType): JSX.Element | null {
    if (item.category === "Combo Deals" && Array.isArray(item.comboItemTO)) {
        return <>{renderComboLineNote(item, orderType)}{renderComboDescription(item.comboItemTO)}</>;
    }

    const lines = buildTicketLines(item);
    const note = resolveKitchenNote(item);

    return lines.length > 0 || note ? (
        <Box sx={{mt: 1, ml: 1}}>
            {lines.map((line, idx) => (
                <Typography
                    key={idx}
                    variant="body2"
                    sx={{color: colorRed}}
                >
                    {line}
                </Typography>
            ))}
            {note && (
                <Typography variant="body2" sx={{color: colorRed}}>
                    + {note}
                </Typography>
            )}
        </Box>
    ) : null;
}

interface OrderCardItemsProps {
    items: OrderItem[];
    orderType?: OrderType;
    // Only a split delivery order has more than one part; its lines then say which part carries them.
    partsTotal?: number;
}

/** An order's lines as the order card draws them. The history info window draws its lines with this too. */
export function OrderCardItems({items, orderType, partsTotal}: OrderCardItemsProps): JSX.Element {
    return (
        <Box>
            {sortItemsByCategory(items).map((item, idx) => (
                <Box
                    key={idx}
                    sx={{
                        mb: 1.5,
                        pl: 1,
                        borderLeft: "2px solid #e0e0e0"
                    }}
                >
                    <Typography variant="body2">
                        {item.quantity}x <strong>{item.name}</strong>
                        {item.size && (
                            <Typography
                                component="span"
                                variant="body2"
                                sx={{ml: 1, fontStyle: "italic"}}
                            >
                                ({item.size})
                            </Typography>
                        )}
                        {/* Courier-capacity Phase 5: "Part k/N" only when the order is
                            genuinely split — undefined partIndex/partsTotal on every other
                            order leaves this byte-identical to before the phase. */}
                        {(partsTotal ?? 1) > 1 && (item.partShares?.length ?? 0) > 1
                            // t6: a line cut across parts reads "Part 1/2: 3 of 5", one label per share.
                            ? item.partShares?.map((share) => (
                                <Typography
                                    key={share.partIndex}
                                    component="span"
                                    variant="body2"
                                    sx={{ml: 1, fontWeight: 600, color: colorRed}}
                                >
                                    Part {share.partIndex}/{partsTotal}: {share.quantity} of {item.quantity}
                                </Typography>
                            ))
                            : (partsTotal ?? 1) > 1 && item.partIndex != null && (
                                <Typography
                                    component="span"
                                    variant="body2"
                                    sx={{ml: 1, fontWeight: 600, color: colorRed}}
                                >
                                    Part {item.partIndex}/{partsTotal}
                                </Typography>
                            )}
                    </Typography>

                    {renderItemDetails(item, orderType)}
                </Box>
            ))}
        </Box>
    );
}
