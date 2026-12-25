import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { PurchasePopup } from "./PurchasePopup";
import { getReports, getUser } from "../../../../shared/api/management";
import type { IBranch } from "../../inventory/types";
import { setPhone } from "./testMedia";
import { currentReportMonth } from "../../_shared/utils/reportMonth";
import type { BasePurchaseResponse } from "../types";

jest.mock("../../../../shared/api/management");

// The editor has its own suites; here it only records what it was opened with.
const editorProps: Array<Record<string, any>> = [];
jest.mock("./PurchaseTablePopup", () => ({
    PurchaseTablePopup: (props: Record<string, any>) => {
        editorProps.push(props);
        return props.open ? <div data-testid="editor">{props.mode}</div> : null;
    },
}));

const branch: IBranch = { id: "b", externalId: "e", branchNo: 1, branchName: "Main", locale: "en", latitude: null, longitude: null };

describe("PurchasePopup Add", () => {
    beforeEach(() => {
        editorProps.length = 0;
        jest.clearAllMocks();
        jest.mocked(getUser).mockResolvedValue({ id: 1, userName: "admin" });
    });

    it.each([["phone", true], ["PC", false]])(
        "on a %s, Add opens a new empty report straight away, with no photo chooser",
        async (_label, phone) => {
            setPhone(phone);
            jest.mocked(getReports).mockResolvedValue([] as any);
            render(<PurchasePopup open onClose={jest.fn()} adminId={1} branch={branch} />);

            fireEvent.click(await screen.findByTestId("add-purchase"));

            expect(await screen.findByTestId("editor")).toBeTruthy();
            const last = editorProps[editorProps.length - 1];
            expect(last.mode).toBe("new");
            expect(last.prefill).toBeUndefined();
            expect(screen.queryByTestId("add-purchase-chooser")).toBeNull();
        });

    it("'Create the first one' on an empty list also opens a new empty report", async () => {
        setPhone(true);
        jest.mocked(getReports).mockResolvedValue([] as any);
        render(<PurchasePopup open onClose={jest.fn()} adminId={1} branch={branch} />);

        fireEvent.click(await screen.findByRole("button", { name: "Create the first one" }));

        expect(await screen.findByTestId("editor")).toBeTruthy();
        expect(editorProps[editorProps.length - 1].prefill).toBeUndefined();
        expect(screen.queryByTestId("add-purchase-chooser")).toBeNull();
    });

    function report(overrides: Partial<BasePurchaseResponse>): BasePurchaseResponse {
        return { id: 5, title: "nov-20-bh-main", finalPrice: 1, createdAt: "2020-11-03T10:00:00", unpaidCount: 0, unpaidAmount: 0, ...overrides };
    }

    it.each([["phone", true], ["PC", false]])(
        "on a %s, there is exactly one Add: the floating + on a phone, the top-bar button on a PC",
        async (_label, phone) => {
            setPhone(phone);
            jest.mocked(getReports).mockResolvedValue([report({})] as any);
            render(<PurchasePopup open onClose={jest.fn()} adminId={1} branch={branch} />);

            await screen.findByText("nov-20-bh-main");
            const adds = screen.getAllByTestId("add-purchase");
            expect(adds).toHaveLength(1);
            expect(adds[0].classList.contains("MuiFab-root")).toBe(phone);
            expect(adds[0].getAttribute("aria-label")).toBe("Add report");
        });

    it.each([["phone", true], ["PC", false]])(
        "on a %s, Add asks first when this month already has a report, and Create new report opens a new one",
        async (_label, phone) => {
            setPhone(phone);
            jest.mocked(getReports).mockResolvedValue([
                report({ id: 6, title: `${currentReportMonth().titlePrefix}bh-main` }),
            ] as any);
            render(<PurchasePopup open onClose={jest.fn()} adminId={1} branch={branch} />);

            await screen.findByText(`${currentReportMonth().titlePrefix}bh-main`);
            fireEvent.click(screen.getByTestId("add-purchase"));

            expect(await screen.findByText("Create another report?")).toBeTruthy();
            expect(screen.queryByTestId("editor")).toBeNull();

            fireEvent.click(screen.getByRole("button", { name: "Create new report" }));
            expect(await screen.findByTestId("editor")).toBeTruthy();
            expect(editorProps[editorProps.length - 1].mode).toBe("new");
        });
});
