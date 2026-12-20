import {jest, describe, it, expect, beforeEach} from "@jest/globals";
import React from "react";
import {render, screen, waitFor, within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BusinessNotices from "./BusinessNotices";
import {useNoticeDismissals} from "../../hooks/useNoticeDismissals";
import {noticeIdentity, reportNotices} from "../../utils/noticeIdentity";
import type {BusinessNotice} from "../../types";

jest.mock("../../../../../shared/api/management");

import {dismissNotice, getNoticeDismissals, undismissNotice} from "../../../../../shared/api/management";

const mockList = jest.mocked(getNoticeDismissals);
const mockDismiss = jest.mocked(dismissNotice);
const mockUndismiss = jest.mocked(undismissNotice);

const UNCOSTED = "60 write-off lines in this period could not be costed, so the write-off totals are understated.";
const FEES = "1 month has revenue on a channel with no app fee entered, which overstates profit.";
const uncostedKey = noticeIdentity(UNCOSTED).key;
const feesKey = noticeIdentity(FEES).key;

function Harness({notices}: {notices: BusinessNotice[]}): React.JSX.Element {
    const dismissals = useNoticeDismissals(true);
    return <BusinessNotices notices={notices} dismissals={dismissals}/>;
}

// An old server: plain sentences only, keys derived from the text.
function renderNotices(notices: string[] = [UNCOSTED, FEES]): ReturnType<typeof render> {
    return render(<Harness notices={reportNotices({notices})}/>);
}

const hideButtons = (): HTMLElement[] => screen.queryAllByRole("button", {name: "Hide this note for all owners"});

describe("BusinessNotices", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockList.mockResolvedValue([]);
        mockDismiss.mockResolvedValue(undefined);
        mockUndismiss.mockResolvedValue(undefined);
    });

    it("shows every notice with a Hide for everyone button once the hidden list has answered", async () => {
        renderNotices();

        expect(await screen.findByText(UNCOSTED)).toBeTruthy();
        expect(screen.getByText(FEES)).toBeTruthy();
        expect(hideButtons()).toHaveLength(2);
        expect(hideButtons()[0].textContent).toContain("Hide for everyone");
        expect(screen.queryByTestId("hidden-notes-line")).toBeNull();
        expect(mockList).toHaveBeenCalledTimes(1);
    });

    it("shows nothing while the hidden list is still loading, so no notice flashes up and vanishes", () => {
        mockList.mockReturnValue(new Promise(() => undefined));
        renderNotices();

        expect(screen.queryByText(UNCOSTED)).toBeNull();
    });

    it("hides a notice for all owners at its current number, then undoes it", async () => {
        renderNotices();
        await screen.findByText(UNCOSTED);

        await userEvent.click(hideButtons()[0]);

        expect(mockDismiss).toHaveBeenCalledWith(uncostedKey, 60);
        expect(screen.queryByText(UNCOSTED)).toBeNull();
        expect(screen.getByText(FEES)).toBeTruthy();
        expect(screen.getByTestId("hidden-notes-line").textContent)
            .toContain("1 note hidden for all owners. It comes back if its number goes up.");

        await userEvent.click(screen.getByRole("button", {name: "Undo"}));

        expect(mockUndismiss).toHaveBeenCalledWith(uncostedKey);
        expect(screen.getByText(UNCOSTED)).toBeTruthy();
        expect(screen.queryByTestId("hidden-notes-line")).toBeNull();
    });

    it("counts several hidden notes in the plural", async () => {
        renderNotices();
        await screen.findByText(UNCOSTED);

        await userEvent.click(hideButtons()[0]);
        await userEvent.click(hideButtons()[0]);

        expect(hideButtons()).toHaveLength(0);
        expect(screen.getByTestId("hidden-notes-line").textContent)
            .toContain("2 notes hidden for all owners. They come back if their number goes up.");
        expect(mockDismiss).toHaveBeenLastCalledWith(feesKey, 1);
    });

    it("keeps a notice hidden by another owner hidden, and lists it under Show hidden notes to bring back", async () => {
        mockList.mockResolvedValue([{key: uncostedKey, count: 60, dismissedAt: "2026-12-01T10:00:00Z"}]);
        renderNotices();
        await screen.findByText(FEES);

        expect(screen.queryByText(UNCOSTED)).toBeNull();
        // Undo is only for a hide made here, just now.
        expect(screen.queryByRole("button", {name: "Undo"})).toBeNull();

        await userEvent.click(screen.getByRole("button", {name: "Show hidden notes"}));
        const list = screen.getByRole("list", {name: "Hidden notes"});
        expect(within(list).getByText(UNCOSTED)).toBeTruthy();

        await userEvent.click(within(list).getByRole("button", {name: /^Show again/}));

        expect(mockUndismiss).toHaveBeenCalledWith(uncostedKey);
        expect(hideButtons()).toHaveLength(2);
        expect(screen.queryByRole("list", {name: "Hidden notes"})).toBeNull();
    });

    it("brings a hidden notice back once its number goes up", async () => {
        mockList.mockResolvedValue([{key: uncostedKey, count: 59, dismissedAt: "2026-12-01T10:00:00Z"}]);
        renderNotices();

        expect(await screen.findByText(UNCOSTED)).toBeTruthy();
        expect(screen.queryByTestId("hidden-notes-line")).toBeNull();
    });

    it("keeps it hidden when the number has gone down", async () => {
        mockList.mockResolvedValue([{key: uncostedKey, count: 80, dismissedAt: "2026-12-01T10:00:00Z"}]);
        renderNotices();
        await screen.findByText(FEES);

        expect(screen.queryByText(UNCOSTED)).toBeNull();
    });

    it("shows every notice when the hidden list cannot be loaded", async () => {
        mockList.mockRejectedValue(new Error("HTTP 500"));
        renderNotices();

        expect(await screen.findByText(UNCOSTED)).toBeTruthy();
        expect(screen.getByText(FEES)).toBeTruthy();
    });

    it("hides by the server's key and count when the report sends them", async () => {
        const details: BusinessNotice[] = [
            {key: "write-offs-uncosted", count: 60, text: UNCOSTED},
            {key: "pre-branch-revenue", count: 0, text: "Revenue here includes orders recorded before branches existed."},
        ];
        mockList.mockResolvedValue([{key: "pre-branch-revenue", count: 0, dismissedAt: "2026-12-01T10:00:00Z"}]);
        render(<Harness notices={details}/>);
        await screen.findByText(UNCOSTED);

        expect(screen.queryByText(/before branches existed/)).toBeNull();
        await userEvent.click(hideButtons()[0]);

        expect(mockDismiss).toHaveBeenCalledWith("write-offs-uncosted", 60);
        expect(screen.getByTestId("hidden-notes-line").textContent).toContain("2 notes hidden for all owners.");
    });

    it("puts a notice back and says so when hiding it fails", async () => {
        mockDismiss.mockRejectedValue(new Error("HTTP 500"));
        renderNotices();
        await screen.findByText(UNCOSTED);

        await userEvent.click(hideButtons()[0]);

        await waitFor(() => expect(screen.getByText(UNCOSTED)).toBeTruthy());
        expect(await screen.findByText("The note could not be hidden. Try again.")).toBeTruthy();
        expect(screen.queryByTestId("hidden-notes-line")).toBeNull();
    });
});
