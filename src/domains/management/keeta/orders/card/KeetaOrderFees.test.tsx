import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import "../../../../../shared/i18n";
import { KeetaApiError } from "../../types";
import { makeKeetaOrderState } from "../keetaOrderFixtures.testutil";
import type { KeetaOrderFeesTO } from "../types";

jest.mock("../../../../../shared/api/keetaOrders");

import { fetchKeetaOrder } from "../../../../../shared/api/keetaOrders";
import { KeetaOrderFees } from "./KeetaOrderFees";

const mockFetchKeetaOrder = jest.mocked(fetchKeetaOrder);

const FULL_FEES: KeetaOrderFeesTO = {
    productPrice: "9.480",
    discounts: "0.500",
    customerPaid: "9.980",
    merchantProductPrice: "9.480",
    commission: "1.422",
    activityFee: "0.250",
    payout: "7.808",
};

describe("KeetaOrderFees", () => {
    beforeEach(() => {
        mockFetchKeetaOrder.mockReset();
    });

    it("asks for the order by our order id and shows every fee row in BD", async () => {
        mockFetchKeetaOrder.mockResolvedValue(makeKeetaOrderState({ fees: FULL_FEES }));

        render(<KeetaOrderFees orderId={42}/>);

        expect(await screen.findByTestId("keeta-fees")).toBeTruthy();
        expect(mockFetchKeetaOrder).toHaveBeenCalledWith(42);
        expect(screen.getByText("Keeta fees")).toBeTruthy();
        expect(screen.getByTestId("keeta-fee-productPrice").textContent).toBe("Products: BD 9.480");
        expect(screen.getByTestId("keeta-fee-discounts").textContent).toBe("Discounts: BD 0.500");
        expect(screen.getByTestId("keeta-fee-customerPaid").textContent).toBe("Customer paid: BD 9.980");
        expect(screen.getByTestId("keeta-fee-commission").textContent).toBe("Keeta commission: BD 1.422");
        expect(screen.getByTestId("keeta-fee-activityFee").textContent).toBe("Activity fee: BD 0.250");
        expect(screen.getByTestId("keeta-fee-payout").textContent).toBe("Your payout: BD 7.808");
    });

    it("draws the same rows as label and amount pairs for the history info window", async () => {
        mockFetchKeetaOrder.mockResolvedValue(makeKeetaOrderState({ fees: { ...FULL_FEES, activityFee: null } }));

        render(<KeetaOrderFees orderId={42} layout="rows"/>);

        expect((await screen.findByTestId("keeta-fee-payout")).textContent).toBe("BD 7.808");
        expect(screen.getByTestId("keeta-fee-payout").previousElementSibling?.textContent).toBe("Your payout");
        expect(screen.getByText("Keeta fees")).toBeTruthy();
        expect(screen.queryByTestId("keeta-fee-activityFee")).toBeNull();
    });

    it("hides the rows Keeta sent no amount for", async () => {
        mockFetchKeetaOrder.mockResolvedValue(makeKeetaOrderState({
            fees: { ...FULL_FEES, discounts: null, activityFee: null },
        }));

        render(<KeetaOrderFees orderId={42}/>);

        expect(await screen.findByTestId("keeta-fee-payout")).toBeTruthy();
        expect(screen.queryByTestId("keeta-fee-discounts")).toBeNull();
        expect(screen.queryByTestId("keeta-fee-activityFee")).toBeNull();
        expect(screen.getByTestId("keeta-fee-commission")).toBeTruthy();
    });

    it("shows nothing for an order that is not an Open-API Keeta order (404)", async () => {
        mockFetchKeetaOrder.mockRejectedValue(new KeetaApiError("Not found", 404));

        const { container } = render(<KeetaOrderFees orderId={42}/>);

        await waitFor(() => expect(mockFetchKeetaOrder).toHaveBeenCalled());
        await waitFor(() => expect(container.innerHTML).toBe(""));
        expect(screen.queryByTestId("keeta-fees-failed")).toBeNull();
    });

    it("shows a muted line when the fees could not be loaded", async () => {
        mockFetchKeetaOrder.mockRejectedValue(new KeetaApiError("Server error", 500));

        render(<KeetaOrderFees orderId={42}/>);

        expect((await screen.findByTestId("keeta-fees-failed")).textContent).toBe("Keeta fees could not be loaded");
        expect(screen.queryByTestId("keeta-fees")).toBeNull();
    });
});
