// Plain English on purpose: staff surfaces do not use i18n (same as kitchen-shell/copy.ts).
export const PRINT_ORDER_SHEET_COPY = {
    title: "Print order",
    switchLabel: "This tablet prints",
    explanation: "The first tablet to connect to the printer prints new orders automatically. Turn this off on tablets that should never print.",
    printButton: "Print this order",
    printing: "Printing…",
    failed: "Could not print. The printer may be in use by another tablet, switched off or out of range. Check it, then try again.",
    failedOutsideWorkstation: "Could not print. Print from IC Workstation on the tablet next to the printer, and check that the printer is on.",
} as const;
