import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { CreateWorkstationRequest, CreatedWorkstationTO } from "../types";
import { copyToClipboard } from "../utils/copyToClipboard";

// jsdom lacks crypto.getRandomValues (used by generatePassword); same stub as HireStaffDrawer.test.
beforeAll(function () {
    if (typeof globalThis.crypto === "undefined" || typeof globalThis.crypto.getRandomValues !== "function") {
        const cryptoStub = {
            getRandomValues: (arr: Uint32Array): Uint32Array => {
                for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 0xffffffff);
                return arr;
            },
        };
        Object.defineProperty(globalThis, "crypto", { value: cryptoStub, configurable: true });
    }
});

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

function created(username: string): CreatedWorkstationTO {
    return { id: 9, username, fullName: null, role: StaffRoles.WORKSTATION, pricePerHour: null, cprNumber: null, branchId: "branch-1" };
}

const makeCreate = () => jest.fn<Promise<CreatedWorkstationTO>, [CreateWorkstationRequest]>();

describe("CreateWorkstationDrawer", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockUseAuth.mockReturnValue({ role: StaffRoles.MANAGER, branchId: "branch-1" });
        mockFetchAccessibleBranches.mockResolvedValue([]);
        mockCopyToClipboard.mockResolvedValue(undefined);
    });

    it("shows the generated-from-branch-name helper before submitting", () => {
        render(<CreateWorkstationDrawer open onClose={jest.fn()} create={makeCreate()} />);

        const helper = screen.getByTestId("create-workstation-helper").textContent ?? "";
        expect(helper).toContain("generated from the branch name");
        expect(helper).toContain("ws-saar-1");
        expect(helper).toContain("will not change if the branch is renamed later");
        expect(screen.queryByTestId("create-workstation-name-fixed")).toBeNull();
    });

    it("reveals the server's username, the password once, and the fixed-name note", async () => {
        const create = makeCreate().mockResolvedValue(created("ws-saar-1"));
        render(<CreateWorkstationDrawer open onClose={jest.fn()} create={create} />);

        fireEvent.change(screen.getByLabelText("Password"), { target: { value: "s3cretPW" } });
        fireEvent.click(screen.getByTestId("create-workstation-submit"));

        await waitFor(() => expect(screen.getByTestId("create-workstation-credentials")).toBeTruthy());
        expect(create).toHaveBeenCalledWith({ password: "s3cretPW" });
        expect((screen.getByLabelText("Login") as HTMLInputElement).value).toBe("ws-saar-1");
        expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe("s3cretPW");
        expect(screen.getByText(/will not be shown again/i)).toBeTruthy();
        const note = screen.getByTestId("create-workstation-name-fixed").textContent ?? "";
        expect(note).toContain("This login name is fixed");
        expect(note).toContain("even if the branch is renamed");
        expect(screen.queryByTestId("create-workstation-helper")).toBeNull();
    });

    it("displays the Arabic-fallback username verbatim", async () => {
        const create = makeCreate().mockResolvedValue(created("ws-branch3-1"));
        render(<CreateWorkstationDrawer open onClose={jest.fn()} create={create} />);

        fireEvent.change(screen.getByLabelText("Password"), { target: { value: "pw" } });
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
        fireEvent.change(screen.getByLabelText("Password"), { target: { value: "pw" } });
        await waitFor(() => expect((screen.getByTestId("create-workstation-submit") as HTMLButtonElement).disabled).toBe(false));
        fireEvent.click(screen.getByTestId("create-workstation-submit"));

        await waitFor(() => expect(create).toHaveBeenCalledWith({ password: "pw", branchId: "branch-2" }));
    });

    it("generates a password and keeps submit disabled while the password is empty", () => {
        render(<CreateWorkstationDrawer open onClose={jest.fn()} create={makeCreate()} />);

        expect((screen.getByTestId("create-workstation-submit") as HTMLButtonElement).disabled).toBe(true);
        fireEvent.click(screen.getByTestId("create-workstation-generate-password"));
        expect((screen.getByLabelText("Password") as HTMLInputElement).value.length).toBeGreaterThan(0);
        expect((screen.getByTestId("create-workstation-submit") as HTMLButtonElement).disabled).toBe(false);
    });

    it("surfaces a failure without clearing the password", async () => {
        const create = makeCreate().mockRejectedValue(new Error("HTTP 409"));
        render(<CreateWorkstationDrawer open onClose={jest.fn()} create={create} />);

        fireEvent.change(screen.getByLabelText("Password"), { target: { value: "pw" } });
        fireEvent.click(screen.getByTestId("create-workstation-submit"));

        await waitFor(() => expect(screen.getByTestId("create-workstation-error")).toBeTruthy());
        expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe("pw");
    });
});
