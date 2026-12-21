import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { WriteOffReportEntriesTO } from "../types";

jest.mock("../../../../shared/api/management");

import {
    fetchWriteOffMonths,
    fetchWriteOffPicker,
    fetchWriteOffReportEntries,
} from "../../../../shared/api/management";
import { WriteOffsScreen } from "./WriteOffsScreen";

const mockFetchPicker = jest.mocked(fetchWriteOffPicker);
const mockFetchMonths = jest.mocked(fetchWriteOffMonths);
const mockFetchReport = jest.mocked(fetchWriteOffReportEntries);

const branch: IBranch = {
    id: "branch-uuid", externalId: "ext-1", branchNo: 1, branchName: "Main", locale: "en",
    latitude: null, longitude: null,
};

function makeReport(): WriteOffReportEntriesTO {
    return {
        reportId: 11, month: "2026-12", from: "2026-12-01", to: "2026-12-31", showMoney: false,
        entries: [], entryCosts: {}, page: 0, size: 50, totalElements: 0, hasMore: false,
        totalCost: null, uncostedLines: 0, inputerOptions: [], reasonOptions: [],
    };
}

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

beforeEach(() => {
    jest.clearAllMocks();
    mockFetchPicker.mockResolvedValue({ items: [], reasons: [] });
    mockFetchMonths.mockResolvedValue({ months: ["2026-12", "2026-10"] });
    mockFetchReport.mockResolvedValue(makeReport());
});

describe("WriteOffsScreen initialMonth", () => {
    it("opens straight on the given month's report", async () => {
        render(<WriteOffsScreen open onClose={jest.fn<void, []>()} branch={branch} role={StaffRoles.COOK} initialMonth="2026-10" />);

        await screen.findByTestId("write-off-report");
        await waitFor(() =>
            expect(mockFetchReport).toHaveBeenCalledWith("branch-uuid", "2026-10", expect.anything()),
        );
    });

    it("stays on the months list without the prop", async () => {
        render(<WriteOffsScreen open onClose={jest.fn<void, []>()} branch={branch} role={StaffRoles.COOK} />);

        await screen.findByTestId("write-off-month-2026-12");
        expect(screen.queryByTestId("write-off-report")).toBeNull();
        expect(mockFetchReport).not.toHaveBeenCalled();
    });

    it("does nothing while the screen is closed", async () => {
        render(<WriteOffsScreen open={false} onClose={jest.fn<void, []>()} branch={branch} role={StaffRoles.COOK} initialMonth="2026-10" />);

        expect(screen.queryByTestId("write-off-report")).toBeNull();
        expect(mockFetchReport).not.toHaveBeenCalled();
    });
});
