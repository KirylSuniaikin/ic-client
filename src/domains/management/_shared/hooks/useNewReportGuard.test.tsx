import { jest, describe, it, expect, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useNewReportGuard } from "./useNewReportGuard";
import { AddButton, AddFab } from "../components/AddFab";
import { ConfirmNewReportSheet } from "../components/ConfirmNewReportSheet";
import { currentReportMonth, isReportOfMonth } from "../utils/reportMonth";

type Report = { id: number; title: string };

const MONTH = currentReportMonth();
const THIS_MONTH = `${MONTH.titlePrefix}bh-al-hidd`;
const OLD = "jan-20-bh-al-hidd";

// MUI's useMediaQuery reads matchMedia; jsdom has none, which reads as a PC.
function setWidth(width: number): void {
    if (width >= 600) {
        Reflect.deleteProperty(window, "matchMedia");
        return;
    }
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches: query.includes("max-width"),
            media: query,
            onchange: null,
            addListener: (): void => {},
            removeListener: (): void => {},
            addEventListener: (): void => {},
            removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

function Harness({ reports, onCreate, loading = false }: { reports: Report[]; onCreate: () => void; loading?: boolean }): React.JSX.Element {
    const guard = useNewReportGuard({
        reports,
        loading,
        isCurrentMonth: r => isReportOfMonth(r.title, MONTH),
        monthLabel: MONTH.label,
        getTitle: r => r.title,
        reportTypeLabel: "purchase",
        onCreate,
    });
    return (
        <>
            <AddButton ariaLabel="Add report" onClick={guard.requestCreate} />
            <AddFab ariaLabel="Add report" onClick={guard.requestCreate} />
            <ConfirmNewReportSheet {...guard.sheetProps} />
        </>
    );
}

describe.each([375, 1280])("useNewReportGuard at %i px", width => {
    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    it("creates straight away when there is no report this month", () => {
        setWidth(width);
        const onCreate = jest.fn<void, []>();
        render(<Harness reports={[{ id: 1, title: OLD }]} onCreate={onCreate} />);

        const add = screen.getByRole("button", { name: "Add report" });
        // the floating "+" on a phone, the top-bar button on a PC
        expect(add.classList.contains("MuiFab-root")).toBe(width < 600);
        fireEvent.click(add);

        expect(onCreate).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("confirm-new-report")).toBeNull();
    });

    it("asks first when this month already has a report, naming it", () => {
        setWidth(width);
        const onCreate = jest.fn<void, []>();
        render(<Harness reports={[{ id: 2, title: THIS_MONTH }]} onCreate={onCreate} />);

        fireEvent.click(screen.getByRole("button", { name: "Add report" }));

        expect(onCreate).not.toHaveBeenCalled();
        expect(screen.getByText("Create another report?")).toBeTruthy();
        expect(screen.getByText(
            `There is already a purchase report for ${MONTH.label}: ${THIS_MONTH}. Create a new one anyway?`,
        )).toBeTruthy();
    });

    it("does nothing on Cancel", async () => {
        setWidth(width);
        const onCreate = jest.fn<void, []>();
        render(<Harness reports={[{ id: 2, title: THIS_MONTH }]} onCreate={onCreate} />);

        fireEvent.click(screen.getByRole("button", { name: "Add report" }));
        fireEvent.click(screen.getByTestId("confirm-new-report-cancel"));

        await waitFor(() => expect(screen.queryByText("Create another report?")).toBeNull());
        expect(onCreate).not.toHaveBeenCalled();
    });

    it("creates on Create new report", async () => {
        setWidth(width);
        const onCreate = jest.fn<void, []>();
        render(<Harness reports={[{ id: 2, title: THIS_MONTH }]} onCreate={onCreate} />);

        fireEvent.click(screen.getByRole("button", { name: "Add report" }));
        fireEvent.click(screen.getByRole("button", { name: "Create new report" }));

        expect(onCreate).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(screen.queryByText("Create another report?")).toBeNull());
    });
});

describe("useNewReportGuard while the list is loading", () => {
    const current: Report[] = [{ id: 2, title: THIS_MONTH }];

    it("waits for the list and then asks", () => {
        const onCreate = jest.fn<void, []>();
        const { rerender } = render(<Harness loading reports={[]} onCreate={onCreate} />);
        fireEvent.click(screen.getByRole("button", { name: "Add report" }));
        expect(onCreate).not.toHaveBeenCalled();

        rerender(<Harness reports={current} onCreate={onCreate} />);
        expect(screen.getByText("Create another report?")).toBeTruthy();
        expect(onCreate).not.toHaveBeenCalled();
    });

    it("waits for the list and then creates once when this month has none", () => {
        const onCreate = jest.fn<void, []>();
        const { rerender } = render(<Harness loading reports={current} onCreate={onCreate} />);
        fireEvent.click(screen.getByRole("button", { name: "Add report" }));

        rerender(<Harness reports={[]} onCreate={onCreate} />);
        expect(onCreate).toHaveBeenCalledTimes(1);
        expect(screen.queryByText("Create another report?")).toBeNull();
    });
});
