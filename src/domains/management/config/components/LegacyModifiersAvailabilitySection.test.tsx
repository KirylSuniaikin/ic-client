import { jest, describe, it, expect, afterEach } from "@jest/globals";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import i18n from "../../../../shared/i18n";
import { LegacyModifiersAvailabilitySection, countLegacyModifierRows } from "./LegacyModifiersAvailabilitySection";
import type { LegacyModifiersAvailabilitySectionProps } from "./LegacyModifiersAvailabilitySection";
import type { ModifierRow } from "../modifierAvailabilityTypes";

const LONG_EN = "Extra mozzarella with roasted garlic, sun-dried tomatoes and a very long supplementary description";
const LONG_AR = "جبنة موزاريلا إضافية مع الثوم المحمص والطماطم المجففة ووصف إضافي طويل جدا للاختبار";

function makeRow(prefix: string, id: number, name: string, enabled = true): ModifierRow {
    return { key: `${prefix}-${id}`, id, name, enabled, originalEnabled: enabled };
}

function props(overrides: Partial<LegacyModifiersAvailabilitySectionProps> = {}): LegacyModifiersAvailabilitySectionProps {
    return {
        extras: [makeRow("extra", 1, "Extra cheese"), makeRow("extra", 2, "Mushrooms", false)],
        drizzles: [makeRow("drizzle", 11, "Ranch")],
        keetaGroups: [{ groupId: 5, groupName: "Extras for Keeta", options: [makeRow("keeta", 101, "Cutlery")] }],
        loadError: null,
        disabled: false,
        onToggleExtra: jest.fn(),
        onToggleDrizzle: jest.fn(),
        onToggleKeetaOption: jest.fn(),
        ...overrides,
    };
}

afterEach(async () => {
    await act(async () => {
        await i18n.changeLanguage("en");
    });
});

describe("LegacyModifiersAvailabilitySection", () => {
    it("renders nothing for empty data", () => {
        const { container } = render(<LegacyModifiersAvailabilitySection {...props({ extras: [], drizzles: [], keetaGroups: [] })} />);

        expect(container.firstChild).toBeNull();
    });

    it("renders nothing when the Keeta groups hold no options", () => {
        const { container } = render(
            <LegacyModifiersAvailabilitySection {...props({ extras: [], drizzles: [], keetaGroups: [{ groupId: 5, groupName: "Empty", options: [] }] })} />
        );

        expect(container.firstChild).toBeNull();
    });

    it("renders the note, the three lists and the choice-group heading, and leaves the title to the card", () => {
        render(<LegacyModifiersAvailabilitySection {...props()} />);

        expect(screen.queryByText("Modifiers")).toBeNull();
        expect(screen.getByTestId("modifier-availability-note").textContent).toBe("Applies to all branches");
        expect(screen.getByTestId("modifier-subheading-extras").textContent).toBe("Extras");
        expect(screen.getByTestId("modifier-subheading-drizzles").textContent).toBe("Drizzles");
        expect(screen.getByTestId("modifier-subheading-keeta").textContent).toBe("Keeta-only options");
        expect(within(screen.getByTestId("modifier-keeta-group-5")).getByText("Extras for Keeta")).toBeTruthy();
        expect(screen.getByTestId("modifier-row-extra-1")).toBeTruthy();
        expect(screen.getByTestId("modifier-row-drizzle-11")).toBeTruthy();
        expect(screen.getByTestId("modifier-row-keeta-101")).toBeTruthy();
    });

    it("leaves out the sub-heading of an empty list", () => {
        render(<LegacyModifiersAvailabilitySection {...props({ drizzles: [], keetaGroups: [] })} />);

        expect(screen.queryByTestId("modifier-subheading-drizzles")).toBeNull();
        expect(screen.queryByTestId("modifier-subheading-keeta")).toBeNull();
        expect(screen.getByTestId("modifier-subheading-extras")).toBeTruthy();
    });

    it("names each switch and follows the row's state", () => {
        render(<LegacyModifiersAvailabilitySection {...props()} />);

        const on = screen.getByTestId("modifier-switch-extra-1") as HTMLInputElement;
        const off = screen.getByTestId("modifier-switch-extra-2") as HTMLInputElement;
        expect(on.checked).toBe(true);
        expect(off.checked).toBe(false);
        expect(screen.getByRole("switch", { name: "Mushrooms available" })).toBe(off);
    });

    it("calls the handler of the right list with the row's id", () => {
        const handlers = { onToggleExtra: jest.fn(), onToggleDrizzle: jest.fn(), onToggleKeetaOption: jest.fn() };
        render(<LegacyModifiersAvailabilitySection {...props(handlers)} />);

        fireEvent.click(screen.getByTestId("modifier-switch-extra-2"));
        fireEvent.click(screen.getByTestId("modifier-switch-drizzle-11"));
        fireEvent.click(screen.getByTestId("modifier-switch-keeta-101"));

        expect(handlers.onToggleExtra).toHaveBeenCalledWith(2);
        expect(handlers.onToggleDrizzle).toHaveBeenCalledWith(11);
        expect(handlers.onToggleKeetaOption).toHaveBeenCalledWith(101);
    });

    it("disables every switch while disabled", () => {
        render(<LegacyModifiersAvailabilitySection {...props({ disabled: true })} />);

        for (const id of ["extra-1", "extra-2", "drizzle-11", "keeta-101"]) {
            expect((screen.getByTestId(`modifier-switch-${id}`) as HTMLInputElement).disabled).toBe(true);
        }
    });

    it.each([["English", LONG_EN], ["Arabic", LONG_AR]])("wraps a long %s name beside a switch that cannot shrink", (_label, name) => {
        render(<LegacyModifiersAvailabilitySection {...props({ extras: [makeRow("extra", 1, name)], drizzles: [], keetaGroups: [] })} />);

        const label = screen.getByText(name);
        const style = window.getComputedStyle(label);
        expect(style.overflowWrap).toBe("anywhere");
        expect(parseFloat(style.minWidth)).toBe(0);
        const switchRoot = screen.getByTestId("modifier-switch-extra-1").closest(".MuiSwitch-root");
        expect(switchRoot).not.toBeNull();
        if (switchRoot !== null) expect(window.getComputedStyle(switchRoot).flexShrink).toBe("0");
    });

    it("renders the Arabic strings under the Arabic locale", async () => {
        await act(async () => {
            await i18n.changeLanguage("ar");
        });
        render(<LegacyModifiersAvailabilitySection {...props()} />);

        expect(screen.getByTestId("modifier-availability-note").textContent).toBe("ينطبق على جميع الفروع");
        expect(screen.getByTestId("modifier-subheading-extras").textContent).toBe("الإضافات");
        expect(screen.getByTestId("modifier-subheading-drizzles").textContent).toBe("رشّات الصوص");
        expect(screen.getByTestId("modifier-subheading-keeta").textContent).toBe("خيارات كيتا فقط");
        expect(screen.getByRole("switch", { name: "Mushrooms متاح" })).toBeTruthy();
    });

    it("renders the load error as an alert, even with no rows", () => {
        render(<LegacyModifiersAvailabilitySection {...props({ extras: [], drizzles: [], keetaGroups: [], loadError: "Could not load the modifiers: boom" })} />);

        expect(screen.getByTestId("modifier-availability-error").textContent).toContain("Could not load the modifiers: boom");
        expect(screen.queryByTestId("modifier-subheading-extras")).toBeNull();
    });
});

describe("countLegacyModifierRows", () => {
    it("counts every switch row and no group title", () => {
        expect(countLegacyModifierRows(props())).toBe(4);
    });

    it("is 0 for empty lists, even with an empty Keeta group", () => {
        const empty = props({ extras: [], drizzles: [], keetaGroups: [{ groupId: 5, groupName: "Empty", options: [] }] });
        expect(countLegacyModifierRows(empty)).toBe(0);
    });
});
