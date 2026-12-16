import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, jest } from "@jest/globals";
import { DoughUsageTable } from "./DoughUsageTable";
import type { DoughUsageTO } from "../types";

// The real grid needs browser APIs jsdom lacks; its column headers are all these tests read.
jest.mock("@mui/x-data-grid", () => ({
    DataGrid: ({ columns }: { columns: Array<{ headerName?: string }> }) => (
        <div>{columns.map(c => <span key={c.headerName}>{c.headerName}</span>)}</div>
    ),
}));

function open(rows: DoughUsageTO[]): void {
    render(<DoughUsageTable rows={rows} />);
    fireEvent.click(screen.getByRole("button", { name: "Expand Dough Usage" }));
}

describe("DoughUsageTable", () => {
    it("leaves out days no dough was used", () => {
        open([
            { doughType: "M Dough", history: [{ date: "2026-12-06", quantity: 0 }, { date: "2026-12-07", quantity: 4 }] },
            { doughType: "L Dough", history: [{ date: "2026-12-06", quantity: 0 }, { date: "2026-12-07", quantity: 0 }] },
        ]);

        expect(screen.getByText("Monday (07.12)")).toBeTruthy();
        expect(screen.queryByText("Sunday (06.12)")).toBeNull();
    });

    it("says so instead of a table of dashes when no day has any", () => {
        open([{ doughType: "M Dough", history: [{ date: "2026-12-06", quantity: 0 }] }]);

        expect(screen.getByTestId("dough-usage-empty")).toBeTruthy();
        expect(screen.queryByText("Sunday (06.12)")).toBeNull();
    });
});
