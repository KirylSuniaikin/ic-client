import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ReceiptCaptureFlow } from "./ReceiptCaptureFlow";
import { useReceiptCapture } from "../receiptAi/useReceiptCapture";
import { extractPurchaseInvoices } from "../../../../shared/api/management";
import { compressReceiptImage } from "../receiptAi/imageCompress";
import { ReceiptAiUnavailableError, ReceiptUnreadableError } from "../types";
import type { ExtractedInvoiceTO, PrefilledPurchase } from "../types";
import { setPhone } from "./testMedia";

jest.mock("../../../../shared/api/management");
jest.mock("../receiptAi/imageCompress");

// The photo flow now starts only inside a purchase report ("Add invoice"). This host wires the hook
// and the flow the same way and records where each exit leads: a prefill or a manual entry.
const editorProps: Array<Record<string, any>> = [];

function Host(): React.JSX.Element {
    const [opened, setOpened] = React.useState<Record<string, any> | null>(null);
    const capture = useReceiptCapture({
        onPrefill: (prefill) => { const p = { mode: "new", prefill }; editorProps.push(p); setOpened(p); },
        onManual: (photo) => {
            const p = { mode: "new", prefill: photo ? { invoices: [], photo } : undefined };
            editorProps.push(p);
            setOpened(p);
        },
    });
    const manual = (): void => { const p = { mode: "new", prefill: undefined }; editorProps.push(p); setOpened(p); };
    return (
        <>
            <button data-testid="add-invoice" onClick={capture.open}>Add invoice</button>
            {opened && <div data-testid="editor">{opened.mode}</div>}
            <ReceiptCaptureFlow capture={capture} onManualEntry={manual} />
        </>
    );
}

beforeAll(() => {
    (globalThis.URL as any).createObjectURL = () => "blob:test";
    (globalThis.URL as any).revokeObjectURL = () => undefined;
});

const compressed = new Blob(["small"], { type: "image/jpeg" });

const inv = (vendor: string, total: number): ExtractedInvoiceTO => ({
    vendorName: vendor, invoiceNumber: null, invoiceDate: "2026-07-01", currency: null, subtotal: null, vatAmount: null, total,
    lines: [{ name: `${vendor} item`, quantity: 1, unit: null, unitPrice: total, lineTotal: total }],
});

function lastEditor(): Record<string, any> {
    return editorProps[editorProps.length - 1];
}

async function startWithFile() {
    render(<Host />);
    fireEvent.click(await screen.findByTestId("add-invoice"));
    const file = new File(["raw"], "r.jpg", { type: "image/jpeg" });
    fireEvent.change(await screen.findByTestId("chooser-file-input"), { target: { files: [file] } });
}

describe("receipt photo flow (Add invoice)", () => {
    beforeEach(() => {
        editorProps.length = 0;
        jest.clearAllMocks();
        setPhone(true);
        jest.mocked(compressReceiptImage).mockResolvedValue(compressed);
    });

    it("Add invoice opens the chooser; manual entry adds a plain invoice", async () => {
        render(<Host />);
        fireEvent.click(await screen.findByTestId("add-invoice"));
        fireEvent.click(await screen.findByTestId("chooser-manual"));
        expect(await screen.findByTestId("editor")).toBeTruthy();
        expect(lastEditor().prefill).toBeUndefined();
        expect(lastEditor().mode).toBe("new");
    });

    it("one invoice goes straight to review with the compressed photo", async () => {
        jest.mocked(extractPurchaseInvoices).mockResolvedValue({ invoices: [inv("Acme", 5)] });
        await startWithFile();

        await screen.findByTestId("editor");
        const prefill = lastEditor().prefill as PrefilledPurchase;
        expect(prefill.invoices).toHaveLength(1);
        expect(prefill.photo).toBe(compressed);
        expect(extractPurchaseInvoices).toHaveBeenCalledWith(compressed, expect.any(AbortSignal));
    });

    it("several invoices: asks first, then saves them as N", async () => {
        jest.mocked(extractPurchaseInvoices).mockResolvedValue({ invoices: [inv("A", 5), inv("B", 7)] });
        await startWithFile();

        fireEvent.click(await screen.findByText("Save as 2 invoices"));
        await screen.findByTestId("editor");
        expect((lastEditor().prefill as PrefilledPurchase).invoices.map(i => i.vendorName)).toEqual(["A", "B"]);
    });

    it("several invoices: merge makes one invoice with every line under the first vendor", async () => {
        jest.mocked(extractPurchaseInvoices).mockResolvedValue({ invoices: [inv("A", 5), inv("B", 7)] });
        await startWithFile();

        fireEvent.click(await screen.findByText("It is one invoice, merge them"));
        await screen.findByTestId("editor");
        const { invoices, photo } = lastEditor().prefill as PrefilledPurchase;
        expect(invoices).toHaveLength(1);
        expect(invoices[0].vendorName).toBe("A");
        expect(invoices[0].lines.map(l => l.name)).toEqual(["A item", "B item"]);
        expect(photo).toBe(compressed);
    });

    it("422 shows the unreadable panel; manual entry opens the editor with the photo pinned", async () => {
        jest.mocked(extractPurchaseInvoices).mockRejectedValue(new ReceiptUnreadableError());
        await startWithFile();

        expect(await screen.findByText("Couldn't read this receipt")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Enter manually" }));
        await screen.findByTestId("editor");
        expect(lastEditor().prefill).toEqual({ invoices: [], photo: compressed });
    });

    it("503 then Try again re-sends the SAME blob without re-compressing or re-picking", async () => {
        jest.mocked(extractPurchaseInvoices)
            .mockRejectedValueOnce(new ReceiptAiUnavailableError())
            .mockResolvedValueOnce({ invoices: [inv("Acme", 5)] });
        await startWithFile();

        fireEvent.click(await screen.findByText("Try again"));
        await screen.findByTestId("editor");

        expect(compressReceiptImage).toHaveBeenCalledTimes(1);
        const calls = jest.mocked(extractPurchaseInvoices).mock.calls;
        expect(calls).toHaveLength(2);
        expect(calls[0][0]).toBe(calls[1][0]);
        expect(calls[1][0]).toBe(compressed);
    });

    it("cancel aborts the in-flight request and returns to the chooser", async () => {
        let signal: AbortSignal | undefined;
        jest.mocked(extractPurchaseInvoices).mockImplementation((_b, s) => {
            signal = s;
            return new Promise(() => undefined);
        });
        await startWithFile();

        fireEvent.click(await screen.findByTestId("reading-cancel"));
        expect(signal?.aborted).toBe(true);
        expect(await screen.findByTestId("add-purchase-chooser")).toBeTruthy();
        expect(screen.queryByTestId("editor")).toBeNull();
    });

    it("a non-image is refused with a readable message and nothing is sent", async () => {
        const { NotAnImageError } = jest.requireActual("../receiptAi/imageCompress") as typeof import("../receiptAi/imageCompress");
        jest.mocked(compressReceiptImage).mockRejectedValue(new NotAnImageError());
        await startWithFile();

        expect((await screen.findByTestId("chooser-message")).textContent).toMatch(/not a photo/);
        expect(extractPurchaseInvoices).not.toHaveBeenCalled();
    });
});
