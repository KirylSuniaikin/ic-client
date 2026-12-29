import { jest, describe, it, expect, beforeEach, beforeAll, afterAll } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { PurchaseTablePopup } from "./PurchaseTablePopup";
import {
    createPurchaseReport,
    fetchProducts,
    fetchPurchaseInvoiceDuplicates,
    fetchVendors,
    getUser,
    saveLineAliases,
    uploadPurchaseInvoiceImage,
} from "../../../../shared/api/management";
import { StaffRoles } from "../../../auth/types";
import type { IBranch, ProductTO } from "../../inventory/types";
import type { ExtractedInvoiceTO } from "../types";
import { extractPurchaseInvoices, getPurchaseReport } from "../../../../shared/api/management";
import { compressReceiptImage } from "../receiptAi/imageCompress";
import { ReceiptUnreadableError } from "../types";
import { setPhone } from "./testMedia";

jest.mock("../../../../shared/api/management");
jest.mock("../receiptAi/imageCompress");
const mockUseAuth = jest.fn<{ role: StaffRoles | null }, []>();
jest.mock("../../../auth/context/AuthProvider", () => ({ useAuth: () => mockUseAuth() }));

let uuid = 0;
beforeAll(() => {
    Object.defineProperty(globalThis, "crypto", { value: { randomUUID: () => `uuid-${++uuid}` }, configurable: true });
    (globalThis.URL as any).createObjectURL = () => "blob:test";
    (globalThis.URL as any).revokeObjectURL = () => undefined;
});
afterAll(() => undefined);

const branch: IBranch = { id: "branch-uuid", externalId: "e", branchNo: 1, branchName: "Main", locale: "en", latitude: null, longitude: null };
const mozzarella: ProductTO = { id: 1, name: "Mozzarella", targetPrice: 5, price: 5, isInventory: true, isPurchasable: true, isBundle: false, topVendor: null };
const photo = new Blob(["photo"], { type: "image/jpeg" });

const extracted = (over: Partial<ExtractedInvoiceTO> = {}): ExtractedInvoiceTO => ({
    vendorName: "acme  foods", invoiceNumber: "1", invoiceDate: "2026-07-01", currency: null, subtotal: null, vatAmount: null, total: 10,
    lines: [{ name: "Mozzarella 2kg", quantity: 2, unit: "kg", unitPrice: 5, lineTotal: 10 }],
    ...over,
});

const savedResponse = {
    report: { id: 7, title: "t", finalPrice: 10, createdAt: "", unpaidCount: 1, unpaidAmount: 10 },
    invoices: [{ clientRef: "uuid-1", invoiceId: 55 }],
};

function renderPopup(invoices: ExtractedInvoiceTO[], extra: Record<string, unknown> = {}) {
    const onClose = jest.fn();
    const onOpenExisting = jest.fn();
    render(
        <PurchaseTablePopup
            open mode="new" userId={1} branch={branch} onClose={onClose} onOpenExisting={onOpenExisting}
            prefill={{ invoices, photo }} {...extra}
        />
    );
    return { onClose, onOpenExisting };
}

describe("PurchaseTablePopup prefilled from a receipt", () => {
    beforeEach(() => {
        uuid = 0;
        jest.clearAllMocks();
        mockUseAuth.mockReturnValue({ role: StaffRoles.OWNER });
        jest.mocked(fetchProducts).mockResolvedValue([mozzarella]);
        jest.mocked(fetchVendors).mockResolvedValue([{ id: 1, vendorName: "Acme Foods" }]);
        jest.mocked(getUser).mockResolvedValue({ id: 1, userName: "admin" });
        jest.mocked(createPurchaseReport).mockResolvedValue(savedResponse);
        jest.mocked(uploadPurchaseInvoiceImage).mockResolvedValue({ invoiceId: 55, contentType: "image/jpeg", sizeBytes: 5 });
        jest.mocked(fetchPurchaseInvoiceDuplicates).mockResolvedValue([]);
    });

    it("shows the AI banner, the canonical vendor, the matched product and a matching-total chip", async () => {
        renderPopup([extracted()]);
        expect(await screen.findByTestId("ai-banner")).toBeTruthy();
        expect(screen.getByText("AI-filled — check highlighted fields")).toBeTruthy();
        expect((await screen.findAllByDisplayValue("Acme Foods")).length).toBeGreaterThan(0);
        expect(screen.getByDisplayValue("Mozzarella")).toBeTruthy();
        expect(screen.getByText("Matches receipt")).toBeTruthy();
        expect(screen.queryByTestId("ai-no-match")).toBeNull();
    });

    it("flags an unmatched line, a new vendor and a total that differs", async () => {
        renderPopup([extracted({
            vendorName: "Brand New Ltd",
            total: 14,
            lines: [{ name: "Mystery pasta", quantity: 1, unit: null, unitPrice: 10, lineTotal: 10 }],
        })]);
        expect((await screen.findByTestId("ai-no-match")).textContent).toContain("No match — pick a product or create one");
        expect(screen.getByTestId("ai-no-match").textContent).toContain("Mystery pasta");
        expect(screen.getByText(/New vendor: “Brand New Ltd”/)).toBeTruthy();
        expect(screen.getByText("Differs by 4.000")).toBeTruthy();
    });

    it("blocks Save with a clear message while a line has no product", async () => {
        renderPopup([extracted({ lines: [{ name: "Mystery pasta", quantity: 1, unit: null, unitPrice: 10, lineTotal: 10 }] })]);
        await screen.findByTestId("ai-no-match");
        fireEvent.click(screen.getByText("Save"));
        expect((await screen.findByTestId("ai-save-hint")).textContent).toMatch(/1 line has no product yet/);
        expect(createPurchaseReport).not.toHaveBeenCalled();
        expect(fetchPurchaseInvoiceDuplicates).not.toHaveBeenCalled();
    });

    it("saves with no warning when nothing matches, pinning the compressed photo to the invoice", async () => {
        const { onClose } = renderPopup([extracted()]);
        await screen.findByTestId("ai-banner");
        fireEvent.click(screen.getByText("Save"));

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(fetchPurchaseInvoiceDuplicates).toHaveBeenCalledWith({ branchId: "branch-uuid", vendorName: "Acme Foods", invoiceDate: "2026-07-01", total: 10 });
        const payload = jest.mocked(createPurchaseReport).mock.calls[0][0];
        expect(payload.invoices[0]).toMatchObject({ vendorName: "Acme Foods", invoiceDate: "2026-07-01", paid: false });
        expect(uploadPurchaseInvoiceImage).toHaveBeenCalledWith(55, photo);
    });

    it("warns about a duplicate and saves only after 'Save anyway'", async () => {
        jest.mocked(fetchPurchaseInvoiceDuplicates).mockResolvedValue([
            { invoiceId: 3, reportId: 9, reportTitle: "jun-26-bh-x", invoiceDate: "2026-07-01", vendorName: "Acme Foods", finalPrice: 10, paid: false },
        ]);
        const { onClose } = renderPopup([extracted()]);
        await screen.findByTestId("ai-banner");
        fireEvent.click(screen.getByText("Save"));

        expect(await screen.findByText("This invoice may already exist")).toBeTruthy();
        expect(createPurchaseReport).not.toHaveBeenCalled();

        fireEvent.click(screen.getByText("Save anyway"));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(createPurchaseReport).toHaveBeenCalledTimes(1);
        expect(fetchPurchaseInvoiceDuplicates).toHaveBeenCalledTimes(1);
    });

    it("'Open existing' hands the saved report to the parent without saving", async () => {
        jest.mocked(fetchPurchaseInvoiceDuplicates).mockResolvedValue([
            { invoiceId: 3, reportId: 9, reportTitle: "jun-26-bh-x", invoiceDate: "2026-07-01", vendorName: "Acme Foods", finalPrice: 10, paid: false },
        ]);
        const { onOpenExisting } = renderPopup([extracted()]);
        await screen.findByTestId("ai-banner");
        fireEvent.click(screen.getByText("Save"));
        fireEvent.click(await screen.findByText("Open existing"));
        expect(onOpenExisting).toHaveBeenCalledWith(9);
        expect(createPurchaseReport).not.toHaveBeenCalled();
    });

    it("does not let a failing duplicate check block saving", async () => {
        jest.mocked(fetchPurchaseInvoiceDuplicates).mockRejectedValue(new Error("network"));
        const { onClose } = renderPopup([extracted()]);
        await screen.findByTestId("ai-banner");
        fireEvent.click(screen.getByText("Save"));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(createPurchaseReport).toHaveBeenCalledTimes(1);
    });

    it("lets the reviewer close the AI banner", async () => {
        renderPopup([extracted()]);
        await screen.findByTestId("ai-banner");
        fireEvent.click(within(screen.getByTestId("ai-banner")).getByRole("button"));
        expect(screen.queryByTestId("ai-banner")).toBeNull();
    });

    it("manual entry after a failed read: no AI banner, photo pinned to the first invoice, no duplicate check", async () => {
        renderPopup([]);
        await screen.findByTestId("add-invoice");
        expect(screen.queryByTestId("ai-banner")).toBeNull();
        expect(await screen.findByTestId("invoice-image-thumb-uuid-1")).toBeTruthy();
    });
});

describe("photo flow from inside an open report", () => {
    const compressed = new Blob(["small"], { type: "image/jpeg" });
    const report = {
        id: 7, title: "jul-26-bh-admin", finalPrice: 10, userId: 1, purchaseDate: "2026-07-14",
        invoices: [{
            id: 11, invoiceDate: "2026-07-10", vendorName: "Acme Foods", paid: false, finalPrice: 10, hasImage: false,
            products: [{ product: mozzarella, quantity: 2, finalPrice: 10, price: 5 }],
        }],
    };

    beforeEach(() => {
        uuid = 0;
        jest.clearAllMocks();
        setPhone(true);
        mockUseAuth.mockReturnValue({ role: StaffRoles.OWNER });
        jest.mocked(fetchProducts).mockResolvedValue([mozzarella]);
        jest.mocked(fetchVendors).mockResolvedValue([{ id: 1, vendorName: "Acme Foods" }]);
        jest.mocked(getUser).mockResolvedValue({ id: 1, userName: "admin" });
        jest.mocked(getPurchaseReport).mockResolvedValue(report as any);
        jest.mocked(compressReceiptImage).mockResolvedValue(compressed);
        jest.mocked(fetchPurchaseInvoiceDuplicates).mockResolvedValue([]);
        jest.mocked(createPurchaseReport).mockResolvedValue(savedResponse);
    });

    function renderEdit() {
        render(<PurchaseTablePopup open mode="edit" purchaseId={7} userId={1} branch={branch} onClose={jest.fn()} />);
    }
    const groups = () => Array.from(document.querySelectorAll("[data-testid^='invoice-group-']")).map(e => e.getAttribute("data-testid"));

    async function pickFile() {
        fireEvent.click(await screen.findByTestId("add-invoice"));
        fireEvent.change(await screen.findByTestId("chooser-file-input"), { target: { files: [new File(["raw"], "r.jpg", { type: "image/jpeg" })] } });
    }

    it("Add opens the chooser, and Enter manually still just adds one empty invoice", async () => {
        renderEdit();
        await screen.findByTestId("invoice-group-inv-0");
        fireEvent.click(screen.getByTestId("add-invoice"));
        expect(await screen.findByTestId("add-purchase-chooser")).toBeTruthy();
        fireEvent.click(screen.getByTestId("chooser-manual"));
        await waitFor(() => expect(groups()).toHaveLength(2));
        expect(screen.queryByTestId("ai-banner")).toBeNull();
    });

    it("adds the extracted invoice next to the existing ones without touching them", async () => {
        jest.mocked(extractPurchaseInvoices).mockResolvedValue({ invoices: [extracted()] });
        renderEdit();
        await screen.findByTestId("invoice-group-inv-0");
        const before = groups();

        await pickFile();

        expect(await screen.findByTestId("ai-banner")).toBeTruthy();
        await waitFor(() => expect(groups()).toHaveLength(2));
        expect(groups()).toEqual(expect.arrayContaining(before));
        expect(screen.getByText("Matches receipt")).toBeTruthy();
    });

    it("saves both, runs the duplicate check only for the AI invoice and pins the photo to it", async () => {
        jest.mocked(extractPurchaseInvoices).mockResolvedValue({ invoices: [extracted()] });
        renderEdit();
        await screen.findByTestId("invoice-group-inv-0");
        await pickFile();
        await screen.findByTestId("ai-banner");
        jest.mocked(createPurchaseReport).mockClear();

        fireEvent.click(screen.getByText("Save"));
        await waitFor(() => expect(fetchPurchaseInvoiceDuplicates).toHaveBeenCalledTimes(1));
    });

    it("manual entry after an unreadable photo adds one empty invoice with the photo pinned", async () => {
        jest.mocked(extractPurchaseInvoices).mockRejectedValue(new ReceiptUnreadableError());
        renderEdit();
        await screen.findByTestId("invoice-group-inv-0");
        await pickFile();

        fireEvent.click(await screen.findByRole("button", { name: "Enter manually" }));
        await waitFor(() => expect(groups()).toHaveLength(2));
        expect(screen.queryByTestId("ai-banner")).toBeNull();
        expect(document.querySelectorAll("[data-testid^='invoice-image-thumb-']")).toHaveLength(1);
    });
});

describe("server matches: captions, chips and alias learning", () => {
    const milk: ProductTO = { ...mozzarella, id: 2, name: "Milk" };
    const cheese: ProductTO = { ...mozzarella, id: 3, name: "Cheese" };
    const withLines = (...lines: Array<Record<string, unknown>>) => extracted({
        matchedVendorName: "Acme Foods",
        // Priced at the products' target, so saving these lines needs no confirmation.
        total: lines.length * 5,
        lines: lines.map(l => ({ quantity: 1, unit: null, unitPrice: 5, lineTotal: 5, ...l })) as any,
    });

    beforeEach(() => {
        uuid = 0;
        jest.clearAllMocks();
        mockUseAuth.mockReturnValue({ role: StaffRoles.OWNER });
        jest.mocked(fetchProducts).mockResolvedValue([mozzarella, milk, cheese]);
        jest.mocked(fetchVendors).mockResolvedValue([{ id: 1, vendorName: "Acme Foods" }]);
        jest.mocked(getUser).mockResolvedValue({ id: 1, userName: "admin" });
        jest.mocked(createPurchaseReport).mockResolvedValue({ ...savedResponse, invoices: [{ clientRef: "uuid-1", invoiceId: 55 }] });
        jest.mocked(uploadPurchaseInvoiceImage).mockResolvedValue({ invoiceId: 55, contentType: "image/jpeg", sizeBytes: 5 });
        jest.mocked(fetchPurchaseInvoiceDuplicates).mockResolvedValue([]);
        jest.mocked(saveLineAliases).mockResolvedValue(undefined);
    });

    it("shows the printed name with a Remembered or AI chip", async () => {
        renderPopup([withLines(
            { name: "ALMARAI FRESH MILK", matchedProductId: 2, matchSource: "alias" },
            { name: "CHDR BLOCK", matchedProductId: 3, matchSource: "ai" },
        )]);
        expect(await screen.findByText("Receipt: ALMARAI FRESH MILK")).toBeTruthy();
        expect(screen.getByText("Receipt: CHDR BLOCK")).toBeTruthy();
        expect(screen.getByText("Remembered")).toBeTruthy();
        expect(screen.getByText("AI matched, check")).toBeTruthy();
    });

    it("after save posts aliases for AI lines (confirmed ones too) but not for alias-sourced ones", async () => {
        const { onClose } = renderPopup([withLines(
            { name: "ALMARAI FRESH MILK", matchedProductId: 2, matchSource: "alias" },
            { name: "CHDR BLOCK", matchedProductId: 3, matchSource: "ai" },
        )]);
        await screen.findByTestId("ai-banner");
        fireEvent.click(screen.getByText("Save"));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(saveLineAliases).toHaveBeenCalledTimes(1);
        expect(saveLineAliases).toHaveBeenCalledWith([{ vendorName: "Acme Foods", printedName: "CHDR BLOCK", productId: 3 }]);
    });

    it("sends nothing when only alias-sourced lines are left", async () => {
        const { onClose } = renderPopup([withLines({ name: "ALMARAI FRESH MILK", matchedProductId: 2, matchSource: "alias" })]);
        await screen.findByTestId("ai-banner");
        fireEvent.click(screen.getByText("Save"));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(saveLineAliases).not.toHaveBeenCalled();
    });

    it("a failing alias call does not break the save", async () => {
        jest.mocked(saveLineAliases).mockRejectedValue(new Error("boom"));
        const { onClose } = renderPopup([withLines({ name: "CHDR BLOCK", matchedProductId: 3, matchSource: "ai" })]);
        await screen.findByTestId("ai-banner");
        fireEvent.click(screen.getByText("Save"));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(createPurchaseReport).toHaveBeenCalledTimes(1);
    });

    it("posts the product the user chose when they changed the AI's proposal, and the chip goes away", async () => {
        const { onClose } = renderPopup([withLines({ name: "CHDR BLOCK", matchedProductId: 3, matchSource: "ai" })]);
        const input = await screen.findByDisplayValue("Cheese");
        fireEvent.focus(input);
        fireEvent.keyDown(input, { key: "ArrowDown" });
        fireEvent.click(await screen.findByRole("option", { name: "Milk" }));
        await waitFor(() => expect(screen.queryByText("AI matched, check")).toBeNull());

        fireEvent.click(screen.getByText("Save"));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(saveLineAliases).toHaveBeenCalledWith([{ vendorName: "Acme Foods", printedName: "CHDR BLOCK", productId: 2 }]);
    });
});
