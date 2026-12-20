import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { CreateWorkstationRequest, CreatedWorkstationTO } from "../types";
import { copyToClipboard } from "../utils/copyToClipboard";

type AuthValue = { role: StaffRoles | null; branchId: string | null };
const mockUseAuth = jest.fn<AuthValue, []>();
jest.mock("../../../auth/context/AuthProvider", () => ({
    useAuth: () => mockUseAuth(),
}));

type Branch = { id: string; externalId: string; branchNo: number; branchName: string; locale: string };
const mockFetchAccessibleBranches = jest.fn<Promise<Branch[]>, [boolean]>();
jest.mock("../../../../shared/api/management", () => ({
    fetchAccessibleBranches: (includeInactive: boolean) => mockFetchAccessibleBranches(includeInactive),
}));

jest.mock("../utils/copyToClipboard");

import CreateWorkstationDrawer from "./CreateWorkstationDrawer";

const mockCopyToClipboard = jest.mocked(copyToClipboard);

const BRANCH_1: Branch = { id: "branch-1", externalId: "ext-1", branchNo: 1, branchName: "Saar", locale: "saar" };
const BRANCH_2: Branch = { id: "branch-2", externalId: "ext-2", branchNo: 2, branchName: "Seef", locale: "seef" };

function created(username: string, loginCode = "042195"): CreatedWorkstationTO {
    return { id: 9, username, fullName: null, role: StaffRoles.WORKSTATION, pricePerHour: null, cprNumber: null, branchId: "branch-1", loginCode };
}

// jsdom has no matchMedia, so useMediaQuery reads false (= desktop) unless a test installs one.
function stubMatchMedia(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches, media: query, onchange: null,
            addListener: (): void => {}, removeListener: (): void => {},
            addEventListener: (): void => {}, removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

const makeCreate = () => jest.fn<Promise<CreatedWorkstationTO>, [CreateWorkstationRequest]>();

describe("CreateWorkstationDrawer", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockUseAuth.mockReturnValue({ role: StaffRoles.MANAGER, branchId: "branch-1" });
        mockFetchAccessibleBranches.mockResolvedValue([]);
        mockCopyToClipboard.mockResolvedValue(undefined);
    });

    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    it("shows the generated-from-branch-name helper before submitting", () => {
        render(<CreateWorkstationDrawer open onClose={jest.fn()} create={makeCreate()} />);

        const helper = screen.getByTestId("create-workstation-helper").textContent ?? "";
        expect(helper).toContain("generated from the branch name");
        expect(helper).toContain("ws-saar-1");
        expect(helper).toContain("will not change if the branch is renamed later");
        expect(screen.queryByTestId("create-workstation-name-fixed")).toBeNull();
    });

    it("has no password input: the server generates the code", () => {
        render(<CreateWorkstationDrawer open onClose={jest.fn()} create={makeCreate()} />);

        expect(screen.queryByLabelText("Password")).toBeNull();
        expect(screen.queryByTestId("create-workstation-generate-password")).toBeNull();
        expect(screen.getByTestId("create-workstation-code-helper").textContent).toContain("6-digit login code");
        expect((screen.getByTestId("create-workstation-submit") as HTMLButtonElement).disabled).toBe(false);
    });

    it("reveals the server's username and 6-digit code once, large, with the fixed-name note", async () => {
        const create = makeCreate().mockResolvedValue(created("ws-saar-1", "042195"));
        render(<CreateWorkstationDrawer open onClose={jest.fn()} create={create} />);

        fireEvent.click(screen.getByTestId("create-workstation-submit"));

        await waitFor(() => expect(screen.getByTestId("create-workstation-credentials")).toBeTruthy());
        expect(create).toHaveBeenCalledWith({});
        expect((screen.getByLabelText("Login") as HTMLInputElement).value).toBe("ws-saar-1");
        // Leading zero kept; grouped for reading aloud.
        expect(screen.getByTestId("create-workstation-credentials-code").textContent).toBe("042 195");
        expect(screen.queryByTestId("create-workstation-credentials-password")).toBeNull();
        expect(screen.getByText(/This code will not be shown again/)).toBeTruthy();
        const note = screen.getByTestId("create-workstation-name-fixed").textContent ?? "";
        expect(note).toContain("This login name is fixed");
        expect(note).toContain("even if the branch is renamed");
        expect(screen.queryByTestId("create-workstation-helper")).toBeNull();
    });

    it("copies the login and the plain code, without the display space", async () => {
        const create = makeCreate().mockResolvedValue(created("ws-saar-1", "042195"));
        render(<CreateWorkstationDrawer open onClose={jest.fn()} create={create} />);

        fireEvent.click(screen.getByTestId("create-workstation-submit"));
        await waitFor(() => expect(screen.getByTestId("create-workstation-credentials")).toBeTruthy());
        mockCopyToClipboard.mockClear();
        fireEvent.click(screen.getByTestId("create-workstation-copy-button"));

        await waitFor(() => expect(mockCopyToClipboard).toHaveBeenCalledWith("ws-saar-1 / 042195"));
        expect(screen.getByTestId("create-workstation-copy-button").textContent).toBe("Copied!");
    });

    it.each([
        ["phone", true],
        ["PC", false],
    ])("shows the code reveal on a %s layout", async (_label: string, isPhone: boolean) => {
        stubMatchMedia(isPhone);
        const create = makeCreate().mockResolvedValue(created("ws-saar-1", "000731"));
        render(<CreateWorkstationDrawer open onClose={jest.fn()} create={create} />);

        fireEvent.click(screen.getByTestId("create-workstation-submit"));

        await waitFor(() => expect(screen.getByTestId("create-workstation-credentials-code").textContent).toBe("000 731"));
        expect(screen.getByTestId("create-workstation-copy-button")).toBeTruthy();
    });

    // The one-time reveal: nothing may survive the drawer closing.
    it("keeps no code once closed and reopened", async () => {
        const create = makeCreate().mockResolvedValue(created("ws-saar-1", "042195"));
        const { rerender } = render(<CreateWorkstationDrawer open onClose={jest.fn()} create={create} />);
        fireEvent.click(screen.getByTestId("create-workstation-submit"));
        await waitFor(() => expect(screen.getByTestId("create-workstation-credentials")).toBeTruthy());

        rerender(<CreateWorkstationDrawer open={false} onClose={jest.fn()} create={create} />);
        rerender(<CreateWorkstationDrawer open onClose={jest.fn()} create={create} />);

        expect(screen.queryByTestId("create-workstation-credentials-code")).toBeNull();
        expect(screen.getByTestId("create-workstation-submit")).toBeTruthy();
    });

    it("displays the Arabic-fallback username verbatim", async () => {
        const create = makeCreate().mockResolvedValue(created("ws-branch3-1"));
        render(<CreateWorkstationDrawer open onClose={jest.fn()} create={create} />);

        fireEvent.click(screen.getByTestId("create-workstation-submit"));

        await waitFor(() => expect(screen.getByTestId("create-workstation-credentials")).toBeTruthy());
        expect((screen.getByLabelText("Login") as HTMLInputElement).value).toBe("ws-branch3-1");
    });

    it("renders no branch select for a MANAGER", () => {
        render(<CreateWorkstationDrawer open onClose={jest.fn()} create={makeCreate()} />);

        expect(screen.queryByTestId("create-workstation-branch-select")).toBeNull();
        expect(mockFetchAccessibleBranches).not.toHaveBeenCalled();
    });

    it("renders a branch select for a city role and sends the chosen branch", async () => {
        mockUseAuth.mockReturnValue({ role: StaffRoles.OWNER, branchId: "branch-1" });
        mockFetchAccessibleBranches.mockResolvedValue([BRANCH_1, BRANCH_2]);
        const create = makeCreate().mockResolvedValue(created("ws-saar-1"));

        render(<CreateWorkstationDrawer open onClose={jest.fn()} create={create} defaultBranchId="branch-2" />);

        await waitFor(() => expect(screen.getByTestId("create-workstation-branch-select")).toBeTruthy());
        expect(mockFetchAccessibleBranches).toHaveBeenCalledWith(false);
        await waitFor(() => expect((screen.getByTestId("create-workstation-submit") as HTMLButtonElement).disabled).toBe(false));
        fireEvent.click(screen.getByTestId("create-workstation-submit"));

        await waitFor(() => expect(create).toHaveBeenCalledWith({ branchId: "branch-2" }));
    });

    it("surfaces a failure and stays on the form", async () => {
        const create = makeCreate().mockRejectedValue(new Error("HTTP 409"));
        render(<CreateWorkstationDrawer open onClose={jest.fn()} create={create} />);

        fireEvent.click(screen.getByTestId("create-workstation-submit"));

        await waitFor(() => expect(screen.getByTestId("create-workstation-error")).toBeTruthy());
        expect(screen.queryByTestId("create-workstation-credentials")).toBeNull();
    });
});
