import { describe, it, expect, beforeEach, afterEach, jest } from "@jest/globals";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import i18n from "../../../../shared/i18n";
import { LearningApiError } from "../../types";
import type { LessonEditTO } from "../../types";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { LearningEditorApp } from "./LearningEditorApp";
import {
    COURSE_A,
    EditorAt,
    LESSON_1,
    makeApi,
    makeConfig,
    makeEditCourse,
    makeEditLesson,
    makeLibrary,
} from "../editorFixtures.testutil";

async function flushAsync(): Promise<void> {
    await act(async () => {
        await Promise.resolve();
    });
}

const library = makeLibrary({ courses: [makeEditCourse(COURSE_A, { title: "Day one" })] });

async function open(lesson: LessonEditTO | null, configOverrides: Parameters<typeof makeConfig>[1] = {}) {
    const api = makeApi();
    api.fetchLibrary.mockResolvedValue(library);
    if (lesson !== null) api.fetchLesson.mockResolvedValue(lesson);
    const config = makeConfig(api, configOverrides);
    render(<EditorAt config={config} path={lesson === null ? "/admin/learn/manage/new" : `/admin/learn/manage/${lesson.id}`} />);
    await flushAsync();
    return { api, config };
}

function Where(): React.JSX.Element {
    return <div data-testid="where">{useLocation().pathname}</div>;
}

function type(testId: string, value: string): void {
    fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

beforeEach(() => jest.resetAllMocks());
afterEach(async () => {
    cleanup();
    await act(async () => {
        await i18n.changeLanguage("en");
    });
});

describe("LessonEditorView new lesson", () => {
    it("asks for a title when the form is saved without one", async () => {
        const { api } = await open(null);
        type("editor-summary", "Only a summary");

        fireEvent.click(screen.getByTestId("editor-save"));
        await flushAsync();

        expect(screen.getByText("Required")).toBeTruthy();
        expect(api.createLesson).not.toHaveBeenCalled();
    });

    it("shows the video and quiz sections disabled until the first save", async () => {
        await open(null);

        expect(screen.queryByText("Save the lesson first to add a video or a quiz.")).toBeNull();
        expect(screen.getByTitle("About Video")).toBeTruthy();
        expect(screen.getByTitle("About Quiz (optional)")).toBeTruthy();
        expect((screen.getByTestId("editor-video-upload") as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByTestId("editor-quiz-add") as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByTestId("editor-preview") as HTMLButtonElement).disabled).toBe(true);
    });

    it("lets steps be added before the first save", async () => {
        await open(null);

        fireEvent.click(screen.getByTestId("editor-add-step"));

        expect(screen.getByTestId("editor-step-0")).toBeTruthy();
        expect(screen.queryByText("Up to 30 steps")).toBeNull();
        expect(screen.getByTitle("About Steps")).toBeTruthy();
    });

    it("keeps Arabic fields right to left and English ones left to right", async () => {
        await open(null);

        const title = screen.getByTestId("editor-title") as HTMLInputElement;
        const titleAr = screen.getByTestId("editor-title-ar") as HTMLInputElement;
        expect(title.getAttribute("dir")).toBe("ltr");
        expect(titleAr.getAttribute("dir")).toBe("rtl");
        expect(titleAr.getAttribute("lang")).toBe("ar");
        expect(screen.getByLabelText("Title in Arabic (optional)")).toBe(titleAr);
    });

    it("shows the publish reasons inline and sends nothing when Published is on without content", async () => {
        const { api } = await open(null);
        type("editor-title", "Lesson");
        fireEvent.click(screen.getByRole("switch", { name: "Published" }));

        fireEvent.click(screen.getByTestId("editor-save"));
        await flushAsync();

        const reasons = within(screen.getByTestId("editor-publish-problems"));
        expect(reasons.getByText("Choose who sees it")).toBeTruthy();
        expect(reasons.getByText("Add a video or at least one step")).toBeTruthy();
        expect(api.createLesson).not.toHaveBeenCalled();
    });

    it("limits the audience to five and offers no Installer", async () => {
        await open(null);

        expect(screen.queryByRole("checkbox", { name: "Installer" })).toBeNull();
        ["Waiter", "Cashier", "Kitchen", "Manager", "Owner"].forEach((name) =>
            fireEvent.click(screen.getByRole("checkbox", { name }))
        );
        expect(
            screen.getAllByRole("checkbox").filter((box) => (box as HTMLInputElement).checked).length
        ).toBeGreaterThanOrEqual(5);
    });

    it("creates the lesson and says Saved", async () => {
        const { api, config } = await open(null);
        api.createLesson.mockResolvedValue(makeEditLesson(LESSON_1, { title: "Lesson" }));
        type("editor-title", "Lesson");
        fireEvent.click(screen.getByRole("checkbox", { name: "Waiter" }));

        fireEvent.click(screen.getByTestId("editor-save"));
        await flushAsync();

        expect(api.createLesson).toHaveBeenCalledWith(
            expect.objectContaining({ title: "Lesson", audiences: ["WAITER"] })
        );
        expect(config.navigate).toHaveBeenCalledWith(`/admin/learn/manage/${LESSON_1}`, true);
        expect(screen.getByText("Saved")).toBeTruthy();
    });

    it("keeps the same form mounted when the URL turns from /new into /{id}", async () => {
        const api = makeApi();
        api.fetchLibrary.mockResolvedValue(library);
        api.createLesson.mockResolvedValue(makeEditLesson(LESSON_1, { title: "Lesson" }));
        function Host(): React.JSX.Element {
            const go = useNavigate();
            const config = React.useMemo(
                () => makeConfig(api, { navigate: (href: string, replace?: boolean) => go(href, { replace }) }),
                [go]
            );
            return <LearningEditorApp config={config} />;
        }
        render(
            <MemoryRouter initialEntries={["/admin/learn/manage/new"]}>
                <Host />
                <Where />
            </MemoryRouter>
        );
        await flushAsync();
        type("editor-title", "Lesson");
        fireEvent.click(screen.getByRole("checkbox", { name: "Waiter" }));

        fireEvent.click(screen.getByTestId("editor-save"));
        await flushAsync();

        expect(screen.getByTestId("where").textContent).toBe(`/admin/learn/manage/${LESSON_1}`);
        expect(screen.getByText("Saved")).toBeTruthy();
        expect(api.fetchLesson).not.toHaveBeenCalled();
        expect(api.fetchLibrary).toHaveBeenCalledTimes(1);
        expect((screen.getByTestId("editor-video-upload") as HTMLButtonElement).disabled).toBe(false);
        expect((screen.getByTestId("editor-quiz-add") as HTMLButtonElement).disabled).toBe(false);
    });

    it("asks before leaving with unsaved changes", async () => {
        const { config } = await open(null);
        type("editor-title", "Lesson");

        fireEvent.click(screen.getByText("frame-back"));
        expect(screen.getByText("Leave without saving?")).toBeTruthy();
        expect(config.navigate).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText("Keep editing"));
        await waitFor(() => expect(screen.queryByText("Leave without saving?")).toBeNull());
        fireEvent.click(screen.getByText("frame-back"));
        fireEvent.click(screen.getByTestId("editor-leave-confirm"));

        expect(config.navigate).toHaveBeenCalledWith("/admin/learn/manage");
    });

    it("leaves at once when nothing changed", async () => {
        const { config } = await open(null);

        fireEvent.click(screen.getByText("frame-back"));

        expect(config.navigate).toHaveBeenCalledWith("/admin/learn/manage");
        expect(screen.queryByText("Leave without saving?")).toBeNull();
    });
});

describe("LessonEditorView form polish", () => {
    it("names the publish state in one word and never repeats it", async () => {
        await open(null);
        const bar = screen.getByTestId("editor-save-bar");
        expect(bar.textContent).toContain("Draft");
        expect(bar.textContent).not.toContain("\u00b7");

        fireEvent.click(screen.getByTestId("editor-published"));

        expect(bar.textContent).toContain("Published");
        expect(bar.textContent).not.toContain("Draft");
        expect(bar.textContent).not.toContain("\u00b7");
        expect(screen.getByRole("switch", { name: "Published" })).toBeTruthy();
    });

    it("gives Minutes the full field width", async () => {
        await open(null);

        const field = screen.getByTestId("editor-minutes").closest(".MuiTextField-root") as HTMLElement;
        expect(field.getAttribute("style") ?? "").not.toContain("240");
        expect(getComputedStyle(field).maxWidth).not.toBe("240px");
    });

    it("toggles an audience pill and reports it with data-checked", async () => {
        await open(null);
        const pill = screen.getByTestId("editor-audience-WAITER");
        expect(pill.getAttribute("data-checked")).toBe("false");

        fireEvent.click(within(pill).getByRole("checkbox"));

        expect(screen.getByTestId("editor-audience-WAITER").getAttribute("data-checked")).toBe("true");
    });
});

describe("LessonEditorView existing lesson", () => {
    it("fills the form from the saved lesson and enables Preview", async () => {
        const { config } = await open(makeEditLesson(LESSON_1, { title: "Saved title", titleAr: "عنوان" }));

        expect((screen.getByTestId("editor-title") as HTMLInputElement).value).toBe("Saved title");
        expect((screen.getByTestId("editor-title-ar") as HTMLInputElement).value).toBe("عنوان");
        expect((screen.getByTestId("editor-save") as HTMLButtonElement).disabled).toBe(true);
        fireEvent.click(screen.getByTestId("editor-preview"));

        expect(config.navigate).toHaveBeenCalledWith(`/admin/learn/manage/${LESSON_1}/preview`);
    });

    it("confirms with the full warning before deleting the lesson", async () => {
        const { api, config } = await open(makeEditLesson(LESSON_1));
        api.deleteLesson.mockResolvedValue(undefined);

        fireEvent.click(screen.getByTestId("editor-delete"));
        expect(
            screen.getByText(
                "Delete this lesson? Its video, quiz and every staff member's progress on it are deleted too."
            )
        ).toBeTruthy();
        fireEvent.click(screen.getByTestId("editor-delete-confirm-confirm"));
        await flushAsync();

        expect(api.deleteLesson).toHaveBeenCalledWith(LESSON_1);
        expect(config.navigate).toHaveBeenCalledWith("/admin/learn/manage", true);
    });

    it("says the lesson was deleted when the server answers 404", async () => {
        const api = makeApi();
        api.fetchLibrary.mockResolvedValue(library);
        api.fetchLesson.mockRejectedValue(new LearningApiError(404, "lesson_not_found", null, "x"));
        render(<EditorAt config={makeConfig(api)} path={`/admin/learn/manage/${LESSON_1}`} />);
        await flushAsync();

        expect(screen.getByText("This lesson was deleted.")).toBeTruthy();
        expect(screen.getByText("Back to lessons")).toBeTruthy();
    });

    it("blocks removing the video from a published lesson that has no steps", async () => {
        await open(
            makeEditLesson(LESSON_1, {
                published: true,
                steps: [],
                video: {
                    id: "v",
                    status: "READY",
                    sizeBytes: 3_145_728,
                    durationSeconds: 75,
                    width: 1280,
                    height: 720,
                },
            })
        );

        expect((screen.getByTestId("editor-video-remove") as HTMLButtonElement).disabled).toBe(true);
        const reason = "A published lesson needs a video or at least one step. Add a step or unpublish first.";
        expect(screen.queryByText(reason)).toBeNull();
        fireEvent.mouseOver(within(screen.getByTestId("editor-video-info")).getByTitle("About Video"));
        expect(await screen.findByText(reason)).toBeTruthy();
        expect(screen.getByTestId("editor-video-details").textContent).toBe("1:15 · 3.0 MB · 1280×720");
    });

    it("renders in Arabic with the form and the dir attributes intact", async () => {
        await act(async () => {
            await i18n.changeLanguage("ar");
        });
        await open(null);

        expect(screen.getByRole("heading", { name: "درس جديد" })).toBeTruthy();
        expect(screen.getByTestId("editor-title").getAttribute("dir")).toBe("ltr");
        expect(screen.getByTestId("editor-title-ar").getAttribute("dir")).toBe("rtl");
    });
});
