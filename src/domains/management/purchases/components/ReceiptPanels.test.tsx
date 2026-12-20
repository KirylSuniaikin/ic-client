import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { ReceiptFailedPanel } from "./ReceiptFailedPanel";
import { SeveralInvoicesStep } from "./SeveralInvoicesStep";
import { DuplicateInvoiceDialog } from "./DuplicateInvoiceDialog";
import type { ExtractedInvoiceTO } from "../types";

const handlers = () => ({ onRetake: jest.fn(), onRetry: jest.fn(), onChooseAnother: jest.fn(), onManual: jest.fn() });

describe("ReceiptFailedPanel", () => {
    it("unreadable: tips, the photo is kept, retake and manual", () => {
        const h = handlers();
        render(<ReceiptFailedPanel open kind="unreadable" {...h} />);
        expect(screen.getByText("Couldn't read this receipt")).toBeTruthy();
        expect(screen.getByText(/blurry or too dark/)).toBeTruthy();
        expect(screen.getByText(/photo is kept/)).toBeTruthy();
        expect(screen.queryByText("Try again")).toBeNull();
        fireEvent.click(screen.getByText("Retake photo"));
        fireEvent.click(screen.getByText("Enter manually"));
        expect(h.onRetake).toHaveBeenCalled();
        expect(h.onManual).toHaveBeenCalled();
    });

    it("unavailable: try again, choose another file, manual", () => {
        const h = handlers();
        render(<ReceiptFailedPanel open kind="unavailable" {...h} />);
        expect(screen.getByText("The AI service didn't respond")).toBeTruthy();
        fireEvent.click(screen.getByText("Try again"));
        fireEvent.click(screen.getByText("Choose another file"));
        fireEvent.click(screen.getByText("Enter manually"));
        expect(h.onRetry).toHaveBeenCalled();
        expect(h.onChooseAnother).toHaveBeenCalled();
        expect(h.onManual).toHaveBeenCalled();
        expect(screen.queryByText("Retake photo")).toBeNull();
    });
});

const inv = (vendor: string, total: number): ExtractedInvoiceTO => ({
    vendorName: vendor, invoiceNumber: "7", invoiceDate: "2026-07-01", currency: null, subtotal: null, vatAmount: null, total,
    lines: [{ name: "a", quantity: 1, unit: null, unitPrice: total, lineTotal: total }],
});

describe("SeveralInvoicesStep", () => {
    it("lists every invoice, all ticked, and saves them all", () => {
        const onSave = jest.fn();
        render(<SeveralInvoicesStep open invoices={[inv("A", 5), inv("B", 7), inv("C", 9)]} onSave={onSave} onMerge={jest.fn()} onClose={jest.fn()} />);
        expect(screen.getByText("We found 3 invoices on this photo")).toBeTruthy();
        fireEvent.click(screen.getByText("Save as 3 invoices"));
        expect(onSave).toHaveBeenCalledWith([0, 1, 2]);
    });

    it("lets the user untick one, and disables saving with none", () => {
        const onSave = jest.fn();
        render(<SeveralInvoicesStep open invoices={[inv("A", 5), inv("B", 7)]} onSave={onSave} onMerge={jest.fn()} onClose={jest.fn()} />);
        fireEvent.click(screen.getByTestId("found-invoice-0"));
        expect(screen.getByText("Save as 1 invoice")).toBeTruthy();
        fireEvent.click(screen.getByText("Save as 1 invoice"));
        expect(onSave).toHaveBeenCalledWith([1]);

        fireEvent.click(screen.getByTestId("found-invoice-1"));
        expect((screen.getByText("Save as 0 invoices").closest("button") as HTMLButtonElement).disabled).toBe(true);
    });

    it("merges on request", () => {
        const onMerge = jest.fn();
        render(<SeveralInvoicesStep open invoices={[inv("A", 5), inv("B", 7)]} onSave={jest.fn()} onMerge={onMerge} onClose={jest.fn()} />);
        fireEvent.click(screen.getByText("It is one invoice, merge them"));
        expect(onMerge).toHaveBeenCalledWith([0, 1]);
    });
});

describe("DuplicateInvoiceDialog", () => {
    const dup = { invoiceId: 3, reportId: 9, reportTitle: "jul-26-bh-x", invoiceDate: "2026-07-01", vendorName: "Acme", finalPrice: 12.5, paid: true };

    it("lists the saved match and offers open existing / save anyway", () => {
        const onOpenExisting = jest.fn();
        const onSaveAnyway = jest.fn();
        render(<DuplicateInvoiceDialog open duplicates={[dup]} onOpenExisting={onOpenExisting} onSaveAnyway={onSaveAnyway} onCancel={jest.fn()} />);
        expect(screen.getByText("This invoice may already exist")).toBeTruthy();
        expect(screen.getByText(/jul-26-bh-x/)).toBeTruthy();
        fireEvent.click(screen.getByText("Open existing"));
        expect(onOpenExisting).toHaveBeenCalledWith(9);
        fireEvent.click(screen.getByText("Save anyway"));
        expect(onSaveAnyway).toHaveBeenCalled();
    });
});
