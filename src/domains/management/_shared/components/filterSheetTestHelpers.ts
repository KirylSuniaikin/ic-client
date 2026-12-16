// Test-only helpers for the phone "Filter & sort" sheet, whose filters and sort open as lists in
// the sheet rather than as dropdowns. Imported by tests only, so it never reaches the bundle.
import { fireEvent, screen } from "@testing-library/react";

function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function optionItems(): HTMLElement[] {
    return [...screen.queryAllByRole("menuitemradio"), ...screen.queryAllByRole("menuitemcheckbox")];
}

/** Opens a filter's or the sort's list in the open sheet and returns what it offers. */
export function openSheetList(label: string): string[] {
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${escapeRegExp(label)}:`) }));
    return optionItems().map(o => o.textContent ?? "");
}

/** Taps an option in the open list. A single pick returns the sheet to its overview by itself. */
export function pickSheetOption(name: string): void {
    const item = optionItems().find(o => o.textContent === name);
    if (!item) throw new Error(`No option "${name}" in the open list: ${optionItems().map(o => o.textContent).join(", ")}`);
    fireEvent.click(item);
}

/** Leaves the open list for the sheet's overview: Done for a multi pick, otherwise back. */
export function closeSheetList(): void {
    const done = screen.queryByRole("button", { name: "Done" });
    if (done) {
        fireEvent.click(done);
        return;
    }
    const back = screen.queryByRole("button", { name: "Filter & sort" });
    if (back && optionItems().length > 0) fireEvent.click(back);
}

/** True while the sheet's overview (its Sort by row) is on screen. */
export function sheetOverviewShown(): boolean {
    return screen.queryByRole("button", { name: /^Sort by:/ }) !== null;
}
