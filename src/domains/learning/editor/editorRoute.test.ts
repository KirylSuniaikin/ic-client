import { describe, it, expect } from "@jest/globals";
import { editorHref, parseEditorPath } from "./editorRoute";
import type { EditorView } from "./editorRoute";

const ID = "11111111-1111-4111-8111-111111111111";
const COURSE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const CASES: Array<[string, string, EditorView]> = [
    ["", "", { view: "library" }],
    ["/new", "", { view: "newLesson", courseId: null }],
    ["/new", `?courseId=${COURSE}`, { view: "newLesson", courseId: COURSE }],
    [`/${ID}`, "", { view: "lesson", lessonId: ID }],
    [`/${ID}/preview`, "", { view: "preview", lessonId: ID }],
];

describe("editor routes", () => {
    describe.each(["/admin/learn/manage", "/astra/learning"])("under %s", (base) => {
        it.each(CASES)("parses %s%s and round-trips", (path, search, view) => {
            const parsed = parseEditorPath(`${base}${path}`, search, base);

            expect(parsed).toEqual({ view, invalid: false });
            expect(parseEditorPath(...hrefParts(editorHref(base, view)), base)).toEqual({ view, invalid: false });
        });

        it.each(["/not-a-uuid", `/${ID}/other`, `/${ID}/preview/extra`, "/new/extra"])(
            "sends %s back to the library as invalid",
            (path) => {
                expect(parseEditorPath(`${base}${path}`, "", base)).toEqual({
                    view: { view: "library" },
                    invalid: true,
                });
            }
        );

        it("rejects a non-uuid course id on /new", () => {
            expect(parseEditorPath(`${base}/new`, "?courseId=abc", base)).toEqual({
                view: { view: "library" },
                invalid: true,
            });
        });

        it("ignores courseId on any other path", () => {
            expect(parseEditorPath(`${base}/${ID}`, `?courseId=${COURSE}`, base).view).toEqual({
                view: "lesson",
                lessonId: ID,
            });
        });
    });

    it("treats a path outside the base as invalid", () => {
        expect(parseEditorPath("/admin/learn", "", "/admin/learn/manage").invalid).toBe(true);
        expect(parseEditorPath("/admin/learn/managex", "", "/admin/learn/manage").invalid).toBe(true);
    });
});

function hrefParts(href: string): [string, string] {
    const [path, search] = href.split("?");
    return [path, search === undefined ? "" : `?${search}`];
}
