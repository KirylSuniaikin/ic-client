import {jest, describe, it, expect} from "@jest/globals";
import React from "react";
import {render, screen, within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {VendorSpendTable} from "./VendorSpendTable";
import {fetchSpendHistory, fetchVendorSpend} from "../../../../shared/api/management";
import {SpendHistoryTO, VendorSpendTO} from "../types";

jest.mock("../../../../shared/api/management");

const data: VendorSpendTO = {
    month: "2026-11",
    vendors: [
        {vendorName: "Gulf Dairy", spent: 120.5},
        {vendorName: "Mill Co", spent: 40},
        {vendorName: null, spent: 5},
    ],
};

const history: SpendHistoryTO = {
    months: ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]
        .map((month, i) => ({month, spent: i * 10})),
    products: [],
};

describe("VendorSpendTable", () => {
    it("lists each vendor's spend this month with a total", async () => {
        jest.mocked(fetchVendorSpend).mockResolvedValue(data);
        render(<VendorSpendTable branchIds="b1,b2"/>);

        const table = await screen.findByTestId("vendor-spend-table");
        expect(within(table).getByText("Gulf Dairy")).toBeTruthy();
        expect(within(table).getByText("No vendor")).toBeTruthy();
        expect(within(table).getByText("165.500")).toBeTruthy();
        expect(within(table).getByText("Spent in Nov 2026 (BD)")).toBeTruthy();
        expect(fetchVendorSpend).toHaveBeenCalledWith("b1,b2");
    });

    it("opens the vendor's monthly history for every branch when its amount is pressed", async () => {
        jest.mocked(fetchVendorSpend).mockResolvedValue(data);
        jest.mocked(fetchSpendHistory).mockResolvedValue(history);
        render(<VendorSpendTable branchIds="b1,b2"/>);

        await userEvent.click(await screen.findByRole("button", {name: "Show monthly spend of Gulf Dairy"}));

        expect(fetchSpendHistory).toHaveBeenCalledWith("b1,b2", "Gulf Dairy", "");
    });

    it("gives the vendor-less row no history button, since history cannot filter to it", async () => {
        jest.mocked(fetchVendorSpend).mockResolvedValue(data);
        render(<VendorSpendTable branchIds="b1"/>);

        await screen.findByTestId("vendor-spend-table");
        expect(screen.getAllByRole("button", {name: /Show monthly spend of/})).toHaveLength(2);
    });

    it("says so when nothing was bought this month", async () => {
        jest.mocked(fetchVendorSpend).mockResolvedValue({month: "2026-11", vendors: []});
        render(<VendorSpendTable branchIds="b1"/>);

        expect(await screen.findByText("No purchases recorded in Nov 2026.")).toBeTruthy();
    });
});
