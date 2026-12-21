import * as React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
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

    it("reads 'Total X BD' by default and just 'X BD' with hideLabel", () => {
        const { container, rerender } = render(<TableTotal amount={2762.49} />);
        expect(container.textContent).toBe("Total2762.490 BD");

        rerender(<TableTotal amount={2762.49} hideLabel />);
        expect(container.textContent).toBe("2762.490 BD");
        expect(screen.queryByText("Total")).toBeNull();
    });
});

describe("TableFilterBar with a multi-pick filter", () => {
    const PERSON: TableFilter = {
        key: "person",
        label: "Person",
        multiple: true,
        values: [],
        options: [{ value: "ali", label: "Ali" }, { value: "sara", label: "Sara" }, { value: "omar", label: "Omar" }],
    };

    it("ticks options in a menu that stays open, and All clears them", async () => {
        const onMultiFilterChange = jest.fn<void, [string, string[]]>();
        mountBar({ filters: [{ ...PERSON, values: ["ali"] }], onMultiFilterChange });

        fireEvent.click(screen.getByRole("button", { name: "Person: Ali" }));
        fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: "Sara" }));
        expect(onMultiFilterChange).toHaveBeenLastCalledWith("person", ["ali", "sara"]);
        expect(screen.getByRole("menu")).toBeTruthy();
        expect(screen.getByRole("menuitemcheckbox", { name: "Ali" }).getAttribute("aria-checked")).toBe("true");

        fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Ali" }));
        expect(onMultiFilterChange).toHaveBeenLastCalledWith("person", []);

        fireEvent.click(screen.getByRole("menuitem", { name: "All" }));
        expect(onMultiFilterChange).toHaveBeenLastCalledWith("person", []);
    });

    it("reads \"Person · 2\" on its pill for several picks", () => {
        mountBar({ filters: [{ ...PERSON, values: ["ali", "omar"] }] });

        expect(screen.getByRole("button", { name: "Person: Ali, Omar" }).textContent).toBe("Person · 2");
        expect(screen.getByRole("button", { name: "Clear" })).toBeTruthy();
    });
});

describe("TableFilterBar on a phone", () => {
    beforeEach(() => {
        Object.defineProperty(window, "matchMedia", {
            writable: true,
            configurable: true,
            value: (query: string) => ({
                matches: true, media: query, onchange: null,
                addListener: (): void => {}, removeListener: (): void => {},
                addEventListener: (): void => {}, removeEventListener: (): void => {},
                dispatchEvent: (): boolean => false,
            }),
        });
    });
    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    it("shows one chip per pick of a multi filter, each dropping only itself", () => {
        const onMultiFilterChange = jest.fn<void, [string, string[]]>();
        mountBar({
            filters: [{ key: "person", label: "Person", multiple: true, values: ["ali", "sara"], options: [
                { value: "ali", label: "Ali" }, { value: "sara", label: "Sara" },
            ] }],
            onMultiFilterChange,
        });

        expect(screen.getByRole("button", { name: "Filter & sort · 1" })).toBeTruthy();
        fireEvent.click(within(screen.getByRole("button", { name: "Sara" })).getByTestId("CancelIcon"));
        expect(onMultiFilterChange).toHaveBeenCalledWith("person", ["ali"]);
        expect(screen.getByRole("button", { name: "Clear all" })).toBeTruthy();
    });

    it("ticks several options in the sheet", async () => {
        const onMultiFilterChange = jest.fn<void, [string, string[]]>();
        mountBar({
            filters: [{ key: "person", label: "Person", multiple: true, values: ["ali"], options: [
                { value: "ali", label: "Ali" }, { value: "sara", label: "Sara" },
            ] }],
            onMultiFilterChange,
        });

        fireEvent.click(screen.getByRole("button", { name: "Filter & sort · 1" }));
        fireEvent.click(await screen.findByRole("button", { name: "Person: Ali" }));
        fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "Sara" }));
        expect(onMultiFilterChange).toHaveBeenLastCalledWith("person", ["ali", "sara"]);
        fireEvent.click(screen.getByRole("menuitemcheckbox", { name: "All" }));
        expect(onMultiFilterChange).toHaveBeenLastCalledWith("person", []);
        fireEvent.click(screen.getByRole("button", { name: "Done" }));
        expect(screen.getByRole("button", { name: "Person: Ali" })).toBeTruthy();
    });

    it("picks a single filter and the sort from lists, not dropdowns", async () => {
        const onFilterChange = jest.fn<void, [string, string | null]>();
        const onSort = jest.fn<void, [string]>();
        mountBar({
            filters: [{ key: "vendor", label: "Vendor", value: null, options: [
                { value: "gulf", label: "Gulf Dairy" }, { value: "mill", label: "Mill Co" },
            ] }],
            onFilterChange,
            sort: { value: "new", choices: [{ value: "new", label: "Newest" }, { value: "old", label: "Oldest" }], onChange: onSort },
        });

        fireEvent.click(screen.getByRole("button", { name: "Filter & sort" }));
        expect(screen.queryByRole("combobox")).toBeNull();
        fireEvent.click(await screen.findByRole("button", { name: "Vendor: All" }));
        fireEvent.click(screen.getByRole("menuitemradio", { name: "Mill Co" }));
        expect(onFilterChange).toHaveBeenLastCalledWith("vendor", "mill");
        fireEvent.click(screen.getByRole("button", { name: "Sort by: Newest" }));
        fireEvent.click(screen.getByRole("menuitemradio", { name: "Oldest" }));
        expect(onSort).toHaveBeenLastCalledWith("old");
    });

    it("keeps the count on the Filter & sort row", () => {
        mountBar({});
        const button = screen.getByRole("button", { name: "Filter & sort" });
        expect(button.parentElement?.contains(screen.getByTestId("table-filter-count"))).toBe(true);
    });
});
