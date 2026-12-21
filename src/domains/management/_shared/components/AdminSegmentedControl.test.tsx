import { describe, it, expect, jest } from "@jest/globals";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AdminSegmentedControl } from "./AdminSegmentedControl";
import type { AdminSegmentOption } from "./AdminSegmentedControl";
import { ThemeProvider } from "@mui/material/styles";
import baseTheme from "../../../../shared/utils/theme";
import { ADMIN_CONTROL_HOVER, ADMIN_PILL_BORDER, ADMIN_TEXT } from "./adminStyles";
import { emotionRulesFor } from "../../couriers/components/emotionRules.testutil";

function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The declarations of the element's own rule with this selector tail ("" = the base rule, ":hover", …). */
function declarationsOf(css: string, selectorTail: string): string {
    const match = new RegExp(`\\.css-[a-z0-9]+(?:-MuiButtonBase-root)?${escapeRegExp(selectorTail)} \\{([^}]*)\\}`).exec(css);
    if (match === null) throw new Error(`No rule for "${selectorTail}" in: ${css}`);
    return match[1];
}

type Mode = "all" | "weekly";

function asButton(element: HTMLElement): HTMLButtonElement {
    if (!(element instanceof HTMLButtonElement)) throw new Error(`Expected a <button>, got <${element.tagName}>`);
    return element;
}

const OPTIONS: readonly AdminSegmentOption<Mode>[] = [
    { value: "all", label: "All day", testId: "mode-all" },
    { value: "weekly", label: "Weekly hours", testId: "mode-weekly" },
];

describe("AdminSegmentedControl", () => {
    it("renders a group with the aria-label and one button per option with its testId", () => {
        render(<AdminSegmentedControl options={OPTIONS} value="all" onChange={jest.fn<void, [Mode]>()} ariaLabel="Selling time" testId="mode" />);

        const group = screen.getByRole("group", { name: "Selling time" });
        expect(group).toBe(screen.getByTestId("mode"));
        expect(within(group).getAllByRole("button")).toHaveLength(2);
        expect(screen.getByTestId("mode-all").textContent).toBe("All day");
        expect(screen.getByTestId("mode-weekly").textContent).toBe("Weekly hours");
    });

    it("marks only the selected segment aria-pressed true", () => {
        render(<AdminSegmentedControl options={OPTIONS} value="weekly" onChange={jest.fn<void, [Mode]>()} ariaLabel="Selling time" />);

        expect(screen.getByTestId("mode-weekly").getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByTestId("mode-all").getAttribute("aria-pressed")).toBe("false");
    });

    it("calls onChange with the new value once and not for the selected segment", () => {
        const onChange = jest.fn<void, [Mode]>();
        render(<AdminSegmentedControl options={OPTIONS} value="all" onChange={onChange} ariaLabel="Selling time" />);

        fireEvent.click(screen.getByTestId("mode-all"));
        expect(onChange).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId("mode-weekly"));
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith("weekly");
    });

    it("with value null no segment is pressed", () => {
        const onChange = jest.fn<void, [Mode]>();
        render(<AdminSegmentedControl options={OPTIONS} value={null} onChange={onChange} ariaLabel="Selling time" />);

        expect(screen.getByTestId("mode-all").getAttribute("aria-pressed")).toBe("false");
        expect(screen.getByTestId("mode-weekly").getAttribute("aria-pressed")).toBe("false");
        fireEvent.click(screen.getByTestId("mode-all"));
        expect(onChange).toHaveBeenCalledWith("all");
    });

    it("disabled: every segment is disabled and clicks do nothing", () => {
        const onChange = jest.fn<void, [Mode]>();
        render(<AdminSegmentedControl options={OPTIONS} value="all" onChange={onChange} ariaLabel="Selling time" disabled />);

        expect(asButton(screen.getByTestId("mode-all")).disabled).toBe(true);
        expect(asButton(screen.getByTestId("mode-weekly")).disabled).toBe(true);
        fireEvent.click(screen.getByTestId("mode-weekly"));
        expect(onChange).not.toHaveBeenCalled();
    });

    // jsdom applies no emotion rule to getComputedStyle, so the look is read back from the generated CSS.
    it("fills the selected segment with primary and white text; the others are dark text with a hover ground", () => {
        render(
            <ThemeProvider theme={baseTheme}>
                <AdminSegmentedControl options={OPTIONS} value="all" onChange={jest.fn<void, [Mode]>()} ariaLabel="Selling time" />
            </ThemeProvider>
        );

        const selected = emotionRulesFor(screen.getByTestId("mode-all"));
        expect(declarationsOf(selected, "")).toContain(`background-color:${baseTheme.palette.primary.main};`);
        expect(declarationsOf(selected, "")).toContain(`color:${baseTheme.palette.primary.contrastText};`);
        expect(declarationsOf(selected, ":hover")).toContain(`background-color:${baseTheme.palette.primary.dark};`);

        const other = emotionRulesFor(screen.getByTestId("mode-weekly"));
        expect(declarationsOf(other, "")).toContain(`color:${ADMIN_TEXT};`);
        expect(declarationsOf(other, ":hover")).toContain(`background-color:${ADMIN_CONTROL_HOVER};`);
    });

    it("gives every segment the same height, weight and a focus ring", () => {
        render(
            <ThemeProvider theme={baseTheme}>
                <AdminSegmentedControl options={OPTIONS} value="all" onChange={jest.fn<void, [Mode]>()} ariaLabel="Selling time" />
            </ThemeProvider>
        );

        for (const testId of ["mode-all", "mode-weekly"]) {
            const css = emotionRulesFor(screen.getByTestId(testId));
            expect(declarationsOf(css, "")).toContain("min-height:32px;");
            expect(declarationsOf(css, "")).toContain("font-weight:600;");
            expect(declarationsOf(css, ":focus-visible")).toContain("outline:2px solid;");
        }
    });

    it("sits in one pill container with the tab pill border", () => {
        render(
            <ThemeProvider theme={baseTheme}>
                <AdminSegmentedControl options={OPTIONS} value="all" onChange={jest.fn<void, [Mode]>()} ariaLabel="Selling time" testId="mode" />
            </ThemeProvider>
        );

        const group = declarationsOf(emotionRulesFor(screen.getByTestId("mode")), "");
        expect(group).toContain("display:inline-flex;");
        expect(group).toContain(`border:1px solid ${ADMIN_PILL_BORDER};`);
    });

    it("fullWidth stretches the pill and shares the width equally", () => {
        render(
            <ThemeProvider theme={baseTheme}>
                <AdminSegmentedControl options={OPTIONS} value="all" onChange={jest.fn<void, [Mode]>()} ariaLabel="Selling time" testId="mode" fullWidth />
            </ThemeProvider>
        );

        const group = declarationsOf(emotionRulesFor(screen.getByTestId("mode")), "");
        expect(group).toContain("display:flex;");
        expect(group).toContain("width:100%;");
        expect(declarationsOf(emotionRulesFor(screen.getByTestId("mode-weekly")), "")).toContain("flex:1 1 0;");
    });

    it("disabled fades the pill and drops the hover change", () => {
        render(
            <ThemeProvider theme={baseTheme}>
                <AdminSegmentedControl options={OPTIONS} value="all" onChange={jest.fn<void, [Mode]>()} ariaLabel="Selling time" testId="mode" disabled />
            </ThemeProvider>
        );

        expect(declarationsOf(emotionRulesFor(screen.getByTestId("mode")), "")).toContain("opacity:0.5;");
        expect(emotionRulesFor(screen.getByTestId("mode-weekly"))).not.toContain(":hover");
        expect(emotionRulesFor(screen.getByTestId("mode-all"))).not.toContain(":hover");
    });

    it('segments are type="button" so they never submit a form', () => {
        const onSubmit = jest.fn<void, []>();
        render(
            <form
                onSubmit={event => {
                    event.preventDefault();
                    onSubmit();
                }}
            >
                <AdminSegmentedControl options={OPTIONS} value="all" onChange={jest.fn<void, [Mode]>()} ariaLabel="Selling time" />
            </form>
        );

        for (const button of screen.getAllByRole("button")) expect(button.getAttribute("type")).toBe("button");
        fireEvent.click(screen.getByTestId("mode-weekly"));
        expect(onSubmit).not.toHaveBeenCalled();
    });
});
