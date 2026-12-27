import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "../../../../../shared/i18n";

import type { ItemSize } from "../../types";
import { emptyOptionDraft } from "../../utils/modifierOptionDraft";
import type { OptionPriceDraft, OptionPriceErrors } from "../../utils/modifierOptionDraft";
import { OptionPriceFields } from "./OptionPriceFields";

const NO_ERRORS: OptionPriceErrors = { price: null, keetaPrice: null };

interface Props {
    prices?: OptionPriceDraft[];
    errors?: OptionPriceErrors[];
    attempted?: boolean;
    disabled?: boolean;
    sizeNeededText?: string;
}

function renderFields({ prices = emptyOptionDraft("PER_SIZE").prices, errors, attempted = false, disabled = false, sizeNeededText }: Props = {}) {
    const onChange = jest.fn<void, [ItemSize, "price" | "keetaPrice", string]>();
    const onOffered = jest.fn<void, [ItemSize, boolean]>();
    render(
        <OptionPriceFields
            prices={prices}
            errors={errors ?? prices.map(() => NO_ERRORS)}
            attempted={attempted}
            disabled={disabled}
            sizeNeededText={sizeNeededText}
            onChange={onChange}
            onOffered={onOffered}
        />
    );
    return { onChange, onOffered };
}

function input(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

describe("OptionPriceFields", () => {
    it("shows one price row, labelled Price, with no Offered switch, for ONE_PRICE", () => {
        renderFields({ prices: emptyOptionDraft("ONE_PRICE").prices });

        expect(input("menu-modifier-option-price-single")).toBeTruthy();
        expect(input("menu-modifier-option-keeta-single")).toBeTruthy();
        expect(screen.getByLabelText("Our price, Price")).toBeTruthy();
        expect(screen.queryByTestId("menu-modifier-option-offered-S")).toBeNull();
        expect(screen.queryByText("Offered")).toBeNull();
    });

    it("shows S, M and L with an Offered switch each for PER_SIZE", () => {
        renderFields();

        for (const size of ["S", "M", "L"]) {
            expect(input(`menu-modifier-option-price-${size}`)).toBeTruthy();
            expect(input(`menu-modifier-option-keeta-${size}`)).toBeTruthy();
            expect(input(`menu-modifier-option-offered-${size}`).checked).toBe(true);
        }
    });

    it("reports typing and the Offered switch with the size they belong to", () => {
        const { onChange, onOffered } = renderFields();

        fireEvent.change(input("menu-modifier-option-price-M"), { target: { value: "0.4" } });
        fireEvent.change(input("menu-modifier-option-keeta-L"), { target: { value: "0.55" } });
        fireEvent.click(input("menu-modifier-option-offered-S"));

        expect(onChange).toHaveBeenCalledWith("M", "price", "0.4");
        expect(onChange).toHaveBeenCalledWith("L", "keetaPrice", "0.55");
        expect(onOffered).toHaveBeenCalledWith("S", false);
    });

    it("reports a single price with the null size", () => {
        const { onChange } = renderFields({ prices: emptyOptionDraft("ONE_PRICE").prices });

        fireEvent.change(input("menu-modifier-option-price-single"), { target: { value: "1" } });

        expect(onChange).toHaveBeenCalledWith(null, "price", "1");
    });

    it("shows a malformed figure as typed and a missing one only after the first Save", () => {
        const errors: OptionPriceErrors[] = [{ price: "required", keetaPrice: "tooManyDecimals" }, NO_ERRORS, NO_ERRORS];
        renderFields({ errors, attempted: false });
        expect(screen.queryByText("Required.")).toBeNull();
        expect(screen.getByText("Use at most 2 decimals.")).toBeTruthy();
    });

    it("shows a missing figure once Save was pressed", () => {
        renderFields({ errors: [{ price: "required", keetaPrice: null }, NO_ERRORS, NO_ERRORS], attempted: true });

        expect(screen.getByText("Required.")).toBeTruthy();
    });

    it("shows the no-size-offered text under the grid", () => {
        renderFields({ sizeNeededText: "Offer at least one size." });

        expect(screen.getByTestId("menu-modifier-option-size-needed").textContent).toBe("Offer at least one size.");
    });

    it("disables every field", () => {
        renderFields({ disabled: true });

        expect(input("menu-modifier-option-price-S").disabled).toBe(true);
        expect(input("menu-modifier-option-keeta-M").disabled).toBe(true);
        expect(input("menu-modifier-option-offered-L").disabled).toBe(true);
    });
});
