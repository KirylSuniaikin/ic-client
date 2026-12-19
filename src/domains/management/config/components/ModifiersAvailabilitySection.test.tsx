import { jest, describe, it, expect, afterEach } from "@jest/globals";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import i18n from "../../../../shared/i18n";
import { ModifiersAvailabilitySection, countModifierRows } from "./ModifiersAvailabilitySection";
import type { ModifiersAvailabilitySectionProps } from "./ModifiersAvailabilitySection";
import type { ModifierRow } from "../modifierAvailabilityTypes";

const LONG_EN = "Extra mozzarella with roasted garlic, sun-dried tomatoes and a very long supplementary description";
const LONG_AR = "جبنة موزاريلا إضافية مع الثوم المحمص والطماطم المجففة ووصف إضافي طويل جدا للاختبار";

function makeRow(prefix: string, id: number, name: string, enabled = true): ModifierRow {
    return { key: `${prefix}-${id}`, id, name, enabled, originalEnabled: enabled };
}

function props(overrides: Partial<ModifiersAvailabilitySectionProps> = {}): ModifiersAvailabilitySectionProps {
    return {
        optionGroups: [
            { groupId: 3, groupName: "Extras", options: [makeRow("option", 31, "Extra cheese"), makeRow("option", 32, "Mushrooms", false)] },
            { groupId: 4, groupName: "Drizzles", options: [makeRow("option", 41, "Ranch")] },
        ],
        keetaGroups: [{ groupId: 5, groupName: "Extras for Keeta", options: [makeRow("keeta", 101, "Cutlery")] }],
        branchName: "Al Hidd",
        allBranches: false,
        loadError: null,
        disabled: false,
        onAllBranchesChange: jest.fn(),
        onToggleOption: jest.fn(),
        onToggleKeetaOption: jest.fn(),
        ...overrides,
    };
}

afterEach(async () => {
    await act(async () => {
        await i18n.changeLanguage("en");
    });
});

describe("ModifiersAvailabilitySection", () => {
    it("renders nothing for empty data", () => {
        const { container } = render(<ModifiersAvailabilitySection {...props({ optionGroups: [], keetaGroups: [] })} />);

        expect(container.firstChild).toBeNull();
    });

    it("renders nothing when the groups hold no options", () => {
        const { container } = render(
            <ModifiersAvailabilitySection
                {...props({
                    optionGroups: [{ groupId: 3, groupName: "Empty", options: [] }],
                    keetaGroups: [{ groupId: 5, groupName: "Empty", options: [] }],
                })}
            />
        );

        expect(container.firstChild).toBeNull();
    });

    it("renders the switch row, the branch note, one block per group and the Keeta-only list", () => {
        render(<ModifiersAvailabilitySection {...props()} />);

        expect(screen.queryByText("Modifiers")).toBeNull();
        expect((screen.getByTestId("modifier-all-branches-switch") as HTMLInputElement).checked).toBe(false);
        expect(screen.getByTestId("modifier-availability-note").textContent).toBe("Applies to Al Hidd");
        expect(screen.getByTestId("modifier-option-group-3").textContent).toBe("Extras");
        expect(screen.getByTestId("modifier-option-group-4").textContent).toBe("Drizzles");
        expect(screen.getByTestId("modifier-subheading-keeta").textContent).toBe("Keeta-only options");
        expect(within(screen.getByTestId("modifier-keeta-group-5")).getByText("Extras for Keeta")).toBeTruthy();
        expect(screen.getByTestId("modifier-row-option-31")).toBeTruthy();
        expect(screen.getByTestId("modifier-row-option-41")).toBeTruthy();
        expect(screen.getByTestId("modifier-row-keeta-101")).toBeTruthy();
    });

    it("lists the groups in the order given, off options included", () => {
        render(<ModifiersAvailabilitySection {...props()} />);

        const headings = screen.getAllByTestId(/^modifier-option-group-/).map(node => node.textContent);
        expect(headings).toEqual(["Extras", "Drizzles"]);
        expect((screen.getByTestId("modifier-switch-option-32") as HTMLInputElement).checked).toBe(false);
    });

    it("words the note for all branches when the switch is on", () => {
        render(<ModifiersAvailabilitySection {...props({ allBranches: true })} />);

        expect((screen.getByTestId("modifier-all-branches-switch") as HTMLInputElement).checked).toBe(true);
        expect(screen.getByTestId("modifier-availability-note").textContent).toBe("Applies to all branches");
    });

    it("calls the all-branches handler with the new value", () => {
        const onAllBranchesChange = jest.fn();
        render(<ModifiersAvailabilitySection {...props({ onAllBranchesChange })} />);

        fireEvent.click(screen.getByTestId("modifier-all-branches-switch"));

        expect(onAllBranchesChange).toHaveBeenCalledWith(true);
    });

    it("names each switch and follows the row's state", () => {
        render(<ModifiersAvailabilitySection {...props()} />);

        const on = screen.getByTestId("modifier-switch-option-31") as HTMLInputElement;
        const off = screen.getByTestId("modifier-switch-option-32") as HTMLInputElement;
        expect(on.checked).toBe(true);
        expect(off.checked).toBe(false);
        expect(screen.getByRole("switch", { name: "Mushrooms available" })).toBe(off);
    });

    it("calls the handler of the right list with the row's id", () => {
        const handlers = { onToggleOption: jest.fn(), onToggleKeetaOption: jest.fn() };
        render(<ModifiersAvailabilitySection {...props(handlers)} />);

        fireEvent.click(screen.getByTestId("modifier-switch-option-32"));
        fireEvent.click(screen.getByTestId("modifier-switch-keeta-101"));

        expect(handlers.onToggleOption).toHaveBeenCalledWith(32);
        expect(handlers.onToggleKeetaOption).toHaveBeenCalledWith(101);
    });

    it("disables every switch while disabled", () => {
        render(<ModifiersAvailabilitySection {...props({ disabled: true })} />);

        const ids = ["modifier-all-branches-switch", "modifier-switch-option-31", "modifier-switch-option-32", "modifier-switch-option-41", "modifier-switch-keeta-101"];
        for (const id of ids) {
            expect((screen.getByTestId(id) as HTMLInputElement).disabled).toBe(true);
        }
    });

    it.each([["English", LONG_EN], ["Arabic", LONG_AR]])("wraps a long %s name beside a switch that cannot shrink", (_label, name) => {
        render(
            <ModifiersAvailabilitySection
                {...props({ optionGroups: [{ groupId: 3, groupName: name, options: [makeRow("option", 31, name)] }], keetaGroups: [] })}
            />
        );

        const label = screen.getByTestId("modifier-row-option-31").querySelector("p");
        expect(label).not.toBeNull();
        if (label === null) return;
        const style = window.getComputedStyle(label);
        expect(style.overflowWrap).toBe("anywhere");
        expect(parseFloat(style.minWidth)).toBe(0);
        expect(window.getComputedStyle(screen.getByTestId("modifier-option-group-3")).overflowWrap).toBe("anywhere");
        const switchRoot = screen.getByTestId("modifier-switch-option-31").closest(".MuiSwitch-root");
        expect(switchRoot).not.toBeNull();
        if (switchRoot !== null) expect(window.getComputedStyle(switchRoot).flexShrink).toBe("0");
    });

    it("renders the Arabic strings under the Arabic locale", async () => {
        await act(async () => {
            await i18n.changeLanguage("ar");
        });
        render(<ModifiersAvailabilitySection {...props()} />);

        expect(screen.getByTestId("modifier-availability-note").textContent).toBe("ينطبق على Al Hidd");
        expect(screen.getByTestId("modifier-subheading-keeta").textContent).toBe("خيارات كيتا فقط");
        expect(screen.getByRole("switch", { name: "Mushrooms متاح" })).toBeTruthy();
    });

    it("renders the load error as an alert, even with no rows", () => {
        render(<ModifiersAvailabilitySection {...props({ optionGroups: [], keetaGroups: [], loadError: "Could not load the modifiers: boom" })} />);

        expect(screen.getByTestId("modifier-availability-error").textContent).toContain("Could not load the modifiers: boom");
        expect(screen.queryByTestId("modifier-option-group-3")).toBeNull();
    });
});

describe("countModifierRows", () => {
    it("counts every switch row and no group title", () => {
        expect(countModifierRows(props())).toBe(4);
    });

    it("is 0 for empty lists, even with an empty Keeta group", () => {
        const empty = props({ optionGroups: [], keetaGroups: [{ groupId: 5, groupName: "Empty", options: [] }] });
        expect(countModifierRows(empty)).toBe(0);
    });
});
