import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { ConfirmSheet } from "./ConfirmSheet";
import type { ConfirmSheetProps } from "./ConfirmSheet";
import { ADMIN_TEXT } from "./adminStyles";

// jsdom implements no `matchMedia`, so ResponsiveSheet's `useMediaQuery` reads false and the sheet renders its
// desktop Dialog. Nothing here depends on the phone layout.

function sheetProps(overrides: Partial<ConfirmSheetProps> = {}): ConfirmSheetProps {
    return {
        open: true,
        title: "Delete Margherita?",
        message: "This removes it from the menu.",
        confirmLabel: "Delete",
        cancelLabel: "Keep it",
        busy: false,
        error: null,
        onConfirm: jest.fn<void, []>(),
        onCancel: jest.fn<void, []>(),
        testId: "confirm",
        ...overrides,
    };
}

function buttonByTestId(testId: string): HTMLButtonElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`${testId} is not a button`);
    return element;
}

const confirmButton = (): HTMLButtonElement => buttonByTestId("confirm-confirm");
const cancelButton = (): HTMLButtonElement => buttonByTestId("confirm-cancel");

function isStyleRule(rule: CSSRule): rule is CSSStyleRule {
    return "selectorText" in rule;
}

/**
 * The declarations emotion generated for an element. jsdom's computed style also applies a button's `:hover`
 * rule, so a colour read from it would be the hover colour; the rule itself holds the resting one.
 */
function generatedRule(element: Element): CSSStyleDeclaration {
    const generatedClass = Array.from(element.classList).find(name => name.startsWith("css-"));
    if (generatedClass === undefined) throw new Error("the element has no generated style class");
    const selector = `.${generatedClass}`;
    for (const sheet of Array.from(document.styleSheets)) {
        for (const rule of Array.from(sheet.cssRules)) {
            if (isStyleRule(rule) && rule.selectorText === selector) return rule.style;
        }
    }
    throw new Error(`no style rule was generated for ${selector}`);
}

describe("ConfirmSheet: what it shows", () => {
    it("shows the title, the message and both labels exactly as given", () => {
        render(<ConfirmSheet {...sheetProps()} />);

        expect(screen.getByText("Delete Margherita?")).toBeTruthy();
        expect(screen.getByText("This removes it from the menu.")).toBeTruthy();
        expect(confirmButton().textContent).toBe("Delete");
        expect(cancelButton().textContent).toBe("Keep it");
    });

    it("words the Cancel button from cancelLabel alone, in any language", () => {
        render(<ConfirmSheet {...sheetProps({ cancelLabel: "إلغاء", confirmLabel: "حذف" })} />);

        expect(cancelButton().textContent).toBe("إلغاء");
        expect(confirmButton().textContent).toBe("حذف");
    });

    it("derives the test ids of the sheet and of its two buttons from testId", () => {
        render(<ConfirmSheet {...sheetProps({ testId: "keeta-store-sheet-7" })} />);

        expect(screen.getByTestId("keeta-store-sheet-7")).toBeTruthy();
        expect(screen.getByTestId("keeta-store-sheet-7-confirm")).toBeTruthy();
        expect(screen.getByTestId("keeta-store-sheet-7-cancel")).toBeTruthy();
    });

    it("puts Cancel before Confirm, as the Keeta sheets always have", () => {
        render(<ConfirmSheet {...sheetProps()} />);

        const answers = within(screen.getByRole("dialog"))
            .getAllByRole("button")
            .map(button => button.getAttribute("data-testid"))
            .filter(testId => testId !== null);

        expect(answers).toEqual(["confirm-cancel", "confirm-confirm"]);
    });

    it("renders nothing while it is closed", () => {
        render(<ConfirmSheet {...sheetProps({ open: false })} />);

        expect(screen.queryByTestId("confirm")).toBeNull();
        expect(screen.queryByText("Delete Margherita?")).toBeNull();
        expect(screen.queryByTestId("confirm-confirm")).toBeNull();
        expect(screen.queryByTestId("confirm-cancel")).toBeNull();
    });

    it("caps the dialog at 420 px, narrower than the 460 px a ResponsiveSheet takes unless told otherwise", () => {
        render(<ConfirmSheet {...sheetProps()} />);

        expect(window.getComputedStyle(screen.getByRole("dialog")).maxWidth).toBe("420px");
    });

    it("styles the message in the admin text colour, the Confirm button in the brand red and the Cancel button as a pill", () => {
        render(<ConfirmSheet {...sheetProps()} />);

        expect(generatedRule(screen.getByText("This removes it from the menu.")).getPropertyValue("color")).toBe(ADMIN_TEXT);
        expect(generatedRule(confirmButton()).getPropertyValue("background-color").toLowerCase()).toBe(BRAND_RED.toLowerCase());
        expect(generatedRule(cancelButton()).getPropertyValue("border-radius")).toBe("999px");
        expect(generatedRule(confirmButton()).getPropertyValue("border-radius")).toBe("999px");
    });
});

describe("ConfirmSheet: answering", () => {
    it("calls onConfirm once when Confirm is pressed, and nothing else", () => {
        const given = sheetProps();
        render(<ConfirmSheet {...given} />);

        fireEvent.click(confirmButton());

        expect(given.onConfirm).toHaveBeenCalledTimes(1);
        expect(given.onCancel).not.toHaveBeenCalled();
    });

    it("calls onCancel once when Cancel is pressed, and nothing else", () => {
        const given = sheetProps();
        render(<ConfirmSheet {...given} />);

        fireEvent.click(cancelButton());

        expect(given.onCancel).toHaveBeenCalledTimes(1);
        expect(given.onConfirm).not.toHaveBeenCalled();
    });

    it("calls onCancel when the sheet's Close button is pressed while idle", () => {
        const given = sheetProps();
        render(<ConfirmSheet {...given} />);

        fireEvent.click(screen.getByLabelText("Close"));

        expect(given.onCancel).toHaveBeenCalledTimes(1);
        expect(given.onConfirm).not.toHaveBeenCalled();
    });

    it("calls onCancel when Escape is pressed while idle", () => {
        const given = sheetProps();
        render(<ConfirmSheet {...given} />);

        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

        expect(given.onCancel).toHaveBeenCalledTimes(1);
    });
});

describe("ConfirmSheet: while busy", () => {
    it("ignores the Close button, so a request in flight cannot be walked away from", () => {
        const given = sheetProps({ busy: true });
        render(<ConfirmSheet {...given} />);

        fireEvent.click(screen.getByLabelText("Close"));

        expect(given.onCancel).not.toHaveBeenCalled();
        expect(given.onConfirm).not.toHaveBeenCalled();
        expect(screen.getByTestId("confirm")).toBeTruthy();
    });

    it("ignores Escape as well", () => {
        const given = sheetProps({ busy: true });
        render(<ConfirmSheet {...given} />);

        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

        expect(given.onCancel).not.toHaveBeenCalled();
    });

    it("disables both buttons and answers neither of them", () => {
        const given = sheetProps({ busy: true });
        render(<ConfirmSheet {...given} />);

        expect(confirmButton().disabled).toBe(true);
        expect(cancelButton().disabled).toBe(true);

        fireEvent.click(confirmButton());
        fireEvent.click(cancelButton());

        expect(given.onConfirm).not.toHaveBeenCalled();
        expect(given.onCancel).not.toHaveBeenCalled();
    });

    it("shows a progressbar in the Confirm button and none in Cancel, and keeps the labels", () => {
        render(<ConfirmSheet {...sheetProps({ busy: true })} />);

        expect(within(confirmButton()).getByRole("progressbar")).toBeTruthy();
        expect(within(cancelButton()).queryByRole("progressbar")).toBeNull();
        expect(confirmButton().textContent).toBe("Delete");
        expect(cancelButton().textContent).toBe("Keep it");
    });

    it("enables both buttons and shows no progressbar when idle", () => {
        render(<ConfirmSheet {...sheetProps()} />);

        expect(confirmButton().disabled).toBe(false);
        expect(cancelButton().disabled).toBe(false);
        expect(screen.queryByRole("progressbar")).toBeNull();
    });
});

describe("ConfirmSheet: the server's refusal", () => {
    it("shows the error under the sheet's -error test id, and leaves both buttons usable", () => {
        const given = sheetProps({ error: "Margherita is still on an open order." });
        render(<ConfirmSheet {...given} />);

        const error = screen.getByTestId("confirm-error");
        expect(error.textContent).toContain("Margherita is still on an open order.");
        expect(within(error).getByText("Margherita is still on an open order.")).toBeTruthy();
        expect(confirmButton().disabled).toBe(false);
        expect(cancelButton().disabled).toBe(false);
    });

    it("shows no error when there is none", () => {
        render(<ConfirmSheet {...sheetProps({ error: null })} />);

        expect(screen.queryByTestId("confirm-error")).toBeNull();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("shows no error for an empty message either", () => {
        render(<ConfirmSheet {...sheetProps({ error: "" })} />);

        expect(screen.queryByTestId("confirm-error")).toBeNull();
    });
});
