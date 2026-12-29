import { describe, it, expect, beforeEach, afterEach, jest } from "@jest/globals";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import i18n from "../../../shared/i18n";
import { UnderTheme, makeRouterWrapper, newLocationLog } from "../learnTestUtils.testutil";
import type { LocationLog } from "../learnTestUtils.testutil";
import { fetchLearningHome, fetchLesson, fetchStaffLearning, fetchTeamLearning, saveLessonProgress } from "../api";
import { LearningApiError } from "../types";
import type { LearningHomeTO } from "../types";
import {
    COURSE_1,
    ID_A,
    ID_B,
    ID_C,
    makeCourse,
    makeDetail,
    makeHome,
    makeLesson,
    makeProgress,
} from "../learningFixtures.testutil";
import LearnPage from "./LearnPage";

jest.mock("../api");
const home = jest.mocked(fetchLearningHome);
const lesson = jest.mocked(fetchLesson);
const ping = jest.mocked(saveLessonProgress);

const onExit = jest.fn<void, []>();

async function showAt(path: string, data: LearningHomeTO | LearningApiError): Promise<LocationLog> {
    if (data instanceof LearningApiError) home.mockRejectedValue(data);
    else home.mockResolvedValue(data);
    const log = newLocationLog();
    const Wrapper = makeRouterWrapper([path], log);
    render(
        <Wrapper>
            <UnderTheme>
                <Routes>
                    <Route path="/admin/learn/*" element={<LearnPage onExit={onExit} />} />
                </Routes>
            </UnderTheme>
        </Wrapper>
    );
    await flushAsync();
    return log;
}

const startHere = makeCourse(
    COURSE_1,
    [
        makeLesson(ID_A, {
            position: 1,
            title: "Welcome",
            progress: makeProgress({ status: "COMPLETED", completedAt: "2026-01-02T10:00:00Z" }),
        }),
        makeLesson(ID_B, { position: 2, title: "Menu basics" }),
    ],
    { startHere: true, title: "Day one" }
);

async function flushAsync(): Promise<void> {
    await act(async () => {
        await Promise.resolve();
    });
}

beforeEach(() => {
    jest.resetAllMocks();
    lesson.mockReturnValue(new Promise(() => undefined));
});

afterEach(async () => {
    cleanup();
    await act(async () => {
        await i18n.changeLanguage("en");
    });
});

describe("LearnPage tabs", () => {
    it("shows For you and Done with the count, and no Team tab without canViewTeam", async () => {
        await showAt("/admin/learn", makeHome({ courses: [startHere] }));

        expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["For you", "Done (1)"]);
    });

    it("shows the Team tab when the server says canViewTeam", async () => {
        await showAt("/admin/learn", makeHome({ canViewTeam: true, lessons: [makeLesson(ID_C)] }));

        expect(screen.getByRole("tab", { name: "Team" })).toBeTruthy();
    });

    it("switches to Done without a second fetch of the home", async () => {
        const log = await showAt("/admin/learn", makeHome({ courses: [startHere] }));

        fireEvent.click(screen.getByRole("tab", { name: "Done (1)" }));

        expect(log.entries[log.entries.length - 1].pathname).toBe("/admin/learn/done");
        expect(within(screen.getByTestId("learn-done")).getByText("Welcome")).toBeTruthy();
        expect(home).toHaveBeenCalledTimes(1);
    });
});

describe("LearnPage sections strip", () => {
    it("is the management section strip with the open section selected", async () => {
        await showAt("/admin/learn", makeHome({ canViewTeam: true, lessons: [makeLesson(ID_C)] }));

        const strip = screen.getByRole("tablist", { name: "Learn sections" });
        expect(within(strip).getByRole("tab", { name: "For you" }).getAttribute("aria-selected")).toBe("true");
        expect(within(strip).getByRole("tab", { name: "Team" }).getAttribute("aria-selected")).toBe("false");
    });
});

describe("LearnPage Back", () => {
    it("closes Learn from a section", async () => {
        await showAt("/admin/learn/done", makeHome({ courses: [startHere] }));

        fireEvent.click(screen.getByRole("button", { name: "back" }));

        expect(onExit).toHaveBeenCalledTimes(1);
    });

    it("goes from one person back to the team list, not out of Learn", async () => {
        jest.mocked(fetchStaffLearning).mockReturnValue(new Promise(() => undefined));
        jest.mocked(fetchTeamLearning).mockReturnValue(new Promise(() => undefined));
        const log = await showAt("/admin/learn/team/staff/7?role=COOK", makeHome({ canViewTeam: true }));

        fireEvent.click(screen.getByRole("button", { name: "back" }));

        const last = log.entries[log.entries.length - 1];
        expect(`${last.pathname}${last.search}`).toBe("/admin/learn/team?role=COOK");
        expect(onExit).not.toHaveBeenCalled();
    });
});

describe("LearnPage For you", () => {
    it("puts the start-here card first and Continue opens the next lesson", async () => {
        const log = await showAt(
            "/admin/learn",
            makeHome({ courses: [startHere], lessons: [makeLesson(ID_C, { title: "Loose lesson" })] })
        );

        const card = screen.getByTestId(`learn-course-${COURSE_1}`);
        expect(card.textContent).toContain("Start here");
        expect(card.textContent).toContain("1 of 2 done");
        expect(
            card.compareDocumentPosition(screen.getByTestId("learn-more")) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
        const button = screen.getByTestId(`learn-course-start-${COURSE_1}`);
        expect(button.textContent).toBe("Continue");

        fireEvent.click(button);

        expect(log.entries[log.entries.length - 1].pathname).toBe(`/admin/learn/lessons/astra/${ID_B}`);
    });

    it("says Start when nothing of the course was started", async () => {
        const fresh = makeCourse(COURSE_1, [makeLesson(ID_A, { position: 1 })], { startHere: true });
        await showAt("/admin/learn", makeHome({ courses: [fresh] }));

        expect(screen.getByTestId(`learn-course-start-${COURSE_1}`).textContent).toBe("Start");
    });

    it("shows the empty state when there are no lessons", async () => {
        await showAt("/admin/learn", makeHome());

        expect(screen.getByText("No lessons for your role yet")).toBeTruthy();
    });

    it("shows all caught up with a link to Done", async () => {
        const finished = makeLesson(ID_A, {
            progress: makeProgress({ status: "COMPLETED", completedAt: "2026-01-02T10:00:00Z" }),
        });
        const log = await showAt("/admin/learn", makeHome({ lessons: [finished] }));

        expect(screen.getByText("You are all caught up")).toBeTruthy();
        fireEvent.click(screen.getByText("See what you finished"));

        expect(log.entries[log.entries.length - 1].pathname).toBe("/admin/learn/done");
    });

    it("says so above the list when some lessons could not be loaded", async () => {
        await showAt(
            "/admin/learn",
            makeHome({ astraUnavailable: true, lessons: [makeLesson(ID_C, { title: "Own lesson" })] })
        );

        expect(screen.getByTestId("learn-some-unavailable").textContent).toBe(
            "Some lessons could not be loaded right now."
        );
        expect(screen.getByText("Own lesson")).toBeTruthy();
    });

    it("lists a Done lesson with its date and quiz score", async () => {
        const finished = makeLesson(ID_A, {
            title: "Scored",
            progress: makeProgress({ status: "COMPLETED", completedAt: "2026-01-02T10:00:00Z", bestScorePercent: 80 }),
        });
        await showAt("/admin/learn/done", makeHome({ lessons: [finished] }));

        expect(screen.getByTestId(`learn-lesson-astra-${ID_A}`).textContent).toMatch(
            /Done · \d{2}\/01\/2026 · Quiz 80 %/
        );
    });
});

describe("LearnPage Next lesson", () => {
    it("opens the next lesson with its own state and hides the previous lesson while it loads", async () => {
        const doneA = makeProgress({
            status: "COMPLETED",
            completedAt: "2026-01-02T10:00:00Z",
            lastStep: 2,
            contentDone: true,
        });
        const progressB = makeProgress({ status: "IN_PROGRESS", lastStep: 1 });
        const course = makeCourse(
            COURSE_1,
            [
                makeLesson(ID_A, { position: 1, title: "Lesson Alpha", progress: doneA }),
                makeLesson(ID_B, { position: 2, title: "Lesson Beta", progress: progressB }),
            ],
            { startHere: true }
        );
        let resolveB: (d: ReturnType<typeof makeDetail>) => void = () => undefined;
        lesson.mockImplementation((_source, id) =>
            id === ID_A
                ? Promise.resolve(makeDetail({}, { title: "Lesson Alpha", progress: doneA }))
                : new Promise((resolve) => {
                      resolveB = resolve;
                  })
        );
        ping.mockResolvedValue(progressB);
        await showAt(`/admin/learn/lessons/astra/${ID_A}`, makeHome({ courses: [course] }));

        expect(screen.getByTestId("learn-done-card")).toBeTruthy();
        fireEvent.click(screen.getByTestId("learn-next-lesson"));
        await flushAsync();

        expect(screen.queryByTestId("learn-done-card")).toBeNull();
        expect(screen.queryByText("Lesson Alpha")).toBeNull();
        await act(async () => {
            resolveB(makeDetail({}, { id: ID_B, title: "Lesson Beta", progress: progressB }));
        });

        expect(screen.getByTestId("learn-step-counter").textContent).toBe("Step 2 of 3");
    });
});

describe("LearnPage guards and errors", () => {
    it("replaces a team URL by /admin/learn when the server does not grant the team view", async () => {
        const log = await showAt("/admin/learn/team", makeHome({ lessons: [makeLesson(ID_C)] }));

        const last = log.entries[log.entries.length - 1];
        expect(last.pathname).toBe("/admin/learn");
        expect(last.navigationType).toBe("REPLACE");
    });

    it("replaces an unknown sub-path by /admin/learn", async () => {
        const log = await showAt("/admin/learn/nope", makeHome({ lessons: [makeLesson(ID_C)] }));

        expect(log.entries[log.entries.length - 1].pathname).toBe("/admin/learn");
    });

    it("shows not-available text without a retry when the feature is off", async () => {
        await showAt("/admin/learn", new LearningApiError(403, "feature_not_enabled", "LEARNING", "x"));

        expect(screen.getByText("Learn is not available right now.")).toBeTruthy();
        expect(screen.queryByText("Try again")).toBeNull();
    });

    it("offers a retry on another failure", async () => {
        await showAt("/admin/learn", new LearningApiError(500, null, null, "x"));

        expect(screen.getByText("Something went wrong. Try again.")).toBeTruthy();
        expect(screen.getByText("Try again")).toBeTruthy();
    });
});

describe("LearnPage in Arabic", () => {
    it("uses the Arabic title and the Arabic tab labels", async () => {
        await act(async () => {
            await i18n.changeLanguage("ar");
        });
        await showAt(
            "/admin/learn",
            makeHome({ lessons: [makeLesson(ID_C, { title: "Loose lesson", titleAr: "درس الترحيب" })] })
        );

        expect(screen.getByText("درس الترحيب")).toBeTruthy();
        expect(screen.queryByText("Loose lesson")).toBeNull();
        expect(screen.getAllByRole("tab")[0].textContent).toBe("لك");
        expect(i18n.dir()).toBe("rtl");
    });
});

describe("LearnPage Edit lessons", () => {
    it("shows the action only when the server says the person manages lessons", async () => {
        await showAt("/admin/learn", makeHome({ courses: [startHere], canManage: true }));

        expect(screen.getByTestId("learn-edit-lessons").textContent).toBe("Edit lessons");
        cleanup();

        await showAt("/admin/learn", makeHome({ courses: [startHere], canManage: false, customLessons: true }));
        expect(screen.queryByTestId("learn-edit-lessons")).toBeNull();
    });

    it("opens the editor under /admin/learn/manage as a push from Learn", async () => {
        const log = await showAt("/admin/learn", makeHome({ courses: [startHere], canManage: true, customLessons: true }));

        fireEvent.click(screen.getByTestId("learn-edit-lessons"));

        // LearnScreen shows the editor at that address; this page alone does not know it and steps back.
        const visit = log.entries.find((entry) => entry.pathname === "/admin/learn/manage");
        expect(visit?.navigationType).toBe("PUSH");
    });

    it("is not shown while a lesson plays", async () => {
        await showAt(`/admin/learn/lessons/astra/${ID_A}`, makeHome({ courses: [startHere], canManage: true, customLessons: true }));

        expect(screen.queryByTestId("learn-edit-lessons")).toBeNull();
    });
});
