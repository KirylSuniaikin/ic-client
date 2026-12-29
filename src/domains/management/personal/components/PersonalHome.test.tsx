import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import { makeRecord, makeViolation } from "../../discipline/testFixtures";

jest.mock("../../../../shared/api/management");

// The team card and the popups have their own tests; here only presence, order and wiring matter.
jest.mock("../../team/components/TeamCard", () => ({
    __esModule: true,
    default: (): JSX.Element => <div data-testid="team-card" />,
}));
jest.mock("./LearnCard", () => ({
    __esModule: true,
    default: (): JSX.Element => <div data-testid="learn-card" />,
}));
jest.mock("./SpoilageCard", () => ({
    __esModule: true,
    default: (): JSX.Element => <div data-testid="spoilage-card" />,
}));
jest.mock("./ShiftHoursCard", () => ({
    __esModule: true,
    default: (): JSX.Element => <div data-testid="shift-hours-card" />,
}));
jest.mock("./LatestSalarySlipCard", () => ({
    __esModule: true,
    default: (): JSX.Element => <div data-testid="latest-salary-slip-card" />,
}));

import { fetchMyDiscipline } from "../../../../shared/api/management";
import PersonalHome, { COOK_COLUMNS, MANAGER_COLUMNS } from "./PersonalHome";

const branch: IBranch = {
    id: "b1", externalId: "ext", branchNo: 1, branchName: "Saar", locale: "en", latitude: null, longitude: null,
};

type HomeOverrides = { userId?: number | null; showTeam?: boolean; fullName?: string | null };

function renderHome({ userId = 31, showTeam = false, fullName = "Riley Cook" }: HomeOverrides = {}): void {
    render(
        <PersonalHome
            branch={branch} role={showTeam ? StaffRoles.MANAGER : StaffRoles.COOK} userId={userId}
            username="riley" fullName={fullName} showTeam={showTeam}
        />,
    );
}

const testIds = (): string[] =>
    Array.from(document.querySelectorAll<HTMLElement>("[data-area] > [data-testid]")).map(el => el.dataset.testid ?? "");

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(fetchMyDiscipline).mockResolvedValue(makeRecord());
});

describe("PersonalHome", () => {
    it("renders the manager cards in order, Team included, and fetches discipline once", async () => {
        jest.mocked(fetchMyDiscipline).mockResolvedValue(makeRecord({ violations: [makeViolation({ id: 1 })] }));
        renderHome({ showTeam: true });

        await screen.findByTestId("violations-summary-card");

        expect(testIds()).toEqual([
            "score-card", "violations-summary-card", "learn-card", "team-card", "spoilage-card", "shift-hours-card", "latest-salary-slip-card",
        ]);
        expect(jest.mocked(fetchMyDiscipline)).toHaveBeenCalledTimes(1);
    });

    it("re-reads discipline when the host's profile popup closes, not on the initial render", async () => {
        const props = {
            branch, role: StaffRoles.COOK, userId: 31, username: "riley", fullName: "Riley Cook", showTeam: false,
        };
        const { rerender } = render(<PersonalHome {...props} profileOpen={false} />);
        await screen.findByTestId("score-card");
        expect(jest.mocked(fetchMyDiscipline)).toHaveBeenCalledTimes(1);

        rerender(<PersonalHome {...props} profileOpen />);
        expect(jest.mocked(fetchMyDiscipline)).toHaveBeenCalledTimes(1);

        rerender(<PersonalHome {...props} profileOpen={false} />);
        await waitFor(() => expect(jest.mocked(fetchMyDiscipline)).toHaveBeenCalledTimes(2));
    });

    it("omits the Team card for a cook", async () => {
        renderHome({ showTeam: false });
        await screen.findByTestId("score-card");

        expect(screen.queryByTestId("team-card")).toBeNull();
        expect(testIds()).toEqual(["score-card", "learn-card", "spoilage-card", "shift-hours-card", "latest-salary-slip-card"]);
    });

    it("hides the violations card with none and shows it with some", async () => {
        renderHome();
        await waitFor(() => expect(jest.mocked(fetchMyDiscipline)).toHaveBeenCalled());
        await screen.findByTestId("score-card");

        expect(screen.queryByTestId("violations-summary-card")).toBeNull();
    });

    it("opens the score details sheet when the score card is tapped", async () => {
        renderHome();

        // The loading skeleton shares the test id, so wait for the interactive card.
        fireEvent.click(await screen.findByRole("button", { name: "Open score details" }));

        expect(await screen.findByTestId("score-details-sheet")).toBeTruthy();
    });

    it("omits the shift card without a user id and still renders the rest", async () => {
        renderHome({ userId: null });
        await screen.findByTestId("score-card");

        expect(screen.queryByTestId("shift-hours-card")).toBeNull();
        expect(screen.getByTestId("spoilage-card")).toBeTruthy();
        expect(screen.getByTestId("latest-salary-slip-card")).toBeTruthy();
    });

    it("exposes the screen-6 area template for each role", async () => {
        renderHome({ showTeam: true });
        await screen.findByTestId("score-card");

        expect(screen.getByTestId("personal-home-grid").getAttribute("data-columns")).toBe(MANAGER_COLUMNS);
    });

    it("uses the cook template without Team", async () => {
        renderHome({ showTeam: false });
        await screen.findByTestId("score-card");

        expect(screen.getByTestId("personal-home-grid").getAttribute("data-columns")).toBe(COOK_COLUMNS);
    });

    it("greets by the first word of the full name", async () => {
        renderHome({ fullName: "Riley Cook" });
        await screen.findByTestId("score-card");

        expect(screen.getByTestId("personal-home-greeting").textContent).toBe("Hi, Riley");
    });
});
