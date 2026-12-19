import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { PurchasePopup } from "./PurchasePopup";
import { extractPurchaseInvoices, getReports, getUser } from "../../../../shared/api/management";
import { compressReceiptImage } from "../receiptAi/imageCompress";
import { ReceiptAiUnavailableError, ReceiptUnreadableError } from "../types";
import type { ExtractedInvoiceTO, PrefilledPurchase } from "../types";
import type { IBranch } from "../../inventory/types";
import { setPhone } from "./testMedia";

jest.mock("../../../../shared/api/management");
jest.mock("../receiptAi/imageCompress");

// The editor has its own suites; here it only records what it was opened with.
const editorProps: Array<Record<string, any>> = [];
jest.mock("./PurchaseTablePopup", () => ({
    PurchaseTablePopup: (props: Record<string, any>) => {
        editorProps.push(props);
        return <div data-testid="editor">{props.mode}</div>;
    },
}));

beforeAll(() => {
    (globalThis.URL as any).createObjectURL = () => "blob:test";
    (globalThis.URL as any).revokeObjectURL = () => undefined;
});

const branch: IBranch = { id: "b", externalId: "e", branchNo: 1, branchName: "Main", locale: "en", latitude: null, longitude: null };
const compressed = new Blob(["small"], { type: "image/jpeg" });

const inv = (vendor: string, total: number): ExtractedInvoiceTO => ({
    vendorName: vendor, invoiceNumber: null, invoiceDate: "2026-07-01", currency: null, subtotal: null, vatAmount: null, total,
    lines: [{ name: `${vendor} item`, quantity: 1, unit: null, unitPrice: total, lineTotal: total }],
});

function lastEditor(): Record<string, any> {
    return editorProps[editorProps.length - 1];
}

async function startWithFile() {
    render(<PurchasePopup open onClose={jest.fn()} adminId={1} branch={branch} />);
    fireEvent.click(await screen.findByTestId("add-purchase"));
    const file = new File(["raw"], "r.jpg", { type: "image/jpeg" });
    fireEvent.change(await screen.findByTestId("chooser-file-input"), { target: { files: [file] } });
}

describe("PurchasePopup receipt flow", () => {
    beforeEach(() => {
        editorProps.length = 0;
        jest.clearAllMocks();
        setPhone(true);
        jest.mocked(getReports).mockResolvedValue([] as any);
        jest.mocked(getUser).mockResolvedValue({ id: 1, userName: "admin" });
        jest.mocked(compressReceiptImage).mockResolvedValue(compressed);
    });

    it("the Add button opens the chooser; manual entry opens the plain editor", async () => {
        render(<PurchasePopup open onClose={jest.fn()} adminId={1} branch={branch} />);
        fireEvent.click(await screen.findByTestId("add-purchase"));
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
