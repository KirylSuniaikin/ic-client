import { describe, it, expect, beforeEach, afterEach, jest } from "@jest/globals";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import "../../../shared/i18n";
import { UnderTheme, makeRouterWrapper, newLocationLog } from "../learnTestUtils.testutil";
import type { LocationLog } from "../learnTestUtils.testutil";
import { fetchLearningHome, fetchLessonTeamProgress, fetchStaffLearning, fetchTeamLearning } from "../api";
import { LearningApiError } from "../types";
import type { TeamLessonEntryTO } from "../types";
import {
    COURSE_1,
    ID_A,
    ID_B,
    makeCourse,
    makeHome,
    makeLesson,
    makeMember,
    makeProgress,
    makeTeamPage,
} from "../learningFixtures.testutil";
import LearnPage from "./LearnPage";

jest.mock("../api");
const home = jest.mocked(fetchLearningHome);
const team = jest.mocked(fetchTeamLearning);
const staff = jest.mocked(fetchStaffLearning);
const lessonProgress = jest.mocked(fetchLessonTeamProgress);

async function showAt(path: string): Promise<LocationLog> {
    const log = newLocationLog();
    const Wrapper = makeRouterWrapper([path], log);
    render(
        <Wrapper>
            <UnderTheme>
                <Routes>
                    <Route path="/admin/learn/*" element={<LearnPage onExit={() => undefined} />} />
                </Routes>
            </UnderTheme>
        </Wrapper>
    );
    await flushAsync();
    return log;
}

const lastOf = (log: LocationLog) => log.entries[log.entries.length - 1];

function entry(staffId: number, overrides: Partial<TeamLessonEntryTO> = {}): TeamLessonEntryTO {
    return {
        staffId,
        name: `Person ${staffId}`,
        roleName: "Waiter",
        branchName: "Seef",
        status: "NOT_STARTED",
        completedAt: null,
        lastActivityAt: null,
        bestScorePercent: null,
        ...overrides,
    };
}

async function flushAsync(): Promise<void> {
    await act(async () => {
        await Promise.resolve();
    });
}

beforeEach(() => {
    jest.resetAllMocks();
    home.mockResolvedValue(makeHome({ canViewTeam: true, lessons: [makeLesson(ID_A)] }));
    team.mockResolvedValue(makeTeamPage([makeMember(1)]));
    staff.mockReturnValue(new Promise(() => undefined));
    lessonProgress.mockReturnValue(new Promise(() => undefined));
});

afterEach(cleanup);

describe("Team people", () => {
    it("shows the chips, the role and branch line and the last activity", async () => {
        team.mockResolvedValue(
            makeTeamPage([
                makeMember(1),
                makeMember(2, {
                    completed: 8,
                    inProgress: 0,
                    averageQuizScore: null,
                    branchId: null,
                    branchName: null,
                    lastActivityAt: null,
                }),
            ])
        );
        await showAt("/admin/learn/team");

        const first = screen.getByTestId("learn-person-1");
        expect(first.textContent).toContain("Person 1");
        expect(first.textContent).toContain("Waiter · Seef");
        expect(first.textContent).toContain("3 of 8 done");
        expect(first.textContent).toContain("2 in progress");
        expect(first.textContent).toContain("Quiz avg 80 %");
        expect(first.textContent).toMatch(/Last activity \d{2}\/02\/2026/);
        const second = screen.getByTestId("learn-person-2");
        expect(second.textContent).toContain("Waiter · No branch");
        expect(second.textContent).toContain("8 of 8 done");
        expect(second.textContent).not.toContain("in progress");
        expect(second.textContent).not.toContain("Quiz avg");
        expect(second.textContent).toContain("No activity yet");
        expect(within(second).getByText("8 of 8 done").closest(".MuiChip-root")?.className).toContain(
            "MuiChip-colorSuccess"
        );
        expect(within(first).getByText("3 of 8 done").closest(".MuiChip-root")?.className).not.toContain(
            "MuiChip-colorSuccess"
        );
    });

    it("shows the people count", async () => {
        await showAt("/admin/learn/team");

        expect(screen.getByTestId("learn-team-count").textContent).toBe("1 person");
    });

    it("hides the branch filter with one branch and shows it with two", async () => {
        team.mockResolvedValue(makeTeamPage([makeMember(1)], { branches: [{ id: "b1", name: "Seef" }] }));
        await showAt("/admin/learn/team");
        fireEvent.click(screen.getByTestId("learn-filter-toggle"));
        expect(screen.queryByTestId("learn-filter-branch")).toBeNull();
        expect(screen.getByTestId("learn-filter-role")).toBeTruthy();
        cleanup();

        team.mockResolvedValue(makeTeamPage([makeMember(1)]));
        await showAt("/admin/learn/team");
        fireEvent.click(screen.getByTestId("learn-filter-toggle"));

        expect(screen.getByTestId("learn-filter-branch")).toBeTruthy();
    });

    it("puts a changed filter in the URL and reloads from page 0", async () => {
        const log = await showAt("/admin/learn/team");
        fireEvent.click(screen.getByTestId("learn-filter-toggle"));

        fireEvent.mouseDown(within(screen.getByTestId("learn-filter-branch")).getByRole("combobox"));
        fireEvent.click(within(screen.getByRole("listbox")).getByText("Hidd"));
        await flushAsync();

        expect(lastOf(log).search).toBe("?branchId=b2");
        expect(lastOf(log).navigationType).toBe("REPLACE");
        expect(team).toHaveBeenLastCalledWith({ branchId: "b2", role: undefined, page: 0, size: 25 });
    });

    it("appends the next page on Show more", async () => {
        team.mockResolvedValueOnce(makeTeamPage([makeMember(1)], { total: 2 }));
        team.mockResolvedValueOnce(makeTeamPage([makeMember(2)], { total: 2, page: 1 }));
        await showAt("/admin/learn/team");

        fireEvent.click(screen.getByText("Show more"));
        await flushAsync();

        expect(screen.getByTestId("learn-person-1")).toBeTruthy();
        expect(screen.getByTestId("learn-person-2")).toBeTruthy();
        expect(screen.queryByText("Show more")).toBeNull();
    });

    it("keeps the list and shows an error line when a later page fails", async () => {
        team.mockResolvedValueOnce(makeTeamPage([makeMember(1)], { total: 2 }));
        team.mockRejectedValueOnce(new Error("offline"));
        await showAt("/admin/learn/team");

        fireEvent.click(screen.getByText("Show more"));
        await flushAsync();

        expect(screen.getByTestId("learn-person-1")).toBeTruthy();
        expect(screen.getByText("Something went wrong. Try again.")).toBeTruthy();
        expect(screen.getByText("Show more")).toBeTruthy();
    });

    it("says nobody has lessons when the scope is empty", async () => {
        team.mockResolvedValue(makeTeamPage([]));
        await showAt("/admin/learn/team");

        expect(screen.getByText("Nobody in your branches has lessons yet")).toBeTruthy();
    });

    it("says the team cannot be seen on a 403", async () => {
        team.mockRejectedValue(new LearningApiError(403, "permission_denied", null, "x"));
        await showAt("/admin/learn/team");

        expect(screen.getByText("You cannot see team progress.")).toBeTruthy();
    });

    it("opens a person with the filters kept", async () => {
        const log = await showAt("/admin/learn/team?role=WAITER");

        fireEvent.click(screen.getByTestId("learn-person-1"));

        expect(lastOf(log).pathname).toBe("/admin/learn/team/staff/1");
        expect(lastOf(log).search).toBe("?role=WAITER");
    });
});

describe("Team person", () => {
    it("lists the person's lessons read-only", async () => {
        staff.mockResolvedValue({
            staffId: 1,
            name: "Person 1",
            roleName: "Waiter",
            branchName: "Seef",
            lessons: [
                makeLesson(ID_A, {
                    title: "Pizza basics",
                    progress: makeProgress({
                        status: "COMPLETED",
                        completedAt: "2026-01-02T10:00:00Z",
                        bestScorePercent: 90,
                    }),
                }),
            ],
        });
        const log = await showAt("/admin/learn/team/staff/1");

        const row = screen.getByTestId(`learn-lesson-astra-${ID_A}`);
        expect(screen.getByTestId("learn-team-person").textContent).toContain("Waiter · Seef");
        expect(row.textContent).toContain("Quiz 90 %");
        const before = log.entries.length;
        fireEvent.click(row);

        expect(row.tagName).toBe("DIV");
        expect(log.entries).toHaveLength(before);
    });

    it("says the person is not in the manager's branches on a 404", async () => {
        staff.mockRejectedValue(new LearningApiError(404, "staff_not_found", null, "x"));
        await showAt("/admin/learn/team/staff/9");

        expect(screen.getByText("This person is not in your branches.")).toBeTruthy();
    });
});

describe("Team lessons", () => {
    it("groups by course with audience chips and never shows INSTALLER", async () => {
        home.mockResolvedValue(
            makeHome({
                canViewTeam: true,
                courses: [
                    makeCourse(
                        COURSE_1,
                        [makeLesson(ID_A, { title: "In course", audiences: ["WAITER", "INSTALLER"] })],
                        { title: "Day one" }
                    ),
                ],
                lessons: [makeLesson(ID_B, { title: "Loose one", audiences: ["MANAGER"] })],
            })
        );
        await showAt("/admin/learn/team/lessons");

        expect(home).toHaveBeenCalledWith("ALL");
        expect(team).toHaveBeenCalledWith({ branchId: undefined, role: undefined, size: 1 });
        const text = screen.getByTestId("learn-team-lessons").textContent ?? "";
        expect(text.indexOf("Day one")).toBeLessThan(text.indexOf("Other lessons"));
        expect(text).toContain("Waiter");
        expect(text).toContain("Manager");
        expect(text).not.toContain("Installer");
        expect(screen.getByTestId("learn-team-count").textContent).toBe("2 lessons");
    });

    it("opens the lesson view with the filters", async () => {
        const log = await showAt("/admin/learn/team/lessons?branchId=b1");

        fireEvent.click(screen.getByTestId(`learn-team-lesson-astra-${ID_A}`));

        expect(lastOf(log).pathname).toBe(`/admin/learn/team/lessons/astra/${ID_A}`);
        expect(lastOf(log).search).toBe("?branchId=b1");
    });

    it("switches between People and Lessons keeping the query", async () => {
        const log = await showAt("/admin/learn/team?role=COOK");

        fireEvent.click(screen.getByTestId("learn-team-switch-lessons"));

        expect(lastOf(log).pathname).toBe("/admin/learn/team/lessons");
        expect(lastOf(log).search).toBe("?role=COOK");
    });
});

describe("Team lesson", () => {
    it("counts who finished and who did not, with their details", async () => {
        lessonProgress.mockResolvedValue({
            lesson: makeLesson(ID_A, { title: "Pizza basics" }),
            finished: [entry(1, { status: "COMPLETED", completedAt: "2026-01-02T10:00:00Z", bestScorePercent: 80 })],
            notFinished: [entry(2, { status: "IN_PROGRESS", lastActivityAt: "2026-01-03T10:00:00Z" }), entry(3)],
        });
        await showAt(`/admin/learn/team/lessons/astra/${ID_A}?role=WAITER`);

        expect(lessonProgress).toHaveBeenCalledWith("astra", ID_A, { branchId: undefined, role: "WAITER" });
        const finished = screen.getByTestId("learn-finished");
        expect(finished.textContent).toContain("Finished (1)");
        expect(finished.textContent).toMatch(/Done \d{2}\/01\/2026 · Quiz 80 %/);
        const notFinished = screen.getByTestId("learn-not-finished");
        expect(notFinished.textContent).toContain("Not finished (2)");
        expect(within(screen.getByTestId("learn-entry-2")).getByText("In progress")).toBeTruthy();
        expect(within(screen.getByTestId("learn-entry-3")).getByText("Not started")).toBeTruthy();
        expect(screen.getByTestId("learn-entry-3").textContent).toContain("No activity yet");
        expect(screen.queryByText("Showing the first 500")).toBeNull();
    });

    it("says the list is capped at 500", async () => {
        lessonProgress.mockResolvedValue({
            lesson: makeLesson(ID_A),
            finished: [],
            notFinished: Array.from({ length: 500 }, (_v, i) => entry(i + 1)),
        });
        await showAt(`/admin/learn/team/lessons/astra/${ID_A}`);

        expect(screen.getByText("Showing the first 500")).toBeTruthy();
    });
});
