import { jest, describe, it, expect, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import i18n from "../../../../shared/i18n";
import { KeetaConfirmSheet } from "./KeetaConfirmSheet";

// The sheet itself is pinned in ConfirmSheet.test.tsx; this pins Keeta's Cancel wording and that the rest is forwarded.

type SheetProps = React.ComponentProps<typeof KeetaConfirmSheet>;

function sheetProps(overrides: Partial<SheetProps> = {}): SheetProps {
    return {
        open: true,
        title: "Delete Pizza?",
        message: "Its products stay in Keeta.",
        confirmLabel: "Delete category",
        busy: false,
        error: null,
        onConfirm: jest.fn<void, []>(),
        onCancel: jest.fn<void, []>(),
        testId: "keeta-confirm",
        ...overrides,
    };
}

function buttonByTestId(testId: string): HTMLButtonElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`${testId} is not a button`);
    return element;
}

afterEach(async () => {
    await i18n.changeLanguage("en");
});

describe("KeetaConfirmSheet", () => {
    it("words its Cancel button 'Cancel' in English", () => {
        render(<KeetaConfirmSheet {...sheetProps()} />);

        expect(buttonByTestId("keeta-confirm-cancel").textContent).toBe("Cancel");
    });

    it("words its Cancel button 'إلغاء' in Arabic", async () => {
        await i18n.changeLanguage("ar");

        render(<KeetaConfirmSheet {...sheetProps()} />);

        expect(buttonByTestId("keeta-confirm-cancel").textContent).toBe("إلغاء");
    });

    it("forwards the title, the message, the confirm label and the test id", () => {
        render(<KeetaConfirmSheet {...sheetProps()} />);

        expect(screen.getByText("Delete Pizza?")).toBeTruthy();
        expect(screen.getByText("Its products stay in Keeta.")).toBeTruthy();
        expect(buttonByTestId("keeta-confirm-confirm").textContent).toBe("Delete category");
        expect(screen.getByTestId("keeta-confirm")).toBeTruthy();
    });

    it("forwards onConfirm to Confirm and onCancel to Cancel", () => {
        const given = sheetProps();
        render(<KeetaConfirmSheet {...given} />);

        fireEvent.click(buttonByTestId("keeta-confirm-confirm"));
        expect(given.onConfirm).toHaveBeenCalledTimes(1);
        expect(given.onCancel).not.toHaveBeenCalled();

        fireEvent.click(buttonByTestId("keeta-confirm-cancel"));
        expect(given.onCancel).toHaveBeenCalledTimes(1);
        expect(given.onConfirm).toHaveBeenCalledTimes(1);
    });

    it("forwards busy and the server's refusal", () => {
        render(<KeetaConfirmSheet {...sheetProps({ busy: true, error: "Keeta refused." })} />);

        expect(buttonByTestId("keeta-confirm-confirm").disabled).toBe(true);
        expect(buttonByTestId("keeta-confirm-cancel").disabled).toBe(true);
        expect(screen.getByTestId("keeta-confirm-error").textContent).toContain("Keeta refused.");
    });

    it("renders nothing while it is closed", () => {
        render(<KeetaConfirmSheet {...sheetProps({ open: false })} />);

        expect(screen.queryByTestId("keeta-confirm")).toBeNull();
    });
});
