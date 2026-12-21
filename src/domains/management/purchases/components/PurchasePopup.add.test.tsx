import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { PurchasePopup } from "./PurchasePopup";
import { getReports, getUser } from "../../../../shared/api/management";
import type { IBranch } from "../../inventory/types";
import { setPhone } from "./testMedia";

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
});
