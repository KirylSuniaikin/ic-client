import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

jest.mock("../../../../shared/api/management");

import { getMyShiftReport, getShiftReport, getStaffByBranch, saveMyShiftReport } from "../../../../shared/api/management";
import { ShiftTablePopup } from "./ShiftTablePopup";
import type { OwnShiftScope } from "./ShiftTablePopup";
import type { IBranch } from "../../inventory/types";
import type { MyShiftReportTO, ShiftEntryTO } from "../types";

const mockGetMine = jest.mocked(getMyShiftReport);
const mockSaveMine = jest.mocked(saveMyShiftReport);

const BRANCH: IBranch = {
    id: "11111111-2222-3333-4444-555555555555", externalId: "ext-1", branchNo: 1, branchName: "Adliya",
    locale: "adl", latitude: null, longitude: null,
};
const OWN: OwnShiftScope = { staffId: 31, username: "riley.cook" };

function entry(id: number, shiftDate: string): ShiftEntryTO {
    return { id, shiftDate, startTime: "10:00:00", endTime: "18:00:00", totalHours: 8, staffId: 31, staffUsername: "riley.cook" };
}

function mine(shifts: ShiftEntryTO[]): MyShiftReportTO {
    return { id: 7, title: "nov-26-bh-adliya", branchNo: 1, myTotalHours: 16, current: true, shifts };
}

function renderPopup(onSaved = jest.fn(), onClose = jest.fn()): void {
    render(<ShiftTablePopup open mode="edit" shiftReportId={7} branch={BRANCH} ownScope={OWN} onSaved={onSaved} onClose={onClose} />);
}

// Data rows only: the "No entries yet" placeholder row has no date input.
const bodyRows = (): HTMLTableRowElement[] =>
    Array.from(screen.getByRole("table", { name: "shift entries" }).querySelectorAll<HTMLTableRowElement>("tbody tr"))
        .filter(row => row.querySelector('input[type="date"]') !== null);

const findRows = (count: number): Promise<void> => waitFor(() => expect(bodyRows()).toHaveLength(count));

const lastPayload = (): Parameters<typeof saveMyShiftReport>[1] => {
    const calls = mockSaveMine.mock.calls;
    return calls[calls.length - 1][1];
};

beforeEach(() => {
    jest.resetAllMocks();
    // jsdom has no layout; the popup scrolls a freshly added row into view.
    Element.prototype.scrollIntoView = jest.fn();
    mockGetMine.mockResolvedValue(mine([entry(11, "2026-11-01"), entry(12, "2026-11-02")]));
});

describe("ShiftTablePopup own scope", () => {
    it("loads only the own report and never touches the staff list or the manager report", async () => {
        renderPopup();
        await findRows(2);

        expect(mockGetMine).toHaveBeenCalledWith(7);
        expect(jest.mocked(getStaffByBranch)).not.toHaveBeenCalled();
        expect(jest.mocked(getShiftReport)).not.toHaveBeenCalled();
    });

    it("shows the cook's name read-only instead of a staff selector", async () => {
        renderPopup();
        await findRows(2);

        expect(screen.queryByRole("combobox")).toBeNull();
        expect(screen.getAllByText("riley.cook")).toHaveLength(2);
    });

    it("sends the id of every kept row, omits the id of a new row and omits a deleted row", async () => {
        mockSaveMine.mockResolvedValue(mine([entry(11, "2026-11-01")]));
        renderPopup();
        await findRows(2);

        // Rows load newest first: [12 (Nov 2), 11 (Nov 1)]. Delete the first, add a new one.
        const deleteButtons = screen.getAllByTestId("DeleteOutlineRoundedIcon");
        fireEvent.click(deleteButtons[0]);
        fireEvent.click(screen.getByRole("button", { name: "Add shift" }));
        await findRows(2);
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        await waitFor(() => expect(mockSaveMine).toHaveBeenCalledTimes(1));
        const payload = lastPayload();
        expect(mockSaveMine.mock.calls[0][0]).toBe(7);
        expect(payload.shifts).toHaveLength(2);
        const kept = payload.shifts.find(s => s.id === 11);
        expect(kept).toBeDefined();
        expect(payload.shifts.some(s => s.id === 12)).toBe(false);
        const added = payload.shifts.find(s => s.id === undefined);
        expect(added).toBeDefined();
        expect(payload.shifts.every(s => s.staffId === 31)).toBe(true);
    });

    it("gives a row added in the UI the cook's own staff id", async () => {
        mockSaveMine.mockResolvedValue(mine([]));
        mockGetMine.mockResolvedValue(mine([]));
        renderPopup();
        await findRows(0);

        fireEvent.click(screen.getByRole("button", { name: "Add shift" }));
        await findRows(1);
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        await waitFor(() => expect(mockSaveMine).toHaveBeenCalled());
        expect(lastPayload().shifts).toEqual([expect.objectContaining({ staffId: 31 })]);
        expect("id" in lastPayload().shifts[0]).toBe(false);
    });

    it("adopts the ids the server returns, so a second save sends them", async () => {
        mockGetMine.mockResolvedValue(mine([]));
        mockSaveMine.mockResolvedValue(mine([entry(91, "2026-11-05")]));
        renderPopup();
        await findRows(0);
        fireEvent.click(screen.getByRole("button", { name: "Add shift" }));
        await findRows(1);

        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(mockSaveMine).toHaveBeenCalledTimes(1));
        await waitFor(() => expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(false));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        await waitFor(() => expect(mockSaveMine).toHaveBeenCalledTimes(2));
        expect(mockSaveMine.mock.calls[1][1].shifts).toEqual([expect.objectContaining({ id: 91 })]);
    });

    it("reports the saved report to the list with the cook's own total and closes", async () => {
        mockSaveMine.mockResolvedValue(mine([entry(11, "2026-11-01")]));
        const onSaved = jest.fn();
        const onClose = jest.fn();
        renderPopup(onSaved, onClose);
        await findRows(2);

        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(onSaved).toHaveBeenCalledWith({ id: 7, title: "nov-26-bh-adliya", branchNo: 1, totalHours: 16 });
    });

    it("shows the error and stays open when the save fails", async () => {
        mockSaveMine.mockRejectedValue(new Error("Response: 404"));
        const onClose = jest.fn();
        renderPopup(jest.fn(), onClose);
        await findRows(2);

        fireEvent.click(screen.getByRole("button", { name: "Save" }));

        expect(await screen.findByText("Response: 404")).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
    });
});
