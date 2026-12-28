import { describe, it, expect, beforeEach, afterEach, jest } from "@jest/globals";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StaffRoles } from "../../auth/types";
import { makeRouterWrapper, newLocationLog } from "../learnTestUtils.testutil";
import type { LocationLog } from "../learnTestUtils.testutil";

const mockAuth: { role: StaffRoles | null } = { role: null };
jest.mock("../../auth/context/AuthProvider", () => ({
    useAuth: (): { role: StaffRoles | null } => mockAuth,
}));

// The pages have their own tests; here only which one the address and the role lead to.
jest.mock("./LearnPage", () => ({
    __esModule: true,
    default: ({ onExit }: { onExit: () => void }): JSX.Element => (
        <button type="button" data-testid="learn-page" onClick={onExit}>
            exit
        </button>
    ),
}));
jest.mock("./LessonsEditorPage", () => ({
    __esModule: true,
    default: (): JSX.Element => <div data-testid="lessons-editor" />,
}));

import { LearnScreen } from "./LearnScreen";

function showAt(path: string, role: StaffRoles | null): LocationLog {
    mockAuth.role = role;
    const log = newLocationLog();
    const Wrapper = makeRouterWrapper([path], log);
    render(
        <Wrapper>
            <LearnScreen />
        </Wrapper>
    );
    return log;
}

const lastOf = (log: LocationLog): LocationLog["entries"][number] => log.entries[log.entries.length - 1];

beforeEach(() => {
    mockAuth.role = null;
});
afterEach(cleanup);

describe("LearnScreen", () => {
    it.each(["/admin", "/admin/learning", "/admin/orders"])("renders nothing at %s", (path) => {
        const log = showAt(path, StaffRoles.OWNER);

        expect(screen.queryByTestId("learn-screen")).toBeNull();
        expect(lastOf(log).pathname).toBe(path);
    });

    it.each([StaffRoles.COOK, StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])(
        "opens Learn for %s",
        (role) => {
            const log = showAt("/admin/learn/done", role);

            expect(screen.getByTestId("learn-screen")).toBeTruthy();
            expect(screen.getByTestId("learn-page")).toBeTruthy();
            expect(screen.queryByTestId("lessons-editor")).toBeNull();
            expect(lastOf(log).pathname).toBe("/admin/learn/done");
        }
    );

    it.each([StaffRoles.WORKSTATION, StaffRoles.REVIEWER, null])(
        "sends %s back to the staff home, replacing the address",
        (role) => {
            const log = showAt("/admin/learn", role);

            expect(screen.queryByTestId("learn-screen")).toBeNull();
            expect(lastOf(log).pathname).toBe("/admin");
            expect(lastOf(log).navigationType).toBe("REPLACE");
        }
    );

    it.each([StaffRoles.WORKSTATION, StaffRoles.REVIEWER])("keeps %s out of the editor address too", (role) => {
        const log = showAt("/admin/learn/manage", role);

        expect(screen.queryByTestId("lessons-editor")).toBeNull();
        expect(lastOf(log).pathname).toBe("/admin");
    });

    it.each(["/admin/learn/manage", "/admin/learn/manage/new", "/admin/learn/manage/abc/preview"])(
        "shows the lesson editor at %s",
        (path) => {
            showAt(path, StaffRoles.OWNER);

            expect(screen.getByTestId("lessons-editor")).toBeTruthy();
            expect(screen.queryByTestId("learn-page")).toBeNull();
        }
    );

    it("closes to the staff home, replacing the address", () => {
        const log = showAt("/admin/learn", StaffRoles.COOK);

        fireEvent.click(screen.getByTestId("learn-page"));

        expect(screen.queryByTestId("learn-screen")).toBeNull();
        expect(lastOf(log).pathname).toBe("/admin");
        expect(lastOf(log).navigationType).toBe("REPLACE");
    });

    it("keeps the staff screens left to right", () => {
        showAt("/admin/learn", StaffRoles.MANAGER);

        expect(screen.getByTestId("learn-screen").closest("[dir]")?.getAttribute("dir")).toBe("ltr");
    });
});
