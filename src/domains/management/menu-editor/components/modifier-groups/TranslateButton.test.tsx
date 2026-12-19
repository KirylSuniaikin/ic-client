import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../../../../shared/i18n";

import { translateToArabic } from "../../../../../shared/api/modifierGroups";
import { MenuAdminApiError } from "../../types";
import { TranslateButton } from "./TranslateButton";

jest.mock("../../../../../shared/api/modifierGroups");

const mockTranslate = jest.mocked(translateToArabic);

function Host({ source, disabled }: { source: string; disabled?: boolean }): React.JSX.Element {
    const [arabic, setArabic] = React.useState("");
    return (
        <div>
            <TranslateButton source={source} onTranslated={setArabic} disabled={disabled} />
            <input
                data-testid="arabic"
                dir="rtl"
                value={arabic}
                onChange={event => setArabic(event.target.value)}
            />
        </div>
    );
}

function button(): HTMLButtonElement {
    const element = screen.getByTestId("modifier-group-translate");
    if (!(element instanceof HTMLButtonElement)) throw new Error("the translate control is not a button");
    return element;
}

function arabicField(): HTMLInputElement {
    const element = screen.getByTestId("arabic");
    if (!(element instanceof HTMLInputElement)) throw new Error("the Arabic field is not an input");
    return element;
}

beforeEach(() => {
    mockTranslate.mockReset();
});

describe("TranslateButton", () => {
    it("sends the trimmed source and hands the first translation to the parent, which can still edit it", async () => {
        mockTranslate.mockResolvedValue(["صلصات"]);
        render(<Host source="  Sauces " />);

        fireEvent.click(button());

        await waitFor(() => expect(arabicField().value).toBe("صلصات"));
        expect(mockTranslate).toHaveBeenCalledWith(["Sauces"]);
        fireEvent.change(arabicField(), { target: { value: "صلصات حارة" } });
        expect(arabicField().value).toBe("صلصات حارة");
        expect(screen.queryByTestId("modifier-group-translate-error")).toBeNull();
    });

    it("shows the server's message under the button on a 502, leaves the field alone and stays usable", async () => {
        mockTranslate.mockRejectedValue(new MenuAdminApiError(502, "TRANSLATE_FAILED", "The translation service is not answering"));
        render(<Host source="Sauces" />);

        fireEvent.click(button());

        expect((await screen.findByTestId("modifier-group-translate-error")).textContent).toBe("The translation service is not answering");
        expect(arabicField().value).toBe("");
        expect(button().disabled).toBe(false);
    });

    it("clears an earlier failure when it is tried again", async () => {
        mockTranslate.mockRejectedValueOnce(new MenuAdminApiError(502, "TRANSLATE_FAILED", "Not answering"));
        mockTranslate.mockResolvedValueOnce(["صلصات"]);
        render(<Host source="Sauces" />);
        fireEvent.click(button());
        await screen.findByTestId("modifier-group-translate-error");

        fireEvent.click(button());

        await waitFor(() => expect(arabicField().value).toBe("صلصات"));
        expect(screen.queryByTestId("modifier-group-translate-error")).toBeNull();
    });

    it.each([
        ["blank", "   "],
        ["empty", ""],
    ])("is disabled for a %s source", (_name, source) => {
        render(<Host source={source} />);

        expect(button().disabled).toBe(true);
        fireEvent.click(button());
        expect(mockTranslate).not.toHaveBeenCalled();
    });

    it("is disabled for a source over 255 characters, and enabled at exactly 255", () => {
        const { rerender } = render(<Host source={"x".repeat(256)} />);
        expect(button().disabled).toBe(true);

        rerender(<Host source={"x".repeat(255)} />);

        expect(button().disabled).toBe(false);
    });

    it("is disabled when the sheet says so", () => {
        render(<Host source="Sauces" disabled />);

        expect(button().disabled).toBe(true);
    });

    it("is disabled while a call is pending, so a second click sends nothing", async () => {
        let release: (value: string[]) => void = () => undefined;
        mockTranslate.mockReturnValue(new Promise<string[]>(resolve => (release = resolve)));
        render(<Host source="Sauces" />);

        fireEvent.click(button());
        await waitFor(() => expect(button().disabled).toBe(true));
        fireEvent.click(button());
        release(["صلصات"]);

        await waitFor(() => expect(arabicField().value).toBe("صلصات"));
        expect(mockTranslate).toHaveBeenCalledTimes(1);
        expect(button().disabled).toBe(false);
    });

    it("says it is translating while the call is out", async () => {
        let release: (value: string[]) => void = () => undefined;
        mockTranslate.mockReturnValue(new Promise<string[]>(resolve => (release = resolve)));
        render(<Host source="Sauces" />);
        expect(button().textContent).toBe("Translate");

        fireEvent.click(button());

        await waitFor(() => expect(button().textContent).toBe("Translating…"));
        release(["صلصات"]);
        await waitFor(() => expect(button().textContent).toBe("Translate"));
    });
});
