import { jest, describe, it, expect } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KeetaReasonSheet } from "./KeetaReasonSheet";
import type { KeetaCancelRequest } from "../types";

interface SheetOptions {
    open?: boolean;
    busy?: boolean;
    error?: string | null;
}

function sheet({ open = true, busy = false, error = null }: SheetOptions, onConfirm: (request: KeetaCancelRequest) => void, onClose: () => void): JSX.Element {
    return (
        <KeetaReasonSheet
            open={open}
            title="Reject Keeta order #0042"
            confirmLabel="Reject order"
            busy={busy}
            error={error}
            onConfirm={onConfirm}
            onClose={onClose}
            testId="reason-sheet"
        />
    );
}

// The mocks' types are inferred from jest.fn: no @types/jest here, so `jest.Mock<…>` cannot be written out.
function renderSheet(options: SheetOptions = {}) {
    const onConfirm = jest.fn<void, [KeetaCancelRequest]>();
    const onClose = jest.fn<void, []>();
    const view = render(sheet(options, onConfirm, onClose));
    return { onConfirm, onClose, rerenderWith: (next: SheetOptions) => view.rerender(sheet(next, onConfirm, onClose)), view };
}

// Testing Library answers a plain HTMLElement; `disabled`, `checked` and `value` live on the concrete elements.
// Narrowed with instanceof, so a query that finds the wrong element fails here and not three lines later.
function asButton(element: HTMLElement): HTMLButtonElement {
    if (!(element instanceof HTMLButtonElement)) throw new Error(`expected a button, found <${element.tagName}>`);
    return element;
}

function asInput(element: HTMLElement): HTMLInputElement {
    if (!(element instanceof HTMLInputElement)) throw new Error(`expected an input, found <${element.tagName}>`);
    return element;
}

function asTextArea(element: HTMLElement): HTMLTextAreaElement {
    if (!(element instanceof HTMLTextAreaElement)) throw new Error(`expected a textarea, found <${element.tagName}>`);
    return element;
}

function confirmButton(): HTMLButtonElement {
    return asButton(screen.getByTestId("reason-sheet-confirm"));
}

function choose(label: string): void {
    fireEvent.click(screen.getByLabelText(label));
}

function words(): HTMLTextAreaElement {
    return asTextArea(screen.getByTestId("reason-sheet-reason-text"));
}

function radios(): HTMLInputElement[] {
    return screen.getAllByRole("radio").map(asInput);
}

describe("KeetaReasonSheet: the choices", () => {
    it("shows the title and one choice for each of Keeta's reasons, in order, the one that needs words last", () => {
        renderSheet();

        expect(screen.getByTestId("reason-sheet").textContent).toContain("Reject Keeta order #0042");
        expect(screen.getAllByRole("radio")).toHaveLength(4);
        expect(screen.getByRole("radiogroup").textContent).toBe(
            "Out of ingredientsStore temporarily closedStaff shortageOther (type the reason)"
        );
    });

    it.each([
        ["reason-sheet-reason-500001", "Out of ingredients"],
        ["reason-sheet-reason-500002", "Store temporarily closed"],
        ["reason-sheet-reason-500003", "Staff shortage"],
        ["reason-sheet-reason-500000", "Other (type the reason)"],
    ])("gives the choice %s, made of the sheet's own test id and its Keeta code, to the screens that open the sheet", (testId, label) => {
        renderSheet();

        expect(screen.getByTestId(testId).textContent).toBe(label);
    });

    it("starts with nothing chosen and the confirm disabled", () => {
        renderSheet();

        radios().forEach(radio => expect(radio.checked).toBe(false));
        expect(confirmButton().disabled).toBe(true);
        expect(confirmButton().textContent).toBe("Reject order");
    });

    it("renders nothing while it is closed", () => {
        renderSheet({ open: false });

        expect(screen.queryByTestId("reason-sheet")).toBeNull();
    });

    it("enables the confirm once a fixed reason is chosen, and asks for no words", () => {
        renderSheet();

        choose("Staff shortage");

        expect(confirmButton().disabled).toBe(false);
        expect(screen.queryByTestId("reason-sheet-reason-text")).toBeNull();
    });
});

describe("KeetaReasonSheet: the request", () => {
    it.each([
        ["Out of ingredients", 500001],
        ["Store temporarily closed", 500002],
        ["Staff shortage", 500003],
    ])("sends only the code when %s is chosen", (label, cancelCode) => {
        const { onConfirm } = renderSheet();

        choose(label);
        fireEvent.click(confirmButton());

        expect(onConfirm).toHaveBeenCalledTimes(1);
        expect(onConfirm).toHaveBeenCalledWith({ cancelCode });
        expect(Object.keys(onConfirm.mock.calls[0][0])).toEqual(["cancelCode"]);
    });

    it("sends the code 500001 as {cancelCode: 500001} for Out of ingredients", () => {
        const { onConfirm } = renderSheet();

        choose("Out of ingredients");
        fireEvent.click(confirmButton());

        expect(onConfirm).toHaveBeenCalledWith({ cancelCode: 500001 });
    });

    it("asks for words of the staff member's own when Other is chosen, and keeps the confirm off until there are some", () => {
        renderSheet();

        choose("Other (type the reason)");

        expect(words()).toBeTruthy();
        expect(screen.getByLabelText("Reason")).toBe(words());
        expect(confirmButton().disabled).toBe(true);
    });

    it("counts words made only of blanks as none", () => {
        renderSheet();
        choose("Other (type the reason)");

        fireEvent.change(words(), { target: { value: "   \n  " } });

        expect(confirmButton().disabled).toBe(true);
    });

    it("sends the code and the trimmed words for Other", () => {
        const { onConfirm } = renderSheet();
        choose("Other (type the reason)");

        fireEvent.change(words(), { target: { value: "  Oven broke  " } });
        fireEvent.click(confirmButton());

        expect(onConfirm).toHaveBeenCalledTimes(1);
        expect(onConfirm).toHaveBeenCalledWith({ cancelCode: 500000, reason: "Oven broke" });
    });

    it("does not send the words typed under Other when another reason is chosen after", () => {
        const { onConfirm } = renderSheet();
        choose("Other (type the reason)");
        fireEvent.change(words(), { target: { value: "Oven broke" } });

        choose("Staff shortage");
        fireEvent.click(confirmButton());

        expect(onConfirm).toHaveBeenCalledWith({ cancelCode: 500003 });
    });

    it("keeps the words when Other is chosen again", () => {
        renderSheet();
        choose("Other (type the reason)");
        fireEvent.change(words(), { target: { value: "Oven broke" } });

        choose("Staff shortage");
        choose("Other (type the reason)");

        expect(words().value).toBe("Oven broke");
    });
});

describe("KeetaReasonSheet: the length of the words", () => {
    it("cannot be typed past 255 characters", () => {
        renderSheet();
        choose("Other (type the reason)");

        userEvent.type(words(), "a".repeat(256));

        expect(words().value).toHaveLength(255);
    });

    it("cuts words pasted past 255 characters, so the request never carries more", () => {
        const { onConfirm } = renderSheet();
        choose("Other (type the reason)");

        fireEvent.change(words(), { target: { value: "b".repeat(300) } });
        fireEvent.click(confirmButton());

        expect(words().value).toHaveLength(255);
        expect(onConfirm).toHaveBeenCalledWith({ cancelCode: 500000, reason: "b".repeat(255) });
    });
});

describe("KeetaReasonSheet: the refusal", () => {
    it("shows the error inside the sheet", () => {
        renderSheet({ error: "Keeta refused: Order status does not support this (code 2090006004)" });

        expect(screen.getByTestId("reason-sheet-error").textContent).toBe(
            "Keeta refused: Order status does not support this (code 2090006004)"
        );
        expect(screen.getByTestId("reason-sheet").contains(screen.getByTestId("reason-sheet-error"))).toBe(true);
    });

    it("shows no error when there is none", () => {
        renderSheet({ error: null });

        expect(screen.queryByTestId("reason-sheet-error")).toBeNull();
    });
});

describe("KeetaReasonSheet: while a call is running", () => {
    it("disables the confirm even with a valid choice", () => {
        const { rerenderWith } = renderSheet();
        choose("Staff shortage");
        expect(confirmButton().disabled).toBe(false);

        rerenderWith({ busy: true });

        expect(confirmButton().disabled).toBe(true);
    });

    it("sends nothing when the confirm is clicked while busy", () => {
        const { onConfirm, rerenderWith } = renderSheet();
        choose("Staff shortage");
        rerenderWith({ busy: true });

        fireEvent.click(confirmButton());

        expect(onConfirm).not.toHaveBeenCalled();
    });

    it("ignores a request to close", () => {
        const { onClose } = renderSheet({ busy: true });

        fireEvent.click(screen.getByLabelText("Close"));
        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

        expect(onClose).not.toHaveBeenCalled();
    });

    it("closes on request when no call is running", () => {
        const { onClose } = renderSheet();

        fireEvent.click(screen.getByLabelText("Close"));

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("disables the choices and the words", () => {
        const { rerenderWith } = renderSheet();
        choose("Other (type the reason)");

        rerenderWith({ busy: true });

        radios().forEach(radio => expect(radio.disabled).toBe(true));
        expect(words().disabled).toBe(true);
    });
});

describe("KeetaReasonSheet: opening it again", () => {
    it("forgets the choice and the words of the last opening", () => {
        const { rerenderWith } = renderSheet();
        choose("Other (type the reason)");
        fireEvent.change(words(), { target: { value: "Oven broke" } });

        rerenderWith({ open: false });
        rerenderWith({ open: true });

        radios().forEach(radio => expect(radio.checked).toBe(false));
        expect(confirmButton().disabled).toBe(true);
        choose("Other (type the reason)");
        expect(words().value).toBe("");
    });

    it("keeps the choice while it stays open through other changes", () => {
        const { rerenderWith } = renderSheet();
        choose("Staff shortage");

        rerenderWith({ error: "Keeta refused" });

        expect(asInput(screen.getByLabelText("Staff shortage")).checked).toBe(true);
    });
});
