import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, jest } from "@jest/globals";
import { TableFilterBar, TableTotal } from "./TableFilterBar";
import type { TableFilter } from "./TableFilterBar";

const VENDOR: TableFilter = {
    key: "vendor",
    label: "Vendor",
    value: null,
    options: [{ value: "gulf", label: "Gulf Dairy" }, { value: "mill", label: "Mill Co" }],
};

function mountBar(overrides: Partial<React.ComponentProps<typeof TableFilterBar>> = {}) {
    const props: React.ComponentProps<typeof TableFilterBar> = {
        search: "",
        onSearchChange: jest.fn(),
        searchPlaceholder: "Search product",
        filters: [VENDOR],
        onFilterChange: jest.fn(),
        shown: 6,
        total: 87,
        onClear: jest.fn(),
        ...overrides,
    };
    render(<TableFilterBar {...props} />);
    return props;
}

describe("TableFilterBar on a PC", () => {
    it("shows an unused filter as an add pill, the count, and no Clear", () => {
        mountBar();

        expect(screen.getByRole("button", { name: "Filter by Vendor" }).textContent).toBe("+ Vendor");
        expect(screen.getByTestId("table-filter-count").textContent).toBe("6 of 87");
        expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
    });

    it("reports a picked option, and All turns the filter off", async () => {
        const handlers = mountBar();

        fireEvent.click(screen.getByRole("button", { name: "Filter by Vendor" }));
        fireEvent.click(await screen.findByRole("menuitem", { name: "Mill Co" }));
        expect(handlers.onFilterChange).toHaveBeenCalledWith("vendor", "mill");

        fireEvent.click(screen.getByRole("button", { name: "Filter by Vendor" }));
        fireEvent.click(await screen.findByRole("menuitem", { name: "All" }));
        expect(handlers.onFilterChange).toHaveBeenLastCalledWith("vendor", null);
    });

    it("names the chosen option on its pill and offers Clear", () => {
        const handlers = mountBar({ filters: [{ ...VENDOR, value: "gulf" }] });

        expect(screen.getByRole("button", { name: "Vendor: Gulf Dairy" })).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Clear" }));
        expect(handlers.onClear).toHaveBeenCalled();
    });

    it("offers Clear for a search alone", () => {
        mountBar({ search: "moz" });

        expect(screen.getByRole("button", { name: "Clear" })).toBeTruthy();
    });
});

describe("TableTotal", () => {
    it("prints the amount to three places, pressable when it opens something", () => {
        const onClick = jest.fn();
        render(<TableTotal amount={1284.6} onClick={onClick} ariaLabel="Open history" />);

        expect(screen.getByTestId("table-total").textContent).toBe("1284.600 BD");
        fireEvent.click(screen.getByRole("button", { name: "Open history" }));
        expect(onClick).toHaveBeenCalled();
    });
});
