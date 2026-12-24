import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { fetchMyDiscipline, fetchMyMonthHours, fetchMySalarySlips } from "../../../../shared/api/management";
import MyProfileDrawer from "./MyProfileDrawer";
import { makeRecord, makeViolation } from "../testFixtures";
import { StaffRoles } from "../../../auth/types";
import type { DisputeTO, MyMonthHoursTO, StaffDisciplineTO } from "../types";

jest.mock("../../../../shared/api/management");

const mockMine = jest.mocked(fetchMyDiscipline);
const mockHours = jest.mocked(fetchMyMonthHours);

const HOURS: MyMonthHoursTO = { periodStart: "2026-11-01", periodEnd: "2026-11-12", totalHours: 80 };
const OPEN_DISPUTE: DisputeTO = {
    reason: "x", disputedAt: "2026-10-07T12:00:00", outcome: null,
    resolvedByName: null, resolvedAt: null, resolutionNote: null,
};
// 2026-10-08 12:00 Bahrain; explanationDueAt strings are Bahrain-local.
const NOW = Date.parse("2026-10-08T12:00:00+03:00");

// jsdom implements no `matchMedia`, so useMediaQuery reads false (= desktop) unless a test installs
// one. Same helper as ResponsiveSheet.test.tsx.
function stubMatchMedia(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches,
            media: query,
            onchange: null,
            addListener: (): void => {},
            removeListener: (): void => {},
            addEventListener: (): void => {},
            removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

function renderDrawer(open = true, onClose: () => void = jest.fn()): ReturnType<typeof render> {
    return render(<MyProfileDrawer open={open} onClose={onClose} userName="Casey" role={StaffRoles.COOK} />);
}

function pending(overrides: Partial<StaffDisciplineTO["violations"][number]>): StaffDisciplineTO {
    return makeRecord({
        violations: [makeViolation({ id: 8, status: "PENDING_EXPLANATION", explainedAt: null, ...overrides })],
    });
}

beforeEach(() => {
    mockMine.mockReset();
    mockHours.mockReset();
    jest.spyOn(Date, "now").mockReturnValue(NOW);
});

afterEach(() => {
    jest.restoreAllMocks();
    // A leftover stub would flip every later test in this file to the other breakpoint.
    Reflect.deleteProperty(window, "matchMedia");
});

describe("MyProfileDrawer", () => {
    it("fetches nothing while closed", () => {
        renderDrawer(false);

        expect(mockMine).not.toHaveBeenCalled();
        expect(mockHours).not.toHaveBeenCalled();
    });

    it("shows the user name and a loading indicator while fetching", () => {
        mockMine.mockReturnValue(new Promise(() => undefined));
        mockHours.mockReturnValue(new Promise(() => undefined));
        renderDrawer();

        expect(screen.getByText("Casey")).toBeTruthy();
        expect(screen.getByRole("progressbar")).toBeTruthy();
    });

    it("renders score, month hours and the sections, hiding History when it is empty", async () => {
        mockMine.mockResolvedValue(makeRecord({ score: 82, zone: "GREEN", violations: [] }));
        mockHours.mockResolvedValue(HOURS);
        renderDrawer();

        await waitFor(() => expect(screen.getByTestId("my-profile-score").textContent).toBe("82"));
        expect(screen.getByTestId("profile-zone-pill").textContent).toBe("Green zone");
        expect(screen.getByTestId("profile-active-count").textContent).toBe("0");
        expect(screen.getByText("Casey")).toBeTruthy();
        expect(screen.getByText("cook at IC Pizza")).toBeTruthy();
        expect(screen.getByText("Active violations")).toBeTruthy();
        expect(screen.getByText("No active violations")).toBeTruthy();
        expect(screen.queryByText("History")).toBeNull();
        expect(screen.queryByText("No violations on record")).toBeNull();
        expect(screen.queryByText("Awaiting your explanation")).toBeNull();
    });

    it("shows no penalty-hour totals", async () => {
        mockMine.mockResolvedValue(makeRecord({ penaltyHoursInCycle: 3 }));
        mockHours.mockResolvedValue(HOURS);
        renderDrawer();

        await screen.findByText("Active violations");
        expect(screen.queryByText(/penalty/i)).toBeNull();
    });

    it("offers Dispute only on disputable active violations", async () => {
        mockMine.mockResolvedValue(makeRecord({
            violations: [
                makeViolation({ id: 1 }),
                makeViolation({ id: 2, violationClass: "D" }),
                makeViolation({ id: 3, dispute: OPEN_DISPUTE }),
                makeViolation({ id: 4, expired: true }),
                makeViolation({ id: 5, status: "CANCELLED" }),
            ],
        }));
        mockHours.mockResolvedValue(HOURS);
        renderDrawer();

        await screen.findByTestId("my-active-violation-1");
        expect(screen.getAllByRole("button", { name: "Dispute" })).toHaveLength(1);
        expect(within(screen.getByTestId("my-active-violation-1")).queryByRole("button", { name: "Dispute" })).not.toBeNull();
        expect(within(screen.getByTestId("my-active-violation-2")).queryByRole("button", { name: "Dispute" })).toBeNull();
        expect(within(screen.getByTestId("my-active-violation-3")).queryByRole("button", { name: "Dispute" })).toBeNull();
        expect(screen.queryByTestId("my-active-violation-4")).toBeNull();
        expect(screen.queryByTestId("my-active-violation-5")).toBeNull();
    });

    it("shows the explanation form for an unexplained pending violation inside its window", async () => {
        mockMine.mockResolvedValue(pending({ explanationDueAt: "2026-10-09T12:00:00" }));
        mockHours.mockResolvedValue(HOURS);
        renderDrawer();

        expect(await screen.findByText("Awaiting your explanation")).toBeTruthy();
        expect(screen.getByLabelText("Your explanation")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Dispute" })).toBeNull();
    });

    it("hides the form once the window has closed and shows the closed text", async () => {
        mockMine.mockResolvedValue(pending({ explanationDueAt: "2026-10-08T11:00:00" }));
        mockHours.mockResolvedValue(HOURS);
        renderDrawer();

        await screen.findByText("Awaiting your explanation");
        expect(screen.queryByLabelText("Your explanation")).toBeNull();
        expect(screen.getAllByText("Explanation window closed — awaiting GM").length).toBeGreaterThan(0);
    });

    it("hides the form once the violation is already explained", async () => {
        mockMine.mockResolvedValue(pending({
            explanationDueAt: "2026-10-09T12:00:00",
            explainedAt: "2026-10-08T09:00:00",
            employeeExplanation: "done",
        }));
        mockHours.mockResolvedValue(HOURS);
        renderDrawer();

        await screen.findByText("Awaiting your explanation");
        expect(screen.queryByLabelText("Your explanation")).toBeNull();
    });

    it("lists every violation under History", async () => {
        mockMine.mockResolvedValue(makeRecord({
            violations: [makeViolation({ id: 1 }), makeViolation({ id: 2, status: "CANCELLED" })],
        }));
        mockHours.mockResolvedValue(HOURS);
        renderDrawer();

        await screen.findByTestId("my-history-violation-1");
        expect(screen.getByTestId("my-history-violation-2")).toBeTruthy();
    });

    it("shows a discipline error but still renders the month hours", async () => {
        mockMine.mockRejectedValue(new Error("Discipline down"));
        mockHours.mockResolvedValue(HOURS);
        renderDrawer();

        expect((await screen.findByRole("alert")).textContent).toBe("Discipline down");
        expect(await screen.findByText("80 h")).toBeTruthy();
        expect(screen.queryByText("Active violations")).toBeNull();
    });

    it("shows an hours error with a dash, but still renders the discipline data", async () => {
        mockMine.mockResolvedValue(makeRecord({ score: 70 }));
        mockHours.mockRejectedValue(new Error("Hours down"));
        renderDrawer();

        await waitFor(() => expect(screen.getByTestId("my-profile-score").textContent).toBe("70"));
        await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Hours down"));
        expect(screen.getByTestId("profile-hours").textContent).toBe("–");
        expect(screen.queryByTestId("profile-hours-range")).toBeNull();
        expect(screen.getByText("Active violations")).toBeTruthy();
    });

    describe("presentation", () => {
        beforeEach(() => {
            mockMine.mockReturnValue(new Promise(() => undefined));
            mockHours.mockReturnValue(new Promise(() => undefined));
        });

        it("opens as a centred dialog on a wide screen", () => {
            stubMatchMedia(false);
            renderDrawer();

            const dialog = document.querySelector<HTMLElement>(".MuiDialog-root");
            expect(document.querySelector(".MuiDrawer-root")).toBeNull();
            if (dialog === null) throw new Error("expected a dialog");
            expect(within(dialog).getByTestId("my-profile-drawer")).toBeTruthy();
            expect(within(dialog).getByText("Casey")).toBeTruthy();
        });

        it("opens as a bottom sheet on a phone", () => {
            stubMatchMedia(true);
            renderDrawer();

            const drawer = document.querySelector<HTMLElement>(".MuiDrawer-root");
            expect(document.querySelector(".MuiDialog-root")).toBeNull();
            expect(document.querySelector(".MuiDrawer-paperAnchorBottom")).toBeTruthy();
            if (drawer === null) throw new Error("expected a bottom drawer");
            expect(within(drawer).getByTestId("my-profile-drawer")).toBeTruthy();
        });
    });
});

describe("MyProfileDrawer — month-to-date hours", () => {
    it("shows the hours, the date range and the 'Hours this month' label", async () => {
        mockMine.mockResolvedValue(makeRecord());
        mockHours.mockResolvedValue(HOURS);
        renderDrawer();

        await waitFor(() => expect(screen.getByTestId("profile-hours").textContent).toBe("80 h"));
        expect(screen.getByTestId("profile-hours-range").textContent).toBe("1 Nov – 12 Nov 2026");
        expect(screen.getByText("Hours this month")).toBeTruthy();
        expect(screen.queryByText("Hours last cycle")).toBeNull();
        expect(screen.queryByText(/Total salary|Total cost/)).toBeNull();
    });

    it("shows a true zero as '0 h'", async () => {
        mockMine.mockResolvedValue(makeRecord());
        mockHours.mockResolvedValue({ ...HOURS, totalHours: 0 });
        renderDrawer();

        await waitFor(() => expect(screen.getByTestId("profile-hours").textContent).toBe("0 h"));
    });

    it("fetches the hours again when the popup is reopened", async () => {
        mockMine.mockResolvedValue(makeRecord());
        mockHours.mockResolvedValue(HOURS);
        const { rerender } = renderDrawer();
        await waitFor(() => expect(mockHours).toHaveBeenCalledTimes(1));

        rerender(<MyProfileDrawer open={false} onClose={jest.fn()} userName="Casey" role={StaffRoles.COOK} />);
        rerender(<MyProfileDrawer open onClose={jest.fn()} userName="Casey" role={StaffRoles.COOK} />);

        await waitFor(() => expect(mockHours).toHaveBeenCalledTimes(2));
    });
});

describe("MyProfileDrawer — salary slips entry", () => {
    beforeEach(() => {
        mockMine.mockResolvedValue(makeRecord());
        mockHours.mockResolvedValue(HOURS);
        jest.mocked(fetchMySalarySlips).mockReset();
        jest.mocked(fetchMySalarySlips).mockResolvedValue([]);
    });

    it.each([StaffRoles.COOK, StaffRoles.MANAGER, StaffRoles.OWNER])("opens the salary slips sheet for %s", async (role) => {
        render(<MyProfileDrawer open onClose={jest.fn()} userName="Casey" role={role} />);

        fireEvent.click(screen.getByRole("button", { name: "My salary slips" }));

        expect(await screen.findByText("No salary slips yet")).toBeTruthy();
        expect(jest.mocked(fetchMySalarySlips)).toHaveBeenCalledTimes(1);
    });

    it.each([StaffRoles.REVIEWER, StaffRoles.WORKSTATION, null])("has no entry for %s", (role) => {
        render(<MyProfileDrawer open onClose={jest.fn()} userName="Casey" role={role} />);

        expect(screen.queryByRole("button", { name: "My salary slips" })).toBeNull();
        expect(jest.mocked(fetchMySalarySlips)).not.toHaveBeenCalled();
    });

    it("works in the phone bottom sheet too", async () => {
        stubMatchMedia(true);
        renderDrawer();

        fireEvent.click(screen.getByRole("button", { name: "My salary slips" }));

        expect(await screen.findByText("No salary slips yet")).toBeTruthy();
    });
});

describe("MyProfileDrawer — layout", () => {
    beforeEach(() => {
        mockMine.mockResolvedValue(makeRecord({ score: 82 }));
        mockHours.mockResolvedValue(HOURS);
    });

    it("renders a centred dialog with a Close button from 600 px", async () => {
        stubMatchMedia(false);
        const onClose = jest.fn();
        renderDrawer(true, onClose);

        expect(document.querySelector(".MuiDialog-root")).toBeTruthy();
        expect(document.querySelector(".MuiDrawer-root")).toBeNull();
        expect(screen.getByTestId("my-profile-drawer")).toBeTruthy();
        await waitFor(() => expect(screen.getByTestId("my-profile-score").textContent).toBe("82"));

        fireEvent.click(screen.getByRole("button", { name: "Close" }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("renders a bottom sheet without a Close button below 600 px", async () => {
        stubMatchMedia(true);
        renderDrawer();

        expect(document.querySelector(".MuiDrawer-root")).toBeTruthy();
        expect(document.querySelector(".MuiDrawer-paperAnchorBottom")).toBeTruthy();
        expect(document.querySelector(".MuiDialog-root")).toBeNull();
        expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
        expect(screen.getByTestId("my-profile-drawer")).toBeTruthy();
        await waitFor(() => expect(screen.getByTestId("my-profile-score").textContent).toBe("82"));
    });
});

describe("MyProfileDrawer — violation from a notification", () => {
    beforeEach(() => {
        mockHours.mockResolvedValue(HOURS);
    });

    function renderFocused(focusViolationId: number): ReturnType<typeof render> {
        return render(
            <MyProfileDrawer open onClose={jest.fn()} userName="Casey" role={StaffRoles.COOK} focusViolationId={focusViolationId} />
        );
    }

    it("opens the linked violation in its own sheet above the profile, with its actions", async () => {
        mockMine.mockResolvedValue(makeRecord({
            violations: [
                makeViolation({ id: 1, title: "Late" }),
                makeViolation({ id: 8, status: "PENDING_EXPLANATION", explainedAt: null, explanationDueAt: "2026-10-09T12:00:00" }),
            ],
        }));
        renderFocused(8);

        const sheet = await screen.findByTestId("violation-focus-sheet");
        expect(within(sheet).getByText("Violation")).toBeTruthy();
        expect(within(sheet).getByTestId("my-linked-violation-8")).toBeTruthy();
        expect(within(sheet).queryByTestId("my-linked-violation-1")).toBeNull();
        expect(within(sheet).getByLabelText("Your explanation")).toBeTruthy();
        expect(screen.getByTestId("my-profile-drawer")).toBeTruthy();
    });

    it("offers Dispute on a linked active violation", async () => {
        mockMine.mockResolvedValue(makeRecord({ violations: [makeViolation({ id: 1 })] }));
        renderFocused(1);

        const sheet = await screen.findByTestId("violation-focus-sheet");
        expect(within(sheet).getByRole("button", { name: "Dispute" })).toBeTruthy();
    });

    it("closes back to the profile and stays closed", async () => {
        stubMatchMedia(false);
        mockMine.mockResolvedValue(makeRecord({ violations: [makeViolation({ id: 1 })] }));
        renderFocused(1);

        const sheet = await screen.findByTestId("violation-focus-sheet");
        fireEvent.click(within(sheet).getByRole("button", { name: "Close" }));

        await waitFor(() => expect(screen.queryByTestId("violation-focus-sheet")).toBeNull());
        expect(screen.getByTestId("my-profile-drawer")).toBeTruthy();
    });

    it("shows just the profile when the record does not hold that violation", async () => {
        mockMine.mockResolvedValue(makeRecord({ violations: [makeViolation({ id: 1 })] }));
        renderFocused(99);

        await screen.findByTestId("my-active-violation-1");
        expect(screen.queryByTestId("violation-focus-sheet")).toBeNull();
    });

    it("is a bottom sheet on a phone", async () => {
        stubMatchMedia(true);
        mockMine.mockResolvedValue(makeRecord({ violations: [makeViolation({ id: 1 })] }));
        renderFocused(1);

        await screen.findByTestId("violation-focus-sheet");
        expect(document.querySelectorAll(".MuiDrawer-paperAnchorBottom").length).toBe(2);
    });
});
