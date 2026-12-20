import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { fetchMyWriteOffSummary } from "../../../../shared/api/management";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import SpoilageCard from "./SpoilageCard";

jest.mock("../../../../shared/api/management");

type ScreenProps = { open: boolean; initialMonth?: string | null; branch: IBranch; role: StaffRoles | null };
jest.mock("../../writeoffs/components/WriteOffsScreen", () => ({
    WriteOffsScreen: (props: ScreenProps): JSX.Element | null =>
        props.open ? <div data-testid="stub-writeoffs" data-month={props.initialMonth ?? ""} data-role={props.role ?? ""} /> : null,
}));

const mockSummary = jest.mocked(fetchMyWriteOffSummary);

const BRANCH: IBranch = {
    id: "b1", externalId: "e1", branchNo: 1, branchName: "Adliya", locale: "adl", latitude: null, longitude: null,
};

function renderCard(): void {
    render(<SpoilageCard branch={BRANCH} role={StaffRoles.COOK} />);
}

beforeEach(() => {
    mockSummary.mockReset();
});

describe("SpoilageCard", () => {
    it("shows a skeleton while loading", () => {
        mockSummary.mockReturnValue(new Promise(() => {}));

        renderCard();

        expect(screen.getByTestId("spoilage-card-skeleton")).toBeTruthy();
    });

    it("prints the month, the BD amount with three decimals and the count", async () => {
        mockSummary.mockResolvedValue({ month: "2026-12", entryCount: 7, totalCost: 4.35, uncostedLines: 0 });

        renderCard();

        expect(await screen.findByText("Spoilage · December")).toBeTruthy();
        expect(screen.getByText("4.350 BD")).toBeTruthy();
        expect(screen.getByText("7 write-offs under your name")).toBeTruthy();
        expect(screen.queryByText(/no cost yet/)).toBeNull();
    });

    it("uses the singular for one write-off", async () => {
        mockSummary.mockResolvedValue({ month: "2026-12", entryCount: 1, totalCost: 1, uncostedLines: 0 });

        renderCard();

        expect(await screen.findByText("1 write-off under your name")).toBeTruthy();
    });

    it("says there are none at zero", async () => {
        mockSummary.mockResolvedValue({ month: "2026-12", entryCount: 0, totalCost: 0, uncostedLines: 0 });

        renderCard();

        expect(await screen.findByText("No write-offs this month")).toBeTruthy();
        expect(screen.getByText("0.000 BD")).toBeTruthy();
    });

    it("never understates silently: uncosted entries get a caption", async () => {
        mockSummary.mockResolvedValue({ month: "2026-12", entryCount: 3, totalCost: 2, uncostedLines: 2 });

        renderCard();

        expect(await screen.findByText("2 entries have no cost yet")).toBeTruthy();
    });

    it("shows an error with Retry and no amount", async () => {
        mockSummary.mockRejectedValueOnce(new Error("HTTP 500"));
        mockSummary.mockResolvedValueOnce({ month: "2026-12", entryCount: 1, totalCost: 1, uncostedLines: 0 });

        renderCard();

        expect(await screen.findByRole("alert")).toBeTruthy();
        expect(screen.queryByText(/BD$/)).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Retry" }));
        expect(await screen.findByText("1.000 BD")).toBeTruthy();
    });

    it("opens the report for the month the server returned", async () => {
        mockSummary.mockResolvedValue({ month: "2026-12", entryCount: 7, totalCost: 4.35, uncostedLines: 0 });

        renderCard();
        fireEvent.click(await screen.findByRole("button", { name: /This month's report/ }));

        const stub = screen.getByTestId("stub-writeoffs");
        expect(stub.getAttribute("data-month")).toBe("2026-12");
        expect(stub.getAttribute("data-role")).toBe(StaffRoles.COOK);
    });
});
