import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import ChannelPerformanceCard from "./ChannelPerformanceCard";
import { useBusinessStats } from "../../hooks/useBusinessStats";
import type {
    BusinessStatsResponse, ChannelField, ChannelPerformanceMonth, ChannelPerformanceRow as ChannelRow
} from "../../types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts.
jest.mock("../../../../../shared/api/management");

import { getBusinessStats, patchChannelOverride } from "../../../../../shared/api/management";

// Counting stand-in for the real cell. It is memoized exactly like the real one, so it re-renders
// only when the card hands it a prop that changed identity — which is what these tests assert.
// Prefixed `mock*` so the hoisted jest.mock factory may close over it.
const mockCellRenderCounts: Record<string, number> = {};

jest.mock("./ChannelPerformanceRow", () => {
    const react: typeof React = require("react");
    type MockCellProps = {
        row: ChannelRow;
        field: ChannelField;
        onCommitCell: (row: ChannelRow, field: ChannelField, raw: string) => void;
    };
    return {
        // Only aligns the header and total figures with the cells; its value does not matter here.
        PILL_TEXT_INSET: "14px",
        ChannelCell: react.memo(function MockChannelCell({ row, field, onCommitCell }: MockCellProps) {
            const key = `${row.channelKey}|${field}`;
            mockCellRenderCounts[key] = (mockCellRenderCounts[key] ?? 0) + 1;
            return react.createElement(
                "td",
                null,
                react.createElement("button", { onClick: () => onCommitCell(row, field, "12") }, `edit ${key}`),
            );
        }),
    };
});

const mockGet = jest.mocked(getBusinessStats);
const mockPatch = jest.mocked(patchChannelOverride);

function channelRow(channelKey: string, id: number, version: number): ChannelRow {
    return {
        id, period: "2026-09", channelKey, channelLabel: channelKey,
        generatedOrders: 100, generatedGrossRevenue: 500,
        overrideOrders: null, overrideGrossRevenue: null, overrideAppFees: 20,
        effectiveOrders: 100, effectiveGrossRevenue: 500, effectiveAppFees: 20,
        appFeesEntered: true, netRevenue: 480, appCommissionPercent: 4,
        note: null, generatedAt: null, updatedAt: null, updatedByName: null, version,
    };
}

const rows: ChannelRow[] = [channelRow("talabat", 1, 3), channelRow("keeta", 2, 5), channelRow("pick up", 3, 1)];

// Fresh objects, as the server's JSON would be.
function serverMonth(monthRows: ChannelRow[]): ChannelPerformanceMonth {
    return JSON.parse(JSON.stringify({
        period: "2026-09", rows: monthRows, totalOrders: 300, totalGrossRevenue: 1500,
        totalAppFees: 52, totalNetRevenue: 1448, appFeesMissing: false,
    }));
}

const report: BusinessStatsResponse = {
    months: ["2026-09"],
    expensePivot: { months: ["2026-09"], blocks: [], unclassifiedCategoryCount: 0, unclassifiedTotal: 0 },
    revenue: [], inventoryCogs: [], channels: [serverMonth(rows)], profitAndLoss: [], kpi: [],
    costing: { componentsUsed: 0, componentsResolved: 0, coveragePercent: 100, warnings: [] },
    notices: [],
    writeOffs: { months: [], total: 0, uncostedLines: 0, importedLines: 0, topItems: [], byStaff: [] },
};

function Harness(): React.JSX.Element | null {
    const stats = useBusinessStats();
    if (stats.data === null) return null;
    return (
        <ChannelPerformanceCard
            months={stats.data.channels}
            saving={stats.channelSaving}
            errors={stats.channelErrors}
            onSaveCell={stats.saveChannelCell}
            onRevertRow={stats.revertChannelRow}
        />
    );
}

describe("ChannelPerformanceCard cell memoization", () => {
    beforeEach(() => {
        for (const key of Object.keys(mockCellRenderCounts)) delete mockCellRenderCounts[key];
        mockGet.mockResolvedValue(report);
    });

    it("re-renders only the edited cell's channel, both while it saves and when the server's month replaces the old one", async () => {
        let answer: (month: ChannelPerformanceMonth) => void = () => undefined;
        mockPatch.mockReturnValue(new Promise<ChannelPerformanceMonth>(resolve => {
            answer = resolve;
        }));
        render(<Harness/>);
        await screen.findByText("edit talabat|appFees");
        const others = ["keeta", "pick up"].flatMap(c => ["orders", "grossRevenue", "appFees"].map(f => `${c}|${f}`));
        for (const key of [...others, "talabat|orders", "talabat|grossRevenue", "talabat|appFees"]) {
            expect(mockCellRenderCounts[key]).toBe(1);
        }

        act(() => screen.getByText("edit talabat|appFees").click());
        await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(1));

        for (const key of others) expect(mockCellRenderCounts[key]).toBe(1);
        const whileSaving = mockCellRenderCounts["talabat|appFees"];
        expect(whileSaving).toBeGreaterThan(1);

        await act(async () => answer(serverMonth([
            { ...rows[0], overrideAppFees: 12, effectiveAppFees: 12, version: 4 }, rows[1], rows[2]])));

        expect(mockCellRenderCounts["talabat|appFees"]).toBeGreaterThan(whileSaving);
        for (const key of others) expect(mockCellRenderCounts[key]).toBe(1);
    });
});
