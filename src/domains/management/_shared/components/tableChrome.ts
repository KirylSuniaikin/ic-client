/**
 * One table look across management, taken from the purchases table: a borderless white sheet with a
 * hairline outline and round corners, small uppercase grey column headers on a warm strip, and money
 * in tabular figures so decimal points line up down a column. Spoilage, purchases and the Pricing
 * products grid all use it, so the app reads as one thing.
 */

const OUTLINE = "1px solid rgba(0,0,0,0.08)";
const HEADER_BG = "#f7f6f2";

/** For `<TableContainer component={Paper} elevation={0}>`. Scrolls sideways inside itself on a phone. */
export const TABLE_CONTAINER_SX = {
    borderRadius: 4,
    overflowX: "auto",
    WebkitOverflowScrolling: "touch",
    border: OUTLINE,
} as const;

export const TABLE_HEADER_CELL_SX = {
    fontWeight: 700,
    color: "text.secondary",
    whiteSpace: "nowrap",
    fontSize: "0.75rem",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    bgcolor: HEADER_BG,
} as const;

/** A table's closing total: the header strip's ground, so it reads as the table's own summary. */
export const TABLE_TOTAL_CELL_SX = {
    fontWeight: 800,
    color: "text.primary",
    fontSize: "0.875rem",
    whiteSpace: "nowrap",
    fontVariantNumeric: "tabular-nums",
    bgcolor: HEADER_BG,
    borderBottom: 0,
} as const;

/** Body rows: a faint hover and no rule under the last one, which the outline already closes. */
export const TABLE_ROW_SX = {
    "&:hover > td": { backgroundColor: "rgba(0,0,0,0.03)" },
    "&:last-child > td": { borderBottom: 0 },
} as const;

export const TABLE_MONEY_SX = { fontVariantNumeric: "tabular-nums", fontWeight: 600, whiteSpace: "nowrap" } as const;

/** One look for every delete bin in a table. */
export const TABLE_BIN_SX = { color: "text.disabled", "&:hover": { color: "error.main" } } as const;

/** Filter and search fields above a table: white, rounded. */
export const TABLE_FILTER_FIELD_SX = {
    minWidth: 180,
    "& .MuiOutlinedInput-root": { borderRadius: 3, bgcolor: "#fff" },
} as const;

/** The same chrome for an MUI X DataGrid. */
export const DATA_GRID_SX = {
    border: OUTLINE,
    borderRadius: 4,
    bgcolor: "#fff",
    overflow: "hidden",
    "--DataGrid-containerBackground": HEADER_BG,
    "& .MuiDataGrid-columnHeader": { bgcolor: HEADER_BG },
    "& .MuiDataGrid-columnHeaderTitle": {
        fontWeight: 700,
        color: "text.secondary",
        fontSize: "0.75rem",
        letterSpacing: 0.4,
        textTransform: "uppercase",
    },
    "& .MuiDataGrid-columnSeparator": { color: "rgba(0,0,0,0.08)" },
    "& .MuiDataGrid-cell": { fontSize: "0.875rem", fontVariantNumeric: "tabular-nums" },
    "& .MuiDataGrid-row:hover": { bgcolor: "rgba(0,0,0,0.03)" },
    "& .MuiDataGrid-footerContainer": { borderTop: OUTLINE },
} as const;
