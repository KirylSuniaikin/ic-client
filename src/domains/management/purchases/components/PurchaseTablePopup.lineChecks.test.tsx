import { jest, describe, it, expect, beforeEach, beforeAll, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { PurchaseTablePopup } from "./PurchaseTablePopup";
import {
    createPurchaseReport,
    editPurchaseReport,
    fetchProducts,
    fetchPurchaseInvoiceDuplicates,
    fetchVendors,
    getPurchaseReport,
    getUser,
    saveLineAliases,
    uploadPurchaseInvoiceImage,
} from "../../../../shared/api/management";
import { StaffRoles } from "../../../auth/types";
import type { IBranch, ProductTO } from "../../inventory/types";
import type { ExtractedInvoiceTO } from "../types";
import { setPhone } from "./testMedia";

jest.mock("../../../../shared/api/management");
const mockUseAuth = jest.fn<{ role: StaffRoles | null }, []>();
jest.mock("../../../auth/context/AuthProvider", () => ({ useAuth: () => mockUseAuth() }));

let uuid = 0;
beforeAll(() => {
    Object.defineProperty(globalThis, "crypto", { value: { randomUUID: () => `uuid-${++uuid}` }, configurable: true });
    // Untyped library globals: jsdom has no object URLs.
    Object.assign(globalThis.URL, { createObjectURL: () => "blob:test", revokeObjectURL: () => undefined });
});

const branch: IBranch = { id: "branch-uuid", externalId: "e", branchNo: 1, branchName: "Main", locale: "en", latitude: null, longitude: null };
const base = { isInventory: true, isPurchasable: true, isBundle: false, topVendor: null };
const mozzarella: ProductTO = { ...base, id: 1, name: "Mozzarella", targetPrice: 2.8, price: 2.8, unit: "GRAMS" };
const parsley: ProductTO = { ...base, id: 2, name: "Dried parsley", targetPrice: 0.5, price: 0.5, unit: "GRAMS" };
const oliveOil: ProductTO = { ...base, id: 3, name: "Olive oil", targetPrice: 3, price: 3, unit: "ML" };
const gloves: ProductTO = { ...base, id: 4, name: "Vinyl gloves", targetPrice: 0.02, price: null, unit: "PIECES" };
const photo = new Blob(["photo"], { type: "image/jpeg" });

const saved = {
    report: { id: 7, title: "t", finalPrice: 10, createdAt: "", unpaidCount: 1, unpaidAmount: 10 },
    invoices: [{ clientRef: "uuid-1", invoiceId: 55 }],
};

/** Al Jazira: mozzarella a little over target, parsley at twelve times it, olive oil on target. */
const alJazira: ExtractedInvoiceTO = {
    vendorName: "Al Jazira", matchedVendorName: "Al Jazira", invoiceNumber: "1", invoiceDate: "2026-12-29",
    currency: null, subtotal: null, vatAmount: null, total: 49.5,
    lines: [
        { name: "MOZZARELLA", quantity: 10, unit: "KG", unitPrice: 2.85, lineTotal: 28.5, matchedProductId: 1, matchSource: "alias" },
        { name: "DRIED PARSLEY", quantity: 1, unit: "KG", unitPrice: 6, lineTotal: 6, matchedProductId: 2, matchSource: "alias" },
        { name: "OLIVE OIL", quantity: 5, unit: "LTR", unitPrice: 3, lineTotal: 15, matchedProductId: 3, matchSource: "alias" },
    ],
};

const glovesInvoice: ExtractedInvoiceTO = {
    vendorName: "Al Jazira", matchedVendorName: "Al Jazira", invoiceNumber: "2", invoiceDate: "2026-12-29",
    currency: null, subtotal: null, vatAmount: null, total: 5.098,
    lines: [{
        name: "BLACK POWDER FREE VINYL GLOVES-S/M/L", quantity: 3, unit: "PKT", unitPrice: 1.699, lineTotal: 5.098,
        lineTotalBeforeVat: 4.635, printedQuantity: 3, packSize: null, packSizeMissing: true,
        matchedProductId: 4, matchSource: "alias",
    }],
};

function renderScanned(invoices: ExtractedInvoiceTO[]) {
    const onClose = jest.fn();
    render(<PurchaseTablePopup open mode="new" userId={1} branch={branch} onClose={onClose} prefill={{ invoices, photo }} />);
    return { onClose };
}

const warningRows = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>("tr[data-warning='true']"));
const sheet = (): HTMLElement => screen.getByTestId("confirm-lines-sheet");

describe("PurchaseTablePopup: yellow lines and the confirmation before saving", () => {
    beforeEach(() => {
        uuid = 0;
        jest.clearAllMocks();
        setPhone(false);
        mockUseAuth.mockReturnValue({ role: StaffRoles.OWNER });
        jest.mocked(fetchProducts).mockResolvedValue([mozzarella, parsley, oliveOil, gloves]);
        jest.mocked(fetchVendors).mockResolvedValue([{ id: 1, vendorName: "Al Jazira" }, { id: 2, vendorName: "Spice Souq" }]);
        jest.mocked(getUser).mockResolvedValue({ id: 1, userName: "admin" });
        jest.mocked(createPurchaseReport).mockResolvedValue(saved);
        jest.mocked(editPurchaseReport).mockResolvedValue(saved);
        jest.mocked(uploadPurchaseInvoiceImage).mockResolvedValue({ invoiceId: 55, contentType: "image/jpeg", sizeBytes: 5 });
        jest.mocked(fetchPurchaseInvoiceDuplicates).mockResolvedValue([]);
        jest.mocked(saveLineAliases).mockResolvedValue(undefined);
    });

    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    it("marks only the line far from its target yellow after a scan", async () => {
        renderScanned([alJazira]);
        await screen.findByTestId("ai-banner");

        expect(warningRows()).toHaveLength(1);
        expect(within(warningRows()[0]).getByTestId("price-pill").textContent).toBe("12× target");
    });

    it.each([["a PC", false], ["a phone", true]])("asks before saving on %s and saves nothing until confirmed", async (_, phone) => {
        setPhone(phone);
        renderScanned([alJazira]);
        await screen.findByTestId("ai-banner");

        fireEvent.click(screen.getByText("Save"));

        expect(await screen.findByText("Check 1 line before saving")).toBeTruthy();
        expect(within(sheet()).getAllByTestId("confirm-line").map(l => l.textContent))
            .toEqual(["Dried parsley · 1 kg6.000 / kg, target 0.500"]);
        expect(createPurchaseReport).not.toHaveBeenCalled();
    });

    it("goes back to the table without saving", async () => {
        renderScanned([alJazira]);
        await screen.findByTestId("ai-banner");
        fireEvent.click(screen.getByText("Save"));

        fireEvent.click(await screen.findByRole("button", { name: "Back to the table" }));

        await waitFor(() => expect(screen.queryByTestId("confirm-lines-sheet")).toBeNull());
        expect(createPurchaseReport).not.toHaveBeenCalled();
    });

    it("saves once the numbers are confirmed", async () => {
        const { onClose } = renderScanned([alJazira]);
        await screen.findByTestId("ai-banner");
        fireEvent.click(screen.getByText("Save"));

        fireEvent.click(await screen.findByRole("button", { name: "Numbers are correct, save" }));

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(createPurchaseReport).toHaveBeenCalledTimes(1);
    });

    it("saves straight away when no line is yellow", async () => {
        const normal = { ...alJazira, lines: [alJazira.lines[0], alJazira.lines[2]] };
        const { onClose } = renderScanned([normal]);
        await screen.findByTestId("ai-banner");

        fireEvent.click(screen.getByText("Save"));

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(screen.queryByTestId("confirm-lines-sheet")).toBeNull();
    });

    it("checks a line typed by hand as soon as its numbers are entered", async () => {
        render(<PurchaseTablePopup open mode="new" userId={1} branch={branch} onClose={jest.fn()} />);
        const productInput = await screen.findByPlaceholderText("Select Product");
        fireEvent.change(productInput, { target: { value: "Dried" } });
        fireEvent.click(await screen.findByRole("option", { name: "Dried parsley" }));
        const [qty, total] = screen.getAllByPlaceholderText("0.000");
        fireEvent.change(qty, { target: { value: "24" } });
        fireEvent.blur(qty);

        fireEvent.change(total, { target: { value: "3" } });
        fireEvent.blur(total);

        await waitFor(() => expect(screen.getByTestId("price-pill").textContent).toBe("75% below target"));
        expect(warningRows()).toHaveLength(1);
    });

    it("lists the packets with no size, sends the amount before VAT, and remembers the size once it is typed", async () => {
        const { onClose } = renderScanned([glovesInvoice]);
        await screen.findByTestId("ai-banner");
        expect(screen.getByTestId("pack-pill").textContent).toBe("Pack size not on the invoice");

        const qty = screen.getByDisplayValue("3.000");
        fireEvent.change(qty, { target: { value: "300" } });
        fireEvent.blur(qty);
        await waitFor(() => expect(screen.getByTestId("pack-pill").textContent).toBe("3 pkt × 100"));
        fireEvent.click(screen.getByText("Save"));

        // 5.098 / 300 = 0.017 against a 0.020 target is still 15% off, so it is asked about.
        fireEvent.click(await screen.findByRole("button", { name: "Numbers are correct, save" }));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(jest.mocked(createPurchaseReport).mock.calls[0][0].invoices[0].products)
            .toEqual([{ id: 4, quantity: 300, price: 0.017, finalPrice: 5.098, finalPriceBeforeVat: 4.635 }]);
        expect(saveLineAliases).toHaveBeenCalledWith([{
            vendorName: "Al Jazira", printedName: "BLACK POWDER FREE VINYL GLOVES-S/M/L", productId: 4,
            packUnit: "PKT", packSize: 100,
        }]);
    });

    it("drops the amount before VAT when the total is retyped", async () => {
        const { onClose } = renderScanned([glovesInvoice]);
        await screen.findByTestId("ai-banner");

        const total = screen.getByDisplayValue("5.098");
        fireEvent.change(total, { target: { value: "6" } });
        fireEvent.blur(total);
        fireEvent.click(screen.getByText("Save"));
        fireEvent.click(await screen.findByRole("button", { name: "Numbers are correct, save" }));

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(jest.mocked(createPurchaseReport).mock.calls[0][0].invoices[0].products)
            .toEqual([{ id: 4, quantity: 3, price: 2, finalPrice: 6 }]);
    });
});

describe("PurchaseTablePopup: a saved report", () => {
    /** Al Jazira bought parsley at 12× target on the 29th with four other lines; Spice Souq sold it on target on the 21st. */
    async function openReport() {
        jest.mocked(getPurchaseReport).mockResolvedValue({
            id: 7, title: "dec-26-bh-admin", finalPrice: 100, userId: 1, purchaseDate: "2026-12-01",
            invoices: [
                {
                    id: 1, invoiceDate: "2026-12-29", vendorName: "Al Jazira", paid: true, finalPrice: 49.5, hasImage: false,
                    products: [
                        { product: mozzarella, quantity: 10, finalPrice: 28, price: 2.8, finalPriceBeforeVat: 25.455 },
                        { product: parsley, quantity: 1, finalPrice: 6, price: 6 },
                        { product: oliveOil, quantity: 5, finalPrice: 15, price: 3 },
                    ],
                },
                {
                    id: 2, invoiceDate: "2026-12-21", vendorName: "Spice Souq", paid: true, finalPrice: 4, hasImage: false,
                    products: [
                        { product: parsley, quantity: 2, finalPrice: 1, price: 0.5 },
                        { product: oliveOil, quantity: 1, finalPrice: 3, price: 3 },
                    ],
                },
                {
                    id: 3, invoiceDate: "2026-12-11", vendorName: "Spice Souq", paid: true, finalPrice: 3, hasImage: false,
                    products: [{ product: oliveOil, quantity: 1, finalPrice: 3, price: 3 }],
                },
            ],
        });
        const onClose = jest.fn();
        render(<PurchaseTablePopup open mode="edit" purchaseId={7} userId={1} branch={branch} onClose={onClose} />);
        await screen.findByTestId("invoice-group-inv-0");
        return { onClose };
    }

    const search = (text: string): void => {
        fireEvent.change(screen.getByRole("textbox", { name: "Search product or vendor" }), { target: { value: text } });
    };
    const lineRows = (invoiceId: string): HTMLElement[] =>
        Array.from(document.querySelectorAll<HTMLElement>(`tr[data-invoice='${invoiceId}']`))
            .filter(tr => within(tr).queryByTestId("unit-price-cell") !== null);
    const hitRows = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>("tr[data-search-hit='true']"));

    beforeEach(() => {
        uuid = 0;
        jest.clearAllMocks();
        setPhone(false);
        mockUseAuth.mockReturnValue({ role: StaffRoles.OWNER });
        jest.mocked(fetchProducts).mockResolvedValue([mozzarella, parsley, oliveOil, gloves]);
        jest.mocked(fetchVendors).mockResolvedValue([{ id: 1, vendorName: "Al Jazira" }, { id: 2, vendorName: "Spice Souq" }]);
        jest.mocked(getUser).mockResolvedValue({ id: 1, userName: "admin" });
        jest.mocked(editPurchaseReport).mockResolvedValue(saved);
    });

    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    it("does not ask again about a yellow line that was saved before and left untouched", async () => {
        const { onClose } = await openReport();
        fireEvent.click(within(screen.getByTestId("invoice-group-inv-2")).getByRole("checkbox", { name: "invoice paid" }));

        fireEvent.click(screen.getByText("Save"));

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(screen.queryByTestId("confirm-lines-sheet")).toBeNull();
        // The stored amount before VAT goes back with the line, or the wholesale re-save would lose it.
        const products = jest.mocked(editPurchaseReport).mock.calls[0][0].invoices
            .find(i => i.clientRef === "inv-0")?.products;
        expect(products?.[0]).toEqual({ id: 1, quantity: 10, price: 2.8, finalPrice: 28, finalPriceBeforeVat: 25.455 });
        expect(products?.[1]).toEqual({ id: 2, quantity: 1, price: 6, finalPrice: 6 });
    });

    it("asks about a saved line once its numbers are changed to something off the norm", async () => {
        await openReport();
        fireEvent.click(screen.getByTestId("toggle-invoice-inv-2"));
        const total = within(lineRows("inv-2")[0]).getByDisplayValue("3.000");
        fireEvent.change(total, { target: { value: "9" } });
        fireEvent.blur(total);

        fireEvent.click(screen.getByText("Save"));

        expect(await screen.findByText("Check 1 line before saving")).toBeTruthy();
        expect(within(screen.getByTestId("confirm-lines-sheet")).getByTestId("confirm-line").textContent)
            .toBe("Olive oil · 1 L9.000 / L, target 3.000");
        expect(editPurchaseReport).not.toHaveBeenCalled();
    });

    it("shows only the found lines of each invoice, in blue, with a row for the rest", async () => {
        await openReport();

        search("parsley");

        await waitFor(() => expect(hitRows()).toHaveLength(2));
        expect(lineRows("inv-0")).toHaveLength(1);
        expect(lineRows("inv-1")).toHaveLength(1);
        expect(screen.getByTestId("show-other-lines-inv-0").textContent).toBe("Show 2 other lines");
        expect(screen.getByTestId("show-other-lines-inv-1").textContent).toBe("Show 1 other line");
        // The invoice with no parsley is hidden, and the total is still the whole report's.
        expect(screen.queryByTestId("invoice-group-inv-2")).toBeNull();
        expect(screen.getByTestId("table-total").textContent).toBe("56.000 BD");
    });

    it("brings back one invoice's other lines on tap and folds them away when the search changes", async () => {
        await openReport();
        search("parsley");
        await waitFor(() => expect(hitRows()).toHaveLength(2));

        fireEvent.click(screen.getByTestId("show-other-lines-inv-0"));

        expect(lineRows("inv-0")).toHaveLength(3);
        expect(lineRows("inv-1")).toHaveLength(1);
        expect(hitRows()).toHaveLength(2);
        expect(screen.queryByTestId("show-other-lines-inv-0")).toBeNull();

        search("parsle");
        await waitFor(() => expect(lineRows("inv-0")).toHaveLength(1));
    });

    it("shows the whole invoice, with nothing in blue, when the vendor is what matched", async () => {
        await openReport();

        search("souq");

        await waitFor(() => expect(screen.queryByTestId("invoice-group-inv-0")).toBeNull());
        expect(hitRows()).toHaveLength(0);
        expect(screen.queryByTestId("show-other-lines-inv-1")).toBeNull();
        fireEvent.click(screen.getByTestId("toggle-invoice-inv-1"));
        expect(lineRows("inv-1")).toHaveLength(2);
    });

    it("keeps a found line editable and saves every line of the report", async () => {
        const { onClose } = await openReport();
        search("parsley");
        await waitFor(() => expect(hitRows()).toHaveLength(2));

        const total = within(lineRows("inv-1")[0]).getByDisplayValue("1.000");
        fireEvent.change(total, { target: { value: "1.05" } });
        fireEvent.blur(total);
        await waitFor(() => expect(within(lineRows("inv-1")[0]).getByTestId("unit-price-cell").textContent).toBe("0.525"));
        fireEvent.click(screen.getByText("Save"));

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        const sent = jest.mocked(editPurchaseReport).mock.calls[0][0].invoices;
        expect(sent.map(i => i.products.length)).toEqual([3, 2, 1]);
        expect(sent[1].products[0]).toEqual({ id: 2, quantity: 2, price: 0.525, finalPrice: 1.05 });
    });

    it("shows a line added during a search instead of hiding it with the others", async () => {
        await openReport();
        search("parsley");
        await waitFor(() => expect(hitRows()).toHaveLength(2));

        fireEvent.click(within(screen.getByTestId("invoice-group-inv-1")).getByRole("button", { name: "add product" }));

        await waitFor(() => expect(lineRows("inv-1")).toHaveLength(3));
    });

    it("clears the search back to the full invoices", async () => {
        await openReport();
        search("parsley");
        await waitFor(() => expect(hitRows()).toHaveLength(2));

        search("");

        await waitFor(() => expect(screen.getByTestId("invoice-group-inv-2")).toBeTruthy());
        expect(hitRows()).toHaveLength(0);
        expect(lineRows("inv-0")).toHaveLength(3);
    });
});
