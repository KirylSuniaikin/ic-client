import { describe, it, expect } from "@jest/globals";
import { LEARN_BASE, LEARN_MANAGE_BASE, isLearnManagePath, isLearnPath, learnHref, parseLearnPath } from "./learnRoute";
import type { LearnView } from "./learnRoute";
import { ID_A } from "./learningFixtures.testutil";

const FILTERS = { branchId: "b1", role: "WAITER" };

describe("parseLearnPath / learnHref", () => {
    const views: Array<[string, LearnView]> = [
        ["/admin/learn", { view: "forYou" }],
        ["/admin/learn/done", { view: "done" }],
        [`/admin/learn/lessons/astra/${ID_A}`, { view: "lesson", source: "astra", lessonId: ID_A }],
        [`/admin/learn/lessons/business/${ID_A}`, { view: "lesson", source: "business", lessonId: ID_A }],
        ["/admin/learn/team", { view: "teamPeople", filters: {} }],
        ["/admin/learn/team?branchId=b1&role=WAITER", { view: "teamPeople", filters: FILTERS }],
        ["/admin/learn/team/lessons?branchId=b1", { view: "teamLessons", filters: { branchId: "b1" } }],
        [
            `/admin/learn/team/lessons/astra/${ID_A}?role=WAITER`,
            { view: "teamLesson", source: "astra", lessonId: ID_A, filters: { role: "WAITER" } },
        ],
        ["/admin/learn/team/staff/42?branchId=b1&role=WAITER", { view: "teamStaff", staffId: 42, filters: FILTERS }],
    ];

    it.each(views)("round-trips %s", (href, view) => {
        const [path, search = ""] = href.split("?");
        expect(parseLearnPath(path, search === "" ? "" : `?${search}`)).toEqual({ view, invalid: false });
        expect(learnHref(view)).toBe(href);
    });

    it("tolerates a trailing slash", () => {
        expect(parseLearnPath("/admin/learn/", "").invalid).toBe(false);
        expect(parseLearnPath("/admin/learn/done/", "").view).toEqual({ view: "done" });
    });

    it.each([
        "/admin/learn/lessons/other/" + ID_A,
        "/admin/learn/lessons/astra/not-a-uuid",
        "/admin/learn/lessons/astra",
        `/admin/learn/lessons/astra/${ID_A}/extra`,
        "/admin/learn/team/staff/abc",
        "/admin/learn/team/staff/0",
        "/admin/learn/team/staff/-3",
        "/admin/learn/team/staff/1.5",
        "/admin/learn/team/staff",
        "/admin/learn/team/lessons/astra",
        "/admin/learn/done/more",
        "/admin/learn/unknown",
        "/admin/other",
    ])("sends %s back to For you as invalid", (path) => {
        expect(parseLearnPath(path, "")).toEqual({ view: { view: "forYou" }, invalid: true });
    });

    it("builds the base path", () => {
        expect(LEARN_BASE).toBe("/admin/learn");
    });
});

describe("isLearnPath / isLearnManagePath", () => {
    it.each(["/admin/learn", "/admin/learn/done", "/admin/learn/manage/new"])("takes %s as Learn", (path) => {
        expect(isLearnPath(path)).toBe(true);
    });

    it.each(["/admin", "/admin/learning", "/learn", "/admin/lessons"])("leaves %s alone", (path) => {
        expect(isLearnPath(path)).toBe(false);
    });

    it("tells the editor from the learner pages", () => {
        expect(LEARN_MANAGE_BASE).toBe("/admin/learn/manage");
        expect(isLearnManagePath("/admin/learn/manage")).toBe(true);
        expect(isLearnManagePath("/admin/learn/manage/abc/preview")).toBe(true);
        expect(isLearnManagePath("/admin/learn/managers")).toBe(false);
        expect(isLearnManagePath("/admin/learn/team")).toBe(false);
    });
});
