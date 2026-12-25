import { Box, Button } from "@mui/material";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { useHoldToRemake } from "../hooks/useHoldToRemake";
import type { LineState } from "../utils/stationSelectors";
import type { StationUnit } from "../types";

// Colours follow the owner mockup (KITCHEN_STATIONS_MOCKUP.html); the brand red comes from the theme.
const LINE_BORDER = "#e4dfd9";
const MUTED = "#7a746d";
const DIM = "#bdb7b0";
const REMAKE_FILL = "#ffe3a3";
const REMAKE_WARN = "#b26a00";

type Props = {
    unit: StationUnit;
    state: LineState;
    /** Advanced a moment ago: shown dimmed, and a tap undoes it. */
    undoable: boolean;
    /** Dough lines carry only the dough label; the other stations also show the cook's notes. */
    showExtras: boolean;
    onAdvance: (unit: StationUnit) => void;
    onUndo: (unit: StationUnit) => void;
    onRemake: (unit: StationUnit) => void;
    onDismiss: (unit: StationUnit) => void;
};

function extras(unit: StationUnit): string[] {
    const out: string[] = [];
    if (unit.parentName !== null) out.push(unit.parentName);
    if (unit.description) out.push(unit.description);
    if (unit.note) out.push(unit.note);
    for (const c of unit.customizations) {
        if (c.name) out.push(`${c.action === "ADD" ? "+" : "no"} ${c.name}`);
    }
    return out;
}

function styleFor(state: LineState, undoable: boolean, isRemake: boolean): Record<string, string | number> {
    if (state === "removed") return { color: BRAND_RED, textDecoration: "line-through", borderColor: BRAND_RED, backgroundColor: "#fff3f1" };
    if (state === "inactive") return { color: DIM, backgroundColor: "#faf9f7", borderStyle: "dashed" };
    if (state === "done") {
        return undoable
            ? { color: DIM, backgroundColor: "#fff", opacity: 0.55 }
            : { color: DIM, textDecoration: "line-through", backgroundColor: "#f3f7f4" };
    }
    return { backgroundColor: "#fff", borderColor: isRemake ? REMAKE_WARN : LINE_BORDER };
}

export default function StationLine({ unit, state, undoable, showExtras, onAdvance, onUndo, onRemake, onDismiss }: Props): JSX.Element {
    const isActive = state === "active";
    const isUndoable = state === "done" && undoable;
    const { progress, handlers, consumeCompletedHold } = useHoldToRemake(() => onRemake(unit), isActive);

    const handleClick = (): void => {
        // The click that ends a completed hold must not also advance the unit it just remade.
        if (consumeCompletedHold()) return;
        if (isActive) onAdvance(unit);
        else if (isUndoable) onUndo(unit);
    };

    const tappable = isActive || isUndoable;
    const notes = showExtras ? extras(unit) : [];

    return (
        <Box
            data-testid={`station-line-${unit.unitId}`}
            data-state={state}
            data-undoable={isUndoable ? "true" : undefined}
            role={tappable ? "button" : undefined}
            tabIndex={tappable ? 0 : undefined}
            onClick={tappable ? handleClick : undefined}
            {...(isActive ? handlers : {})}
            sx={{
                position: "relative",
                overflow: "hidden",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 0.75,
                border: "1px solid",
                borderColor: LINE_BORDER,
                borderRadius: 2,
                px: 1.25,
                py: 1.1,
                fontWeight: 600,
                minHeight: 48,
                cursor: tappable ? "pointer" : "default",
                // Holding must not select text or open the callout menu, or the hold is lost.
                userSelect: "none",
                WebkitUserSelect: "none",
                WebkitTouchCallout: "none",
                touchAction: "manipulation",
                ...styleFor(state, isUndoable, unit.isRemake),
            }}
        >
            {progress > 0 && (
                <Box
                    data-testid={`station-line-fill-${unit.unitId}`}
                    style={{ width: `${progress * 100}%` }}
                    sx={{ position: "absolute", top: 0, bottom: 0, left: 0, backgroundColor: REMAKE_FILL, zIndex: 0 }}
                />
            )}
            <Box sx={{ position: "relative", zIndex: 1, minWidth: 0 }}>
                <span>{unit.name}</span>
                {unit.isRemake && (
                    <Box
                        component="span"
                        data-testid={`station-line-remake-${unit.unitId}`}
                        sx={{ ml: 0.75, fontSize: 10, fontWeight: 800, textTransform: "uppercase", borderRadius: 1, px: 0.6, py: 0.2, backgroundColor: "#fff1d6", color: REMAKE_WARN, textDecoration: "none", display: "inline-block" }}
                    >
                        Remake
                    </Box>
                )}
                {notes.length > 0 && (
                    <Box component="small" sx={{ display: "block", fontWeight: 500, color: MUTED }}>
                        {notes.join(" · ")}
                    </Box>
                )}
            </Box>
            <Box sx={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", gap: 0.75, flexShrink: 0 }}>
                {unit.hasDough && unit.doughLabel !== null && (
                    <Box
                        component="span"
                        data-testid={`station-line-dough-${unit.unitId}`}
                        sx={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", borderRadius: 1, px: 0.7, py: 0.2, backgroundColor: "#eceae6", color: "#1d1b19", textDecoration: "none" }}
                    >
                        {unit.doughLabel}
                    </Box>
                )}
                {state === "removed" && (
                    <Button
                        size="small"
                        variant="outlined"
                        data-testid={`station-line-dismiss-${unit.unitId}`}
                        onClick={(e): void => { e.stopPropagation(); onDismiss(unit); }}
                        sx={{ minWidth: 0, px: 1, py: 0.2, fontSize: 11, fontWeight: 800, textTransform: "none", textDecoration: "none", color: BRAND_RED, borderColor: BRAND_RED, backgroundColor: "#fff" }}
                    >
                        Clear
                    </Button>
                )}
            </Box>
        </Box>
    );
}
