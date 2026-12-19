import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { AuthPage } from "./AuthPage";
import type { AuthContextType } from "../domains/auth/types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts, which now
// exports `initiateAuth` alongside the rest of the API surface (see StaffSummaryContent.test.tsx
// for the same idiom). babel-jest hoists jest.mock() above the imports, so a factory here cannot
// close over anything, including `jest` itself -- the manual mock sidesteps that entirely.
jest.mock("../shared/api/management");

// No manual __mocks__ for AuthProvider exists (see AdminHomePage.test.tsx's identical pattern),
// so this uses Jest's automock and sets useAuth's return value explicitly below.
jest.mock("../domains/auth/context/AuthProvider");

import { initiateAuth } from "../shared/api/management";
import { useAuth } from "../domains/auth/context/AuthProvider";

const mockInitiateAuth = jest.mocked(initiateAuth);
const mockUseAuth = jest.mocked(useAuth);

function authValue(): AuthContextType {
    return {
        branchId: null,
        username: null,
        fullName: null,
        userId: null,
        role: null,
        logout: jest.fn(),
        login: jest.fn(),
        isAuthLoading: false,
    };
}

// AuthPage itself renders nothing that echoes where `navigate` landed -- this probe (rendered
// alongside it, inside the same MemoryRouter) reports the post-navigation location instead.
function LocationProbe(): JSX.Element {
    const location = useLocation();
    return <div data-testid="location-probe" data-pathname={location.pathname} data-search={location.search} />;
}

// AuthPage's <TextField> elements carry no explicit `id`, so MUI's generated <label> has no
// `htmlFor` pairing with the input -- getByLabelText can never match here. Username is the only
// role="textbox" in this form (Password is type="password", which is a different role), so
// getByRole is unambiguous; Password is reached via its DOM type instead, matching the
// `container.querySelectorAll("input")` idiom already used in PurchaseTableRow.test.tsx.
function fillAndSubmitLogin(container: HTMLElement): void {
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "casey" } });
    const passwordInput = container.querySelector('input[type="password"]') as HTMLInputElement;
    fireEvent.change(passwordInput, { target: { value: "secret" } });
    fireEvent.click(screen.getByRole("button", { name: "Login" }));
}

// Unsigned, but structurally valid: jwtDecode only reads the payload segment.
function tokenWithRole(role: string): string {
    const b64 = (o: object): string => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
    return `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: "casey", role })}.sig`;
}

function mockLoginResponse(token: string): void {
    // A fresh Response per call: a body can be read only once, and the retry test submits twice.
    mockInitiateAuth.mockImplementation(async () => new Response(JSON.stringify({ token }), { status: 200 }));
}

const PERSONAL_MISMATCH = "This is a personal account, switch to Personal account";
const WORKSTATION_MISMATCH = "This is a workstation account, switch to Workstation";

function renderWithProbe(): { container: HTMLElement; login: AuthContextType["login"] } {
    const login = jest.fn<void, [string]>();
    mockUseAuth.mockReturnValue({ ...authValue(), login });
    const { container } = render(
        <MemoryRouter initialEntries={["/auth"]}>
            <AuthPage />
            <LocationProbe />
        </MemoryRouter>
    );
    return { container, login };
}

describe("AuthPage", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        localStorage.clear();
        mockUseAuth.mockReturnValue(authValue());
        mockLoginResponse(tokenWithRole("COOK"));
    });

    it("restores the persisted account type on mount", () => {
        localStorage.setItem("login_account_type", "WORKSTATION");
        render(
            <MemoryRouter initialEntries={["/auth"]}>
                <AuthPage />
            </MemoryRouter>
        );
        expect(screen.getByRole("button", { name: "Workstation" }).getAttribute("aria-pressed")).toBe("true");
    });

    it("persists the choice when the selector changes", () => {
        render(
            <MemoryRouter initialEntries={["/auth"]}>
                <AuthPage />
            </MemoryRouter>
        );
        fireEvent.click(screen.getByRole("button", { name: "Workstation" }));
        expect(localStorage.getItem("login_account_type")).toBe("WORKSTATION");
    });

    it.each(["COOK", "MANAGER", "SUPER_MANAGER", "OWNER", "REVIEWER"])(
        "blocks a %s token when Workstation is chosen",
        async role => {
            localStorage.setItem("login_account_type", "WORKSTATION");
            mockLoginResponse(tokenWithRole(role));
            const { container, login } = renderWithProbe();

            fillAndSubmitLogin(container);

            expect(await screen.findByText(PERSONAL_MISMATCH)).not.toBeNull();
            expect(login).not.toHaveBeenCalled();
            expect(localStorage.getItem("jwt_token")).toBeNull();
            expect(screen.getByTestId("location-probe").getAttribute("data-pathname")).toBe("/auth");
        }
    );

    it("blocks a WORKSTATION token when Personal account is chosen", async () => {
        mockLoginResponse(tokenWithRole("WORKSTATION"));
        const { container, login } = renderWithProbe();

        fillAndSubmitLogin(container);

        expect(await screen.findByText(WORKSTATION_MISMATCH)).not.toBeNull();
        expect(login).not.toHaveBeenCalled();
        expect(localStorage.getItem("jwt_token")).toBeNull();
        expect(screen.getByTestId("location-probe").getAttribute("data-pathname")).toBe("/auth");
    });

    it("logs a WORKSTATION token in when Workstation is chosen", async () => {
        localStorage.setItem("login_account_type", "WORKSTATION");
        const token = tokenWithRole("WORKSTATION");
        mockLoginResponse(token);
        const { container, login } = renderWithProbe();

        fillAndSubmitLogin(container);

        await waitFor(() => expect(login).toHaveBeenCalledWith(token));
        expect(localStorage.getItem("jwt_token")).toBe(token);
        expect(screen.getByTestId("location-probe").getAttribute("data-pathname")).toBe("/admin");
    });

    it("rejects an undecodable token without logging in", async () => {
        mockLoginResponse("jwt-token");
        const { container, login } = renderWithProbe();

        fillAndSubmitLogin(container);

        expect(await screen.findByText("Failed to login")).not.toBeNull();
        expect(login).not.toHaveBeenCalled();
        expect(localStorage.getItem("jwt_token")).toBeNull();
        expect(screen.getByTestId("location-probe").getAttribute("data-pathname")).toBe("/auth");
    });

    it("lets the user switch the selector after a mismatch and log in", async () => {
        localStorage.setItem("login_account_type", "WORKSTATION");
        const { container, login } = renderWithProbe();

        fillAndSubmitLogin(container);
        await screen.findByText(PERSONAL_MISMATCH);
        // The form stays locked until the submit handler's `finally` clears `loading`.
        await waitFor(() =>
            expect((screen.getByRole("button", { name: "Personal account" }) as HTMLButtonElement).disabled).toBe(false)
        );

        fireEvent.click(screen.getByRole("button", { name: "Personal account" }));
        fireEvent.click(screen.getByRole("button", { name: "Login" }));

        await waitFor(() => expect(login).toHaveBeenCalledTimes(1));
    });

    // review-feedback-D.md Issue 5: ProtectedRoute.tsx passes the FULL location (including
    // `.search`) into `state.from` when it redirects here -- a successful login must navigate
    // back with that search string intact, or a Telegram deep link's `?taskCardId=...` is
    // silently dropped on the way back to /admin.
    it("preserves the deep link's query string through the login redirect", async () => {
        const { container } = render(
            <MemoryRouter
                initialEntries={[
                    { pathname: "/auth", state: { from: { pathname: "/admin", search: "?taskCardId=42&assigneeId=7" } } },
                ]}
            >
                <AuthPage />
                <LocationProbe />
            </MemoryRouter>
        );

        fillAndSubmitLogin(container);

        await waitFor(() => {
            const probe = screen.getByTestId("location-probe");
            expect(probe.getAttribute("data-pathname")).toBe("/admin");
            expect(probe.getAttribute("data-search")).toBe("?taskCardId=42&assigneeId=7");
        });
    });

    it("opts the staff login surface out of browser auto-translate", () => {
        const { container } = render(
            <MemoryRouter initialEntries={["/auth"]}>
                <AuthPage />
            </MemoryRouter>
        );

        expect(container.querySelector('[translate="no"]')).not.toBeNull();
    });

    it("renders the Login label inside an element so a translator-wrapped text node cannot break unmounting", () => {
        render(
            <MemoryRouter initialEntries={["/auth"]}>
                <AuthPage />
            </MemoryRouter>
        );

        const label = screen.getByText("Login", { selector: "button span" });
        expect(label.tagName).toBe("SPAN");
    });

    it("falls back to /admin with no query string when there is no redirect target to preserve", async () => {
        const { container } = render(
            <MemoryRouter initialEntries={["/auth"]}>
                <AuthPage />
                <LocationProbe />
            </MemoryRouter>
        );

        fillAndSubmitLogin(container);

        await waitFor(() => {
            const probe = screen.getByTestId("location-probe");
            expect(probe.getAttribute("data-pathname")).toBe("/admin");
            expect(probe.getAttribute("data-search")).toBe("");
        });
    });
});
