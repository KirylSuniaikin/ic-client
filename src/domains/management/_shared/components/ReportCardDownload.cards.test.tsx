import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import { downloadReportExport } from "../../../../shared/api/management";
import { downloadBlob } from "../../discipline/utils/downloadBlob";
import { PurchaseCard } from "../../purchases/components/PurchaseCard";
import { AccountingCard } from "../../accounting/components/AccountingCard";
import ReportCard from "../../inventory/components/ReportCard";
import type { ReportExportType } from "../../statistics/types";

jest.mock("../../../../shared/api/management");
jest.mock("../../discipline/utils/downloadBlob");
jest.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));

type CardProps = { title: string; role: StaffRoles | null; onEdit: () => void };

const CARDS: ReadonlyArray<{ name: string; type: ReportExportType; render: (p: CardProps) => React.ReactElement }> = [
    {
        name: "PurchaseCard", type: "PURCHASE",
        render: (p) => <PurchaseCard report={{ id: 1, title: p.title, finalPrice: 1, createdAt: "2026-11-01T10:00:00", unpaidCount: 0, unpaidAmount: 0 }}
                                     branchId="branch-1" role={p.role} onEditClick={p.onEdit}/>,
    },
    {
        name: "AccountingCard", type: "ACCOUNTING",
        render: (p) => <AccountingCard report={{ id: 1, title: p.title, createdAt: "2026-11-01T10:00:00", version: 1, startBalance: null, totalIncome: 1, totalExpense: 1 }}
                                       branchId="branch-1" role={p.role} onEditClick={p.onEdit}/>,
    },
    {
        name: "Inventory ReportCard", type: "INVENTORY",
        render: (p) => <ReportCard report={{ id: 1, type: "INVENTORY", title: p.title, createdAt: "2026-11-01T10:00:00", branchNo: 1, userName: "u", finalPrice: 1 }}
                                   branchId="branch-1" role={p.role} onEditClick={p.onEdit}/>,
    },
];

const file = { blob: new Blob(["x"]), filename: "nov-26-x.xlsx" };

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(downloadReportExport).mockResolvedValue(file);
});

describe.each(CARDS)("$name download icon", ({ type, render: renderCard }) => {
    const show = (title: string, role: StaffRoles | null, onEdit = jest.fn(), onCardClick = jest.fn()): void => {
        render(<div onClick={onCardClick}>{renderCard({ title, role, onEdit })}</div>);
    };

    it("renders for a parseable title", () => {
        show("nov-26-bh-admin", StaffRoles.MANAGER);
        expect(screen.getByRole("button", { name: "Download nov-26-bh-admin" })).toBeTruthy();
    });

    it("is hidden for an unparsable title", () => {
        show("november report", StaffRoles.MANAGER);
        expect(screen.queryByRole("button", { name: /^Download/ })).toBeNull();
    });

    it("downloads the title's month for the card's branch and type, without bubbling", async () => {
        const onCardClick = jest.fn();
        const onEdit = jest.fn();
        show("nov-26-bh-admin", StaffRoles.MANAGER, onEdit, onCardClick);

        fireEvent.click(screen.getByRole("button", { name: "Download nov-26-bh-admin" }));

        await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith(file.blob, file.filename));
        expect(downloadReportExport).toHaveBeenCalledWith("branch-1", "2026-11", [type]);
        expect(onCardClick).not.toHaveBeenCalled();
        expect(onEdit).not.toHaveBeenCalled();
    });

    it("opens the report from the whole card, by click or Enter, with a chevron and no Edit button", () => {
        const onEdit = jest.fn<void, []>();
        show("nov-26-bh-admin", StaffRoles.MANAGER, onEdit);

        const card = screen.getByRole("button", { name: "Open nov-26-bh-admin" });
        expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
        expect(screen.getByTestId("ChevronRightRoundedIcon")).toBeTruthy();
        fireEvent.click(screen.getByText("nov-26-bh-admin"));
        fireEvent.keyDown(card, { key: "Enter" });

        expect(onEdit).toHaveBeenCalledTimes(2);
    });

    it.each([StaffRoles.COOK, StaffRoles.WORKSTATION, StaffRoles.REVIEWER, null])("is hidden for role %s", (role) => {
        show("nov-26-bh-admin", role);
        expect(screen.queryByRole("button", { name: /^Download/ })).toBeNull();
    });

    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])("is shown for role %s", (role) => {
        show("nov-26-bh-admin", role);
        expect(screen.getByRole("button", { name: /^Download/ })).toBeTruthy();
    });
});
