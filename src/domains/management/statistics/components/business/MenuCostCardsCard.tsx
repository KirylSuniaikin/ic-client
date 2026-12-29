import React, {useState} from "react";
import {
    Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, MenuItem, Select,
    Table, TableBody, TableCell, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup,
    Typography
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import type {ComponentCost, MenuCostCardsResponse, MenuItemCostCard} from "../../types";
import {formatBd} from "./businessFormat";
import {formatStockAmount, formatStockUnit, toStockUnitCost} from "../../../../../shared/utils/unitFormat";
import {BRAND_RED} from "../../../../../shared/utils/theme";
import {isAboveTarget, isFoodCostAboveLimit} from "../../../../../shared/utils/costFlags";
import TargetPriceCell from "./TargetPriceCell";
import {StatSkeleton} from "../performance/statPlaceholders";

type Props = {
    data: MenuCostCardsResponse | null;
    loading: boolean;
    /**
     * Every component with its resolved cost. Carries the batch recipes — doughs, sauces, sauce
     * cups — which have no menu item of their own and so appear on no cost card, despite being
     * where a good deal of the cost actually is.
     */
    components: ComponentCost[];
    /** Opens the ingredient-cost drawer. The only route to it now that the setup cards are gone. */
    onSetCosts: () => void;
    /** Changes a product's target price, per kg / litre / piece, from the pencil on a line. */
    onSetTargetPrice: (productId: number, targetPrice: number) => Promise<void>;
};

const CARD_SX = {boxShadow: 'none', border: '1px solid #f1eae4', borderRadius: 2, mb: 1, '&:before': {display: 'none'}} as const;
// A card over the food-cost limit: red while it is closed too, which is how it is found in a long list.
const OVER_LIMIT_CARD_SX = {...CARD_SX, borderColor: BRAND_RED, backgroundColor: '#FCE9E9'} as const;
// An ingredient bought above its target: its name and what it costs today.
const ABOVE_TARGET_SX = {color: BRAND_RED, fontWeight: 'bold'} as const;

type Mode = "menu" | "batch";

/**
 * What each menu item costs to make.
 *
 * <p>The grain is a menu-item row, which is already per size — sizes are separate rows with their
 * own recipes — so no size dimension is invented.
 *
 * <p>Every line prints its <em>resolved unit cost</em> beside the amount. That is the only place a
 * per-kilogram price mistakenly read as per-gram becomes visible: in a total it is just a number,
 * but a gram of mozzarella at 2.500 BD is obviously wrong.
 */
export default function MenuCostCardsCard(
    {data, loading, components, onSetCosts, onSetTargetPrice}: Props
): React.JSX.Element {
    const [mode, setMode] = useState<Mode>("menu");
    const [category, setCategory] = useState<string>("");
    const [search, setSearch] = useState<string>("");
    // Which item cards are open, keyed per tab ("menu-12", "batch-9") so a menu item and a batch
    // recipe that share an id cannot open each other.
    const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

    const toggleCard = (key: string): void => setExpanded(prev => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });

    if (loading && data === null) {
        return <StatSkeleton lines={5}/>;
    }

    if (data === null) {
        return (
            <Typography variant="body2" sx={{color: '#8a807a'}}>
                Cost cards could not be loaded.
            </Typography>
        );
    }

    const categories = Array.from(new Set(data.cards.map(c => c.category).filter(Boolean))) as string[];
    const visible = data.cards.filter(c =>
        (category === "" || c.category === category)
        && (search === "" || c.name.toLowerCase().includes(search.toLowerCase())));

    const renderCard = (card: MenuItemCostCard): React.JSX.Element => {
        // Our own price only: the Keeta figure never turns a card red.
        const overLimit = isFoodCostAboveLimit(card.foodCostPercent);

        return (
            <Accordion key={card.menuItemId} disableGutters
                       expanded={expanded.has(`menu-${card.menuItemId}`)}
                       onChange={() => toggleCard(`menu-${card.menuItemId}`)}
                       data-testid={`cost-card-${card.menuItemId}`}
                       data-over-limit={overLimit ? "true" : undefined}
                       sx={overLimit ? OVER_LIMIT_CARD_SX : CARD_SX}>
                <AccordionSummary expandIcon={<ExpandMoreIcon/>}>
                    <Box sx={{display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', width: '100%'}}>
                        <Typography fontWeight="bold">{card.name}</Typography>
                        {card.size && <Chip size="small" label={card.size} sx={{backgroundColor: '#f1eae4'}}/>}
                        {!card.complete && (
                            // An incomplete card understates cost and therefore overstates margin, so it
                            // must not read as authoritative.
                            <Chip size="small" label="Incomplete" color="warning"/>
                        )}
                        {overLimit && (
                            <Chip size="small" label="Food cost above 30%"
                                  sx={{backgroundColor: '#fff', color: BRAND_RED, border: `1px solid ${BRAND_RED}`, fontWeight: 'bold'}}/>
                        )}
                        <Typography variant="body2"
                                    data-testid={`cost-card-${card.menuItemId}-summary`}
                                    sx={{
                                        color: overLimit ? BRAND_RED : '#8a807a',
                                        fontWeight: overLimit ? 'bold' : undefined,
                                        ml: 'auto',
                                        whiteSpace: 'nowrap',
                                    }}>
                            {formatBd(card.totalCost)} cost · {card.foodCostPercent === null
                            ? "—" : `${card.foodCostPercent.toFixed(1)}%`} food cost
                        </Typography>
                    </Box>
                </AccordionSummary>
                <AccordionDetails sx={{backgroundColor: '#fff', borderBottomLeftRadius: 8, borderBottomRightRadius: 8}}>
                    {/* Six columns do not fit a phone: the table scrolls sideways inside its card. */}
                    <Box sx={{overflowX: 'auto'}}>
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={{fontWeight: 'bold'}}>Ingredient</TableCell>
                                    <TableCell align="right" sx={{fontWeight: 'bold'}}>Amount</TableCell>
                                    <TableCell align="right" sx={{fontWeight: 'bold', whiteSpace: 'nowrap'}}>Unit cost (BD)</TableCell>
                                    <TableCell align="right" sx={{fontWeight: 'bold', whiteSpace: 'nowrap'}}>Target (BD)</TableCell>
                                    <TableCell align="right" sx={{fontWeight: 'bold'}}>Cost</TableCell>
                                    <TableCell sx={{fontWeight: 'bold'}}>Source</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {card.lines.map(line => {
                                    const aboveTarget = isAboveTarget(line.unitCost, line.targetUnitCost);
                                    return (
                                        <TableRow key={line.componentId}
                                                  data-testid={`cost-line-${card.menuItemId}-${line.componentId}`}
                                                  data-above-target={aboveTarget ? "true" : undefined}>
                                            <TableCell sx={aboveTarget ? ABOVE_TARGET_SX : undefined}>{line.componentName}</TableCell>
                                            <TableCell align="right" sx={{whiteSpace: 'nowrap'}}>{formatStockAmount(line.amount, line.unit)}</TableCell>
                                            <TableCell align="right" sx={{whiteSpace: 'nowrap', ...(aboveTarget ? ABOVE_TARGET_SX : {})}}>
                                                {formatBd(toStockUnitCost(line.unitCost, line.unit))} / {formatStockUnit(line.unit)}
                                            </TableCell>
                                            <TableCell align="right">
                                                <TargetPriceCell
                                                    name={line.componentName}
                                                    unit={line.unit}
                                                    productId={line.targetProductId}
                                                    targetUnitCost={line.targetUnitCost}
                                                    onSave={onSetTargetPrice}
                                                />
                                            </TableCell>
                                            <TableCell align="right">{formatBd(line.lineCost)}</TableCell>
                                            <TableCell>
                                                <Chip
                                                    size="small"
                                                    label={line.costSource}
                                                    color={line.costSource === "MISSING" ? "warning" : "default"}
                                                />
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                                <TableRow>
                                    <TableCell sx={{fontWeight: 'bold'}}>Total cost</TableCell>
                                    <TableCell/><TableCell/><TableCell/>
                                    <TableCell align="right" sx={{fontWeight: 'bold'}}>{formatBd(card.totalCost)}</TableCell>
                                    <TableCell/>
                                </TableRow>
                                <TableRow>
                                    <TableCell>Sale price</TableCell>
                                    <TableCell/><TableCell/><TableCell/>
                                    <TableCell align="right">{formatBd(card.salePrice)}</TableCell>
                                    <TableCell/>
                                </TableRow>
                                <TableRow>
                                    <TableCell sx={{fontWeight: 'bold'}}>Gross profit</TableCell>
                                    <TableCell/><TableCell/><TableCell/>
                                    <TableCell align="right" sx={{fontWeight: 'bold'}}>{formatBd(card.grossProfit)}</TableCell>
                                    <TableCell/>
                                </TableRow>
                            </TableBody>
                        </Table>
                    </Box>
                </AccordionDetails>
            </Accordion>
        );
    };

    /**
     * A batch recipe, laid out exactly like a cost card so the two read the same way.
     *
     * <p>No sale price and so no food-cost %: a dough is not sold, it is consumed by the items that
     * are. What it does have is a YIELD, and the cost per kg that falls out of it — which is the
     * number that actually reaches every pizza on the other tab.
     */
    const renderBatch = (c: ComponentCost): React.JSX.Element => {
        const perKg = c.unit === "GRAMS" || c.unit === "ML";
        const batchCost = c.ingredients.reduce((sum, l) => sum + l.lineCost, 0);

        return (
            <Accordion key={c.id} disableGutters
                       expanded={expanded.has(`batch-${c.id}`)}
                       onChange={() => toggleCard(`batch-${c.id}`)}
                       sx={CARD_SX}>
                <AccordionSummary expandIcon={<ExpandMoreIcon/>}>
                    <Box sx={{display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', width: '100%'}}>
                        <Typography fontWeight="bold">{c.name}</Typography>
                        {c.batchYield !== null && (
                            <Chip size="small" label={`yields ${formatStockAmount(c.batchYield, c.unit)}`}
                                  sx={{backgroundColor: '#f1eae4'}}/>
                        )}
                        {c.ingredients.some(l => l.lineCost === 0) && (
                            // A zero line means an ingredient with no cost, which drags the whole
                            // batch down and every recipe that uses it with it.
                            <Chip size="small" label="Incomplete" color="warning"/>
                        )}
                        <Typography variant="body2" sx={{color: '#8a807a', ml: 'auto', whiteSpace: 'nowrap'}}>
                            {formatBd(perKg ? c.resolvedUnitCost * 1000 : c.resolvedUnitCost)}
                            {perKg ? " per kg" : " each"}
                        </Typography>
                    </Box>
                </AccordionSummary>
                <AccordionDetails>
                    <Box sx={{overflowX: 'auto'}}>
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={{fontWeight: 'bold'}}>Ingredient</TableCell>
                                    <TableCell align="right" sx={{fontWeight: 'bold'}}>Amount</TableCell>
                                    <TableCell align="right" sx={{fontWeight: 'bold', whiteSpace: 'nowrap'}}>Unit cost (BD)</TableCell>
                                    <TableCell align="right" sx={{fontWeight: 'bold', whiteSpace: 'nowrap'}}>Target (BD)</TableCell>
                                    <TableCell align="right" sx={{fontWeight: 'bold'}}>Cost</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {c.ingredients.map(line => {
                                    const name = line.ingredientProductName ?? line.ingredientComponentName ?? "";
                                    const aboveTarget = isAboveTarget(line.unitCost, line.targetUnitCost);
                                    return (
                                        <TableRow key={line.id}
                                                  data-testid={`batch-line-${c.id}-${line.id}`}
                                                  data-above-target={aboveTarget ? "true" : undefined}>
                                            <TableCell sx={aboveTarget ? ABOVE_TARGET_SX : undefined}>
                                                {name}
                                                {line.ingredientComponentName && (
                                                    // A batch inside a batch. Worth marking: it is the one
                                                    // place a cost can move without this recipe changing.
                                                    <Chip size="small" label="batch" sx={{ml: 1, backgroundColor: '#f1eae4'}}/>
                                                )}
                                            </TableCell>
                                            <TableCell align="right">{line.amount}</TableCell>
                                            <TableCell align="right" sx={{whiteSpace: 'nowrap', ...(aboveTarget ? ABOVE_TARGET_SX : {})}}>
                                                {formatBd(toStockUnitCost(line.unitCost, line.unit))} / {formatStockUnit(line.unit)}
                                            </TableCell>
                                            <TableCell align="right">
                                                <TargetPriceCell
                                                    name={name}
                                                    unit={line.unit}
                                                    productId={line.targetProductId}
                                                    targetUnitCost={line.targetUnitCost}
                                                    onSave={onSetTargetPrice}
                                                />
                                            </TableCell>
                                            <TableCell align="right">{formatBd(line.lineCost)}</TableCell>
                                        </TableRow>
                                    );
                                })}
                                <TableRow>
                                    <TableCell sx={{fontWeight: 'bold'}}>Batch cost</TableCell>
                                    <TableCell/><TableCell/><TableCell/>
                                    <TableCell align="right" sx={{fontWeight: 'bold'}}>{formatBd(batchCost)}</TableCell>
                                </TableRow>
                            </TableBody>
                        </Table>
                    </Box>
                </AccordionDetails>
            </Accordion>
        );
    };

    // Only components that are actually made from something. A component linked straight to a
    // purchased product is not a recipe, it is a price.
    const batches = components
        .filter(c => c.ingredients.length > 0)
        .filter(c => search === "" || c.name.toLowerCase().includes(search.toLowerCase()));

    // "All" means the cards on screen now, after the tab, category and search filters.
    const shownKeys = mode === "batch"
        ? batches.map(c => `batch-${c.id}`)
        : visible.map(c => `menu-${c.menuItemId}`);
    const allShownOpen = shownKeys.length > 0 && shownKeys.every(k => expanded.has(k));
    const toggleAll = (): void => setExpanded(prev => {
        const next = new Set(prev);
        shownKeys.forEach(k => (allShownOpen ? next.delete(k) : next.add(k)));
        return next;
    });
    const pillButtonSx = {
        textTransform: 'none',
        borderRadius: 999,
        borderColor: '#e0e0e0',
        color: '#3b352c',
        '&:hover': {borderColor: BRAND_RED, color: BRAND_RED},
    } as const;

    return (
        <>
            {data.costing.componentsResolved < data.costing.componentsUsed && (
                <Alert severity="warning" sx={{mb: 2, borderRadius: 2}}>
                    {data.costing.componentsUsed - data.costing.componentsResolved} of{" "}
                    {data.costing.componentsUsed} ingredients have no cost
                    ({data.costing.coveragePercent}% covered), so these cards understate cost and
                    overstate margin.
                </Alert>
            )}

            {data.menuItemsWithoutRecipe.length > 0 && (
                <Alert severity="info" sx={{mb: 2, borderRadius: 2}}>
                    {data.menuItemsWithoutRecipe.length} menu item
                    {data.menuItemsWithoutRecipe.length === 1 ? " has" : "s have"} no recipe at
                    all, so {data.menuItemsWithoutRecipe.length === 1 ? "it cannot" : "they cannot"} be
                    costed: {data.menuItemsWithoutRecipe.slice(0, 5).map(i => i.name).join(", ")}
                    {data.menuItemsWithoutRecipe.length > 5 ? "…" : ""}
                </Alert>
            )}

            <Box sx={{display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap', alignItems: 'center'}}>
                {/* Same pill group as the Statistics tab strip above, so the two read as one
                    control system rather than two. */}
                <ToggleButtonGroup
                    exclusive
                    size="small"
                    value={mode}
                    onChange={(_, v: Mode | null) => v && setMode(v)}
                    sx={{
                        columnGap: 1,
                        '& .MuiToggleButtonGroup-grouped': {
                            border: '1px solid #e0e0e0',
                            borderRadius: 999,
                            margin: 0,
                            '&:not(:first-of-type)': {marginLeft: 0, borderLeft: '1px solid #e0e0e0'},
                        },
                        '& .MuiToggleButton-root': {textTransform: 'none', px: 2},
                        '& .MuiToggleButton-root.Mui-selected': {
                            backgroundColor: BRAND_RED,
                            color: '#fff',
                            borderColor: BRAND_RED,
                            '&:hover': {backgroundColor: '#d23c3d', borderColor: '#d23c3d'},
                        },
                    }}
                >
                    <ToggleButton value="menu">Menu items</ToggleButton>
                    <ToggleButton value="batch">Batch recipes</ToggleButton>
                </ToggleButtonGroup>

                {/* Categories only exist for menu items; a dough has none. */}
                {mode === "menu" && (
                    <Select
                        size="small"
                        displayEmpty
                        value={category}
                        onChange={e => setCategory(e.target.value)}
                        sx={{
                            minWidth: 160,
                            borderRadius: 999,
                            '& .MuiOutlinedInput-notchedOutline': {borderColor: '#e0e0e0'},
                            '&:hover .MuiOutlinedInput-notchedOutline': {borderColor: BRAND_RED},
                            '&.Mui-focused .MuiOutlinedInput-notchedOutline': {borderColor: BRAND_RED},
                            '& .MuiSelect-select': {py: 0.75},
                        }}
                        MenuProps={{PaperProps: {sx: {borderRadius: 2, mt: 0.5, boxShadow: 6}}}}
                    >
                        <MenuItem value="">All categories</MenuItem>
                        {categories.map(c => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                    </Select>
                )}

                <TextField
                    size="small"
                    placeholder="Search"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    sx={{
                        '& .MuiOutlinedInput-root': {
                            borderRadius: 999,
                            '& fieldset': {borderColor: '#e0e0e0'},
                            '&:hover fieldset': {borderColor: BRAND_RED},
                            '&.Mui-focused fieldset': {borderColor: BRAND_RED},
                        },
                    }}
                />

                <Button
                    variant="outlined"
                    size="small"
                    onClick={toggleAll}
                    disabled={shownKeys.length === 0}
                    sx={{...pillButtonSx, ml: 'auto'}}
                >
                    {allShownOpen ? "Collapse all" : "Expand all"}
                </Button>

                <Button
                    variant="outlined"
                    size="small"
                    onClick={onSetCosts}
                    sx={pillButtonSx}
                >
                    Set ingredient costs
                </Button>
            </Box>

            {mode === "batch" ? (
                batches.length === 0
                    ? <Typography variant="body2" sx={{color: '#8a807a'}}>
                        No batch recipes yet. A dough or a sauce becomes one as soon as it is given
                        ingredients and a yield in Set ingredient costs.
                      </Typography>
                    : <>{batches.map(renderBatch)}</>
            ) : visible.length === 0 ? (
                <Typography variant="body2" sx={{color: '#8a807a'}}>No matching items.</Typography>
            ) : visible.map(renderCard)}
        </>
    );
}
