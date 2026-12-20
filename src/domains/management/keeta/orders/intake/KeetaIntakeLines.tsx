// Assumed: an empty list of lines reads "Items not available" like a null one, and a combo pick shows no quantity, as on OrderCard.
import { Box, Typography } from "@mui/material";
import { buildTicketLines, resolveKitchenNote } from "../../../../menu/utils/orderLines";
import { BRAND_RED } from "../../../../../shared/utils/theme";
import { KEETA_TEXT, KEETA_TEXT_MUTED } from "../../components/keetaStyles";
import type { KeetaOrderComboLineTO, KeetaOrderLineTO } from "../types";
import { ticketSourceOf } from "./intakeText";

// The rule beside an OrderCard line (OrderCard.tsx), kept so that the kitchen sees one look for one order.
const LINE_RULE = "2px solid #e0e0e0";

function UnmappedMark(): JSX.Element {
    return (
        <Typography component="span" variant="caption" sx={{ ml: 1, color: BRAND_RED, fontWeight: 800 }}>
            UNMAPPED
        </Typography>
    );
}

/**
 * The modifier rows and the note of one line or pick, as the kitchen ticket builds them (`+ Mushroom`,
 * `- NO Onion`). A pick's rows sit right under its name, a line's a step below it, as on OrderCard.
 */
function ModifierRows({ line, underPick = false }: { line: KeetaOrderComboLineTO; underPick?: boolean }): JSX.Element | null {
    const source = ticketSourceOf(line);
    const rows = buildTicketLines(source);
    const note = resolveKitchenNote(source);
    if (rows.length === 0 && !note) return null;
    return (
        <Box sx={underPick ? { ml: 1 } : { mt: 1, ml: 1 }}>
            {rows.map((row, index) => (
                <Typography key={index} variant="body2" sx={{ color: BRAND_RED }}>
                    {row}
                </Typography>
            ))}
            {note && (
                <Typography variant="body2" sx={{ color: BRAND_RED }}>
                    + {note}
                </Typography>
            )}
        </Box>
    );
}

/** A pick of a combo, nested under its line the way OrderCard nests it: bold name and size, rows indented under it. */
function ComboPick({ pick }: { pick: KeetaOrderComboLineTO }): JSX.Element {
    return (
        <Box data-testid="keeta-intake-pick" sx={{ mt: 1, ml: 1 }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {pick.size ? `${pick.name} (${pick.size})` : pick.name}
                {pick.unmapped && <UnmappedMark />}
            </Typography>
            <ModifierRows line={pick} underPick />
        </Box>
    );
}

function Line({ line }: { line: KeetaOrderLineTO }): JSX.Element {
    const headline = `${line.quantity}× ${line.name}${line.size ? ` (${line.size})` : ""}`;
    return (
        <Box data-testid="keeta-intake-line" sx={{ mb: 1.5, pl: 1, borderLeft: LINE_RULE, color: KEETA_TEXT }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {headline}
                {line.unmapped && <UnmappedMark />}
            </Typography>
            <ModifierRows line={line} />
            {line.comboItems.map((pick, index) => (
                <ComboPick key={index} pick={pick} />
            ))}
        </Box>
    );
}

interface KeetaIntakeLinesProps {
    /**
     * Null when the backend sent no lines: the order has no rows to read, or the state is not a New one's. A
     * backend that does not know the field yet sends none at all, which reads the same.
     */
    lines: KeetaOrderLineTO[] | null;
}

export function KeetaIntakeLines({ lines }: KeetaIntakeLinesProps): JSX.Element {
    if (!lines || lines.length === 0) {
        return (
            <Typography variant="body2" data-testid="keeta-intake-no-items" sx={{ color: KEETA_TEXT_MUTED, fontStyle: "italic" }}>
                Items not available
            </Typography>
        );
    }
    return (
        <Box>
            {lines.map((line, index) => (
                <Line key={index} line={line} />
            ))}
        </Box>
    );
}
