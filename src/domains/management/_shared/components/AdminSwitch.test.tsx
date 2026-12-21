import { describe, it, expect, jest } from "@jest/globals";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { CacheProvider } from "@emotion/react";
import createCache from "@emotion/cache";
import { prefixer } from "stylis";
import rtlPlugin from "stylis-plugin-rtl";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import baseTheme from "../../../../shared/utils/theme";
import { AdminSwitch, AdminSwitchRow } from "./AdminSwitch";
import type { AdminSwitchSize } from "./AdminSwitch";
import { ADMIN_CONTROL_OFF } from "./adminStyles";
import { emotionRulesFor } from "../../couriers/components/emotionRules.testutil";

function asInput(element: HTMLElement): HTMLInputElement {
    if (!(element instanceof HTMLInputElement)) throw new Error(`Expected an <input>, got <${element.tagName}>`);
    return element;
}

function switchRoot(container: HTMLElement): Element {
    const root = container.querySelector(".MuiSwitch-root");
    if (root === null) throw new Error("No .MuiSwitch-root rendered");
    return root;
}

function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The declarations of the one rule whose selector ends with `selectorTail` (e.g. " .MuiSwitch-track"). */
function declarationsOf(css: string, selectorTail: string): string {
    const match = new RegExp(`-MuiSwitch-root${escapeRegExp(selectorTail)} \\{([^}]*)\\}`).exec(css);
    if (match === null) throw new Error(`No rule for "${selectorTail}" in: ${css}`);
    return match[1];
}

/** emotionRulesFor reads the default `css-` cache only; the app's Arabic cache prefixes its classes `muirtl-`. */
function rtlRulesFor(element: Element): string {
    const classes = Array.from(element.classList).filter(name => name.startsWith("muirtl-"));
    const rules: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
        for (const rule of Array.from(sheet.cssRules)) {
            if (classes.some(name => rule.cssText.includes(`.${name}`))) rules.push(rule.cssText);
        }
    }
    return rules.join("\n").replace(/\s*:\s*/g, ":").replace(/\s+/g, " ");
}

const PRIMARY = baseTheme.palette.primary.main;

describe("AdminSwitch", () => {
    it("renders an input with role switch, its aria-label and testId, checked as given", () => {
        render(<AdminSwitch checked onChange={jest.fn<void, [boolean]>()} ariaLabel="Shown" testId="the-switch" />);

        const input = screen.getByTestId("the-switch");
        expect(input).toBe(screen.getByRole("switch", { name: "Shown" }));
        expect(asInput(input).checked).toBe(true);
    });

    it("calls onChange with the opposite value once when clicked", () => {
        const onChange = jest.fn<void, [boolean]>();
        render(<AdminSwitch checked={false} onChange={onChange} ariaLabel="Shown" testId="the-switch" />);

        fireEvent.click(screen.getByTestId("the-switch"));

        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith(true);
    });

    it("does not call onChange when disabled, and the input is disabled", () => {
        const onChange = jest.fn<void, [boolean]>();
        render(<AdminSwitch checked onChange={onChange} disabled ariaLabel="Shown" testId="the-switch" />);

        const input = screen.getByTestId("the-switch");
        fireEvent.click(input);

        expect(asInput(input).disabled).toBe(true);
        expect(onChange).not.toHaveBeenCalled();
    });

    it("renders under an RTL theme and cache without error, checked state intact", () => {
        // The app's RTL plugin chain (app/providers.tsx).
        const rtlCache = createCache({ key: "muirtl", stylisPlugins: [prefixer, rtlPlugin] });
        const onChange = jest.fn<void, [boolean]>();
        render(
            <CacheProvider value={rtlCache}>
                <ThemeProvider theme={createTheme(baseTheme, { direction: "rtl" })}>
                    <AdminSwitch checked onChange={onChange} ariaLabel="معروض" testId="the-switch" size="small" />
                </ThemeProvider>
            </CacheProvider>
        );

        const input = screen.getByRole("switch", { name: "معروض" });
        expect(asInput(input).checked).toBe(true);
        fireEvent.click(input);
        expect(onChange).toHaveBeenCalledWith(false);
    });
});

// jsdom applies no emotion rule to getComputedStyle, so the look is read back from the generated CSS.
describe("AdminSwitch look", () => {
    const SIZES: readonly [AdminSwitchSize, number, number, number][] = [
        ["medium", 44, 24, 20],
        ["small", 36, 20, 16],
    ];
    it.each(SIZES)("%s is %ipx × %ipx with a %ipx thumb inset 2px that travels its own width when on", (size, width, height, thumb) => {
        const { container } = render(
            <ThemeProvider theme={baseTheme}>
                <AdminSwitch checked onChange={jest.fn<void, [boolean]>()} ariaLabel="Shown" size={size} />
            </ThemeProvider>
        );

        const css = emotionRulesFor(switchRoot(container));
        const root = declarationsOf(css, "");
        expect(root).toContain(`width:${width}px;`);
        expect(root).toContain(`height:${height}px;`);
        expect(root).toContain("flex-shrink:0;");
        expect(declarationsOf(css, " .MuiSwitch-thumb")).toContain(`width:${thumb}px; height:${thumb}px;`);
        const base = declarationsOf(css, " .MuiSwitch-switchBase");
        expect(base).toContain("top:2px;");
        expect(base).toContain("left:2px;");
        expect(declarationsOf(css, " .MuiSwitch-switchBase.Mui-checked")).toContain(`transform:translateX(${width - thumb - 4}px);`);
    });

    it("medium is the default size", () => {
        const { container } = render(
            <ThemeProvider theme={baseTheme}>
                <AdminSwitch checked={false} onChange={jest.fn<void, [boolean]>()} ariaLabel="Shown" />
            </ThemeProvider>
        );

        expect(declarationsOf(emotionRulesFor(switchRoot(container)), "")).toContain("width:44px; height:24px;");
    });

    it("has a neutral track when off, a primary track when on, and a white thumb with a soft shadow", () => {
        const { container } = render(
            <ThemeProvider theme={baseTheme}>
                <AdminSwitch checked={false} onChange={jest.fn<void, [boolean]>()} ariaLabel="Shown" />
            </ThemeProvider>
        );

        const css = emotionRulesFor(switchRoot(container));
        expect(declarationsOf(css, " .MuiSwitch-track")).toContain(`background-color:${ADMIN_CONTROL_OFF};`);
        expect(declarationsOf(css, " .MuiSwitch-track")).toContain("opacity:1;");
        expect(declarationsOf(css, " .MuiSwitch-switchBase.Mui-checked+.MuiSwitch-track")).toContain(`background-color:${PRIMARY};`);
        const thumb = declarationsOf(css, " .MuiSwitch-thumb");
        expect(thumb).toContain("background-color:#fff;");
        expect(thumb).toContain("box-shadow:0 1px 3px rgba(15,23,42,0.25);");
    });

    it("shows a brand-tinted focus ring on the track on keyboard focus", () => {
        const { container } = render(
            <ThemeProvider theme={baseTheme}>
                <AdminSwitch checked={false} onChange={jest.fn<void, [boolean]>()} ariaLabel="Shown" />
            </ThemeProvider>
        );

        expect(declarationsOf(emotionRulesFor(switchRoot(container)), " .MuiSwitch-switchBase.Mui-focusVisible+.MuiSwitch-track")).toContain(
            "box-shadow:0 0 0 3px rgba(228, 75, 76, 0.3);"
        );
    });

    it("disabled fades the whole switch, keeps the on colour and drops the hover", () => {
        const { container } = render(
            <ThemeProvider theme={baseTheme}>
                <AdminSwitch checked disabled onChange={jest.fn<void, [boolean]>()} ariaLabel="Shown" />
            </ThemeProvider>
        );

        const css = emotionRulesFor(switchRoot(container));
        const root = declarationsOf(css, "");
        expect(root).toContain("opacity:0.45;");
        expect(root).toContain("cursor:not-allowed;");
        expect(declarationsOf(css, " .MuiSwitch-switchBase.Mui-checked+.MuiSwitch-track")).toContain(`background-color:${PRIMARY};`);
        expect(declarationsOf(css, " .MuiSwitch-switchBase.Mui-disabled+.MuiSwitch-track")).toContain("opacity:1;");
        expect(css).not.toContain(":hover .MuiSwitch-track");
    });

    it("in RTL starts the thumb at the inline start and moves it to the inline end when on", () => {
        const rtlCache = createCache({ key: "muirtl", stylisPlugins: [prefixer, rtlPlugin] });
        const { container } = render(
            <CacheProvider value={rtlCache}>
                <ThemeProvider theme={createTheme(baseTheme, { direction: "rtl" })}>
                    <AdminSwitch checked onChange={jest.fn<void, [boolean]>()} ariaLabel="معروض" />
                </ThemeProvider>
            </CacheProvider>
        );

        const css = rtlRulesFor(switchRoot(container));
        const base = declarationsOf(css, " .MuiSwitch-switchBase");
        expect(base).toContain("right:2px;");
        expect(base).not.toContain("left:2px;");
        expect(declarationsOf(css, " .MuiSwitch-switchBase.Mui-checked")).toContain("transform:translateX(-20px);");
    });
});

describe("AdminSwitchRow", () => {
    it("AdminSwitchRow centres the switch vertically in the row", () => {
        render(
            <ThemeProvider theme={baseTheme}>
                <AdminSwitchRow label="Offered" checked onChange={jest.fn<void, [boolean]>()} testId="row-switch" />
            </ThemeProvider>
        );

        const row = emotionRulesFor(screen.getByTestId("row-switch-row"));
        expect(row).toContain("display:flex;");
        expect(row).toContain("align-items:center;");
    });

    it("AdminSwitchRow toggles when its label text is clicked", () => {
        const onChange = jest.fn<void, [boolean]>();
        render(<AdminSwitchRow label="Customers may remove ingredients" checked={false} onChange={onChange} testId="row-switch" />);

        fireEvent.click(screen.getByText("Customers may remove ingredients"));

        expect(onChange).toHaveBeenCalledTimes(1);
        expect(onChange).toHaveBeenCalledWith(true);
    });

    it("AdminSwitchRow names the switch with the label when no ariaLabel is given", () => {
        render(<AdminSwitchRow label="Offered" checked onChange={jest.fn<void, [boolean]>()} testId="row-switch" />);

        expect(screen.getByRole("switch", { name: "Offered" })).toBe(screen.getByTestId("row-switch"));
    });

    it("AdminSwitchRow uses the ariaLabel when it is given", () => {
        render(<AdminSwitchRow label="Al Hidd" ariaLabel="Sold at Al Hidd" checked onChange={jest.fn<void, [boolean]>()} testId="row-switch" />);

        expect(screen.getByRole("switch", { name: "Sold at Al Hidd" })).toBe(screen.getByTestId("row-switch"));
    });

    it("AdminSwitchRow renders children between the label and the switch", () => {
        render(
            <AdminSwitchRow label="Al Hidd" checked onChange={jest.fn<void, [boolean]>()} testId="row-switch">
                <span data-testid="status-chip">Open</span>
            </AdminSwitchRow>
        );

        const row = screen.getByTestId("row-switch-row");
        const label = within(row).getByText("Al Hidd");
        const chip = within(row).getByTestId("status-chip");
        const input = within(row).getByTestId("row-switch");
        expect(label.compareDocumentPosition(chip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(chip.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("AdminSwitchRow puts ${testId}-row on the row and testId on the input", () => {
        render(<AdminSwitchRow label="Offered" checked={false} onChange={jest.fn<void, [boolean]>()} testId="row-switch" />);

        const row = screen.getByTestId("row-switch-row");
        expect(row.tagName).toBe("LABEL");
        expect(within(row).getByTestId("row-switch").tagName).toBe("INPUT");
    });

    it("AdminSwitchRow does nothing on a label click when disabled", () => {
        const onChange = jest.fn<void, [boolean]>();
        render(<AdminSwitchRow label="Offered" checked={false} disabled onChange={onChange} testId="row-switch" />);

        fireEvent.click(screen.getByText("Offered"));

        expect(asInput(screen.getByTestId("row-switch")).disabled).toBe(true);
        expect(onChange).not.toHaveBeenCalled();
    });
});
