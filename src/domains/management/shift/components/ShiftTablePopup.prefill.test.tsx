import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import dayjs from "dayjs";
import { render, screen, waitFor, within } from "@testing-library/react";

jest.mock("../../../../shared/api/management");

import { getMyShiftReport, getShiftReport, getStaffByBranch } from "../../../../shared/api/management";
import { ShiftTablePopup } from "./ShiftTablePopup";
import type { IBranch } from "../../inventory/types";
import type { MyShiftReportTO, ShiftEntryTO, ShiftReportTO } from "../types";

const BRANCH: IBranch = {
    id: "11111111-2222-3333-4444-555555555555", externalId: "ext-1", branchNo: 1, branchName: "Adliya",
    locale: "adl", latitude: null, longitude: null,
};
const TODAY = dayjs().format("YYYY-MM-DD");

function entry(id: number, staffId: number, shiftDate: string): ShiftEntryTO {
    return { id, shiftDate, startTime: "10:00:00", endTime: "18:00:00", totalHours: 8, staffId, staffUsername: `user${staffId}` };
}

const dateInputs = (): HTMLInputElement[] =>
    Array.from(screen.getByRole("table", { name: "shift entries" }).querySelectorAll<HTMLInputElement>('input[type="date"]'));

const bodyRows = (): HTMLTableRowElement[] =>
    dateInputs().map(input => {
        const row = input.closest("tr");
        if (!row) throw new Error("date input outside a row");
        return row;
    });

beforeEach(() => {
    jest.resetAllMocks();
    // jsdom has no layout; the popup scrolls a freshly added row into view.
    Element.prototype.scrollIntoView = jest.fn();
    jest.mocked(getStaffByBranch).mockResolvedValue([
        { id: 31, username: "riley.cook", role: "COOK" },
        { id: 5, username: "mo.manager", role: "MANAGER" },
    ]);
});

describe("ShiftTablePopup prefillRow", () => {
    it("prepends today's row for the cook above the loaded rows (ownScope)", async () => {
        const mine: MyShiftReportTO = {
            id: 7, title: "dec-26-bh-adliya", branchNo: 1, myTotalHours: 8, current: true,
            shifts: [entry(11, 31, "2026-12-01")],
        };
        jest.mocked(getMyShiftReport).mockResolvedValue(mine);

        render(<ShiftTablePopup open mode="edit" shiftReportId={7} branch={BRANCH}
            ownScope={{ staffId: 31, username: "riley.cook" }} prefillRow={{ staffId: 31 }} onClose={jest.fn()} />);

        await waitFor(() => expect(dateInputs()).toHaveLength(2));
        expect(dateInputs().map(i => i.value)).toEqual([TODAY, "2026-12-01"]);
        expect(within(bodyRows()[0]).getByText("riley.cook")).toBeTruthy();
    });

    it("prepends a row for the manager when editing an existing report", async () => {
        const resp: ShiftReportTO = {
            id: 7, title: "dec-26-bh-adliya", totalHours: 8, creationTimeStamp: "2026-12-01", branchNo: 1,
            shifts: [entry(1, 31, "2026-12-01")],
        };
        jest.mocked(getShiftReport).mockResolvedValue(resp);

        render(<ShiftTablePopup open mode="edit" shiftReportId={7} branch={BRANCH} prefillRow={{ staffId: 5 }} onClose={jest.fn()} />);

        await waitFor(() => expect(dateInputs()).toHaveLength(2));
        expect(dateInputs()[0].value).toBe(TODAY);
        expect(within(bodyRows()[0]).getByRole("combobox").textContent).toBe("mo.manager");
    });

    it("starts the single initial row on the prefilled person in new mode", async () => {
        render(<ShiftTablePopup open mode="new" branch={BRANCH} prefillRow={{ staffId: 5 }} onClose={jest.fn()} />);

        await waitFor(() => expect(dateInputs()).toHaveLength(1));
        expect(dateInputs()[0].value).toBe(TODAY);
        await waitFor(() => expect(within(bodyRows()[0]).getByRole("combobox").textContent).toBe("mo.manager"));
    });

    it("adds nothing without the prop", async () => {
        const resp: ShiftReportTO = {
            id: 7, title: "dec-26-bh-adliya", totalHours: 8, creationTimeStamp: "2026-12-01", branchNo: 1,
            shifts: [entry(1, 31, "2026-12-01")],
        };
        jest.mocked(getShiftReport).mockResolvedValue(resp);

        render(<ShiftTablePopup open mode="edit" shiftReportId={7} branch={BRANCH} onClose={jest.fn()} />);

        await waitFor(() => expect(dateInputs()).toHaveLength(1));
        expect(dateInputs()[0].value).toBe("2026-12-01");
    });
});
