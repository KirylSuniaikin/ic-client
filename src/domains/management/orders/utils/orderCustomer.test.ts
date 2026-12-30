import {describe, expect, it} from "@jest/globals";
import type { Order } from "../../../order/types";
import { NO_CUSTOMER_PHONE } from "../../../order/types";
import { customerInfoText } from "./orderCustomer";

function makeOrder(overrides: Partial<Order>): Order {
    return { order_type: "Keeta", customer_name: "Ahmed", phone_number: "97333000111", ...overrides } as Order;
}

describe("customerInfoText", () => {
    describe("a Keeta order", () => {
        it("shows the name and the phone when a real number is stored", () => {
            expect(customerInfoText(makeOrder({}))).toBe("Ahmed (97333000111)");
        });

        it("shows the phone alone when Keeta gave no name", () => {
            expect(customerInfoText(makeOrder({ customer_name: "  " }))).toBe("97333000111");
        });

        it("shows the name alone when the number is masked", () => {
            expect(customerInfoText(makeOrder({ phone_number: "9733****111" }))).toBe("Ahmed");
        });

        it("shows the name alone when no customer was linked", () => {
            expect(customerInfoText(makeOrder({ phone_number: NO_CUSTOMER_PHONE }))).toBe("Ahmed");
        });

        it("shows nothing when there is neither a name nor a real number", () => {
            expect(customerInfoText(makeOrder({ customer_name: "", phone_number: NO_CUSTOMER_PHONE }))).toBeNull();
        });
    });

    describe("other orders", () => {
        it("shows the name and the phone for a shop order", () => {
            expect(customerInfoText(makeOrder({ order_type: "Pick Up" }))).toBe("Ahmed (97333000111)");
        });

        it("shows nothing for Jahez", () => {
            expect(customerInfoText(makeOrder({ order_type: "Jahez" }))).toBeNull();
        });

        it("shows nothing for a Talabat order with no linked customer", () => {
            expect(customerInfoText(makeOrder({ order_type: "Talabat", phone_number: NO_CUSTOMER_PHONE }))).toBeNull();
        });
    });
});
