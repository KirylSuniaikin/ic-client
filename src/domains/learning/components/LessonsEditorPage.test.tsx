import { describe, it, expect, beforeEach, afterEach, jest } from "@jest/globals";
import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import "../../../shared/i18n";
import { StaffRoles } from "../../auth/types";
import { businessLearningContentApi } from "../api";
import { LESSON_1, makeEditLesson, makeLibrary } from "../editor/editorFixtures.testutil";

const mockAuth: { role: StaffRoles | null } = { role: null };
jest.mock("../../auth/context/AuthProvider", () => ({
    useAuth: (): { role: StaffRoles | null } => mockAuth,
}));
jest.mock("../api");

import LessonsEditorPage, { STAFF_AUDIENCES } from "./LessonsEditorPage";

const api = jest.mocked(businessLearningContentApi);

async function showAt(path: string, role: StaffRoles): Promise<void> {
    mockAuth.role = role;
    render(
        <MemoryRouter initialEntries={[path]}>
            <LessonsEditorPage />
        </MemoryRouter>
    );
    await act(async () => {
        await Promise.resolve();
    });
}

beforeEach(() => {
    jest.resetAllMocks();
    api.fetchLibrary.mockResolvedValue(makeLibrary({ lessons: [makeEditLesson(LESSON_1)] }));
    api.fetchLesson.mockResolvedValue(makeEditLesson(LESSON_1));
});
afterEach(cleanup);

describe("LessonsEditorPage", () => {
    it("offers the starter lessons to the owner only", async () => {
        await showAt("/admin/learn/manage", StaffRoles.OWNER);
        expect(screen.getByTestId("editor-seed")).toBeTruthy();
        cleanup();

        await showAt("/admin/learn/manage", StaffRoles.SUPER_MANAGER);
        expect(screen.getByTestId("editor-new-lesson")).toBeTruthy();
        expect(screen.queryByTestId("editor-seed")).toBeNull();
    });

    it("offers only the audiences a person here can have", async () => {
        await showAt(`/admin/learn/manage/${LESSON_1}`, StaffRoles.MANAGER);

        expect(STAFF_AUDIENCES).toEqual(["KITCHEN", "MANAGER", "OWNER"]);
        expect(screen.getByRole("checkbox", { name: "Kitchen" })).toBeTruthy();
        expect(screen.getByRole("checkbox", { name: "Manager" })).toBeTruthy();
        expect(screen.getByRole("checkbox", { name: "Owner" })).toBeTruthy();
        expect(screen.queryByRole("checkbox", { name: "Waiter" })).toBeNull();
        expect(screen.queryByRole("checkbox", { name: "Cashier" })).toBeNull();
        expect(screen.queryByRole("checkbox", { name: "Installer" })).toBeNull();
    });
});
