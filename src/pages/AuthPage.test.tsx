import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { AuthPage } from "./AuthPage";
import type { AuthContextType } from "../domains/auth/types";
import type { AccountType } from "../domains/auth/accountType";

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
// getByRole is unambiguous; Password is reached via its DOM type instead.
function passwordInput(container: HTMLElement): HTMLInputElement {
    const input = container.querySelector('input[type="password"]');
    if (!(input instanceof HTMLInputElement)) throw new Error("password input not rendered");
    return input;
}

// Six digits, so it is accepted by the Workstation code field as well as the Personal password field.
function fillAndSubmitLogin(container: HTMLElement): void {
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "casey" } });
    fireEvent.change(passwordInput(container), { target: { value: "042195" } });
    fireEvent.click(screen.getByRole("button", { name: "Login" }));
}

function loginButton(): HTMLButtonElement {
    return screen.getByRole("button", { name: "Login" }) as HTMLButtonElement;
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

const PERSONAL_MISMATCH = "This is a personal account. Go back and choose Personal account.";
const WORKSTATION_MISMATCH = "This is a workstation account. Go back and choose Workstation.";

function renderPage(
    options: { fixedAccountType?: AccountType; initialEntries?: React.ComponentProps<typeof MemoryRouter>["initialEntries"] } = {}
): { container: HTMLElement; login: AuthContextType["login"] } {
    const login = jest.fn<void, [string]>();
    mockUseAuth.mockReturnValue({ ...authValue(), login });
    const { container } = render(
        <MemoryRouter initialEntries={options.initialEntries ?? ["/auth"]}>
            <AuthPage fixedAccountType={options.fixedAccountType} />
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

    describe("two-step flow", () => {
        it("shows only the chooser when nothing is stored", () => {
            renderPage();
            expect(screen.getByText("How are you signing in?")).not.toBeNull();
            expect(screen.getByRole("button", { name: "Workstation" })).not.toBeNull();
            expect(screen.getByRole("button", { name: "Personal account" })).not.toBeNull();
            expect(screen.queryByRole("textbox")).toBeNull();
            expect(screen.queryByText("Login", { selector: "button span" })).toBeNull();
        });

        it("shows step 1 when the stored value is garbage", () => {
            localStorage.setItem("login_account_type", "nonsense");
            renderPage();
            expect(screen.getByText("How are you signing in?")).not.toBeNull();
        });

        it("opens straight on the form for a stored type", () => {
            localStorage.setItem("login_account_type", "WORKSTATION");
            renderPage();
            expect(screen.queryByText("How are you signing in?")).toBeNull();
            expect(screen.getByRole("textbox")).not.toBeNull();
            expect(screen.getByText("Workstation")).not.toBeNull();
            expect(screen.getByRole("button", { name: "Change" })).not.toBeNull();
        });

        it("persists the choice and moves to the form", () => {
            renderPage();
            fireEvent.click(screen.getByRole("button", { name: "Workstation" }));
            expect(localStorage.getItem("login_account_type")).toBe("WORKSTATION");
            expect(screen.getByRole("textbox")).not.toBeNull();
            expect(screen.getByRole("button", { name: "Change" })).not.toBeNull();
        });

        it("still moves to the form when storage is blocked", () => {
            const getSpy = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
                throw new Error("blocked");
            });
            const setSpy = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
                throw new Error("blocked");
            });
            try {
                renderPage();
                expect(screen.getByText("How are you signing in?")).not.toBeNull();
                fireEvent.click(screen.getByRole("button", { name: "Workstation" }));
                expect(screen.getByRole("textbox")).not.toBeNull();
                expect(screen.getByRole("button", { name: "Change" })).not.toBeNull();
            } finally {
                getSpy.mockRestore();
                setSpy.mockRestore();
            }
        });

        it("Change returns to step 1, keeps the username, clears the password and the alert, keeps the stored choice", async () => {
            localStorage.setItem("login_account_type", "WORKSTATION");
            mockLoginResponse(tokenWithRole("COOK"));
            const { container } = renderPage();
            fillAndSubmitLogin(container);
            await screen.findByRole("alert");

            fireEvent.click(screen.getByRole("button", { name: "Change" }));
            expect(screen.getByText("How are you signing in?")).not.toBeNull();
            expect(screen.queryByRole("alert")).toBeNull();
            expect(localStorage.getItem("login_account_type")).toBe("WORKSTATION");

            fireEvent.click(screen.getByRole("button", { name: "Personal account" }));
            expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("casey");
            expect(passwordInput(container).value).toBe("");
        });
    });

    it.each(["COOK", "MANAGER", "SUPER_MANAGER", "OWNER", "REVIEWER"])(
        "blocks a %s token when Workstation is chosen",
        async role => {
            localStorage.setItem("login_account_type", "WORKSTATION");
            mockLoginResponse(tokenWithRole(role));
            const { container, login } = renderPage();

            fillAndSubmitLogin(container);

            const alert = await screen.findByRole("alert");
            expect((alert.textContent ?? "").trim()).toBe(PERSONAL_MISMATCH);
            expect(login).not.toHaveBeenCalled();
            expect(localStorage.getItem("jwt_token")).toBeNull();
            expect(screen.getByTestId("location-probe").getAttribute("data-pathname")).toBe("/auth");
        }
    );

    it("blocks a WORKSTATION token when Personal account is chosen", async () => {
        localStorage.setItem("login_account_type", "PERSONAL");
        mockLoginResponse(tokenWithRole("WORKSTATION"));
        const { container, login } = renderPage();

        fillAndSubmitLogin(container);

        const alert = await screen.findByRole("alert");
        expect((alert.textContent ?? "").trim()).toBe(WORKSTATION_MISMATCH);
        expect(login).not.toHaveBeenCalled();
        expect(localStorage.getItem("jwt_token")).toBeNull();
        expect(screen.getByTestId("location-probe").getAttribute("data-pathname")).toBe("/auth");
    });

    it("logs a WORKSTATION token in when Workstation is chosen", async () => {
        localStorage.setItem("login_account_type", "WORKSTATION");
        const token = tokenWithRole("WORKSTATION");
        mockLoginResponse(token);
        const { container, login } = renderPage();

        fillAndSubmitLogin(container);

        await waitFor(() => expect(login).toHaveBeenCalledWith(token));
        expect(localStorage.getItem("jwt_token")).toBe(token);
        expect(screen.getByTestId("location-probe").getAttribute("data-pathname")).toBe("/admin");
    });

    it("rejects an undecodable token without logging in", async () => {
        localStorage.setItem("login_account_type", "PERSONAL");
        mockLoginResponse("jwt-token");
        const { container, login } = renderPage();

        fillAndSubmitLogin(container);

        expect(await screen.findByText("Failed to login")).not.toBeNull();
        expect(login).not.toHaveBeenCalled();
        expect(localStorage.getItem("jwt_token")).toBeNull();
        expect(screen.getByTestId("location-probe").getAttribute("data-pathname")).toBe("/auth");
    });

    it("lets the user go back after a mismatch, choose the other type and log in", async () => {
        localStorage.setItem("login_account_type", "WORKSTATION");
        const { container, login } = renderPage();

        fillAndSubmitLogin(container);
        await screen.findByRole("alert");
        await waitFor(() => expect((screen.getByRole("button", { name: "Change" }) as HTMLButtonElement).disabled).toBe(false));

        fireEvent.click(screen.getByRole("button", { name: "Change" }));
        fireEvent.click(screen.getByRole("button", { name: "Personal account" }));
        fireEvent.change(passwordInput(container), { target: { value: "secret" } });
        fireEvent.click(screen.getByRole("button", { name: "Login" }));

        await waitFor(() => expect(login).toHaveBeenCalledTimes(1));
    });

    it("keeps Change inactive while a login request is in flight", async () => {
        localStorage.setItem("login_account_type", "WORKSTATION");
        mockInitiateAuth.mockImplementation(() => new Promise<Response>(() => undefined));
        const { container } = renderPage();

        fillAndSubmitLogin(container);

        const change = await screen.findByRole("button", { name: "Change" });
        await waitFor(() => expect((change as HTMLButtonElement).disabled).toBe(true));
        fireEvent.click(change);
        expect(screen.queryByText("How are you signing in?")).toBeNull();
    });

    // ProtectedRoute.tsx passes the FULL location (including `.search`) into `state.from`
    // when it redirects here -- a successful login must navigate back with that search string
    // intact, or a Telegram deep link's `?taskCardId=...` is silently dropped on the way to /admin.
    it("preserves the deep link's query string through the login redirect", async () => {
        localStorage.setItem("login_account_type", "PERSONAL");
        const { container } = renderPage({
            initialEntries: [
                { pathname: "/auth", state: { from: { pathname: "/admin", search: "?taskCardId=42&assigneeId=7" } } },
            ],
        });

        fillAndSubmitLogin(container);

        await waitFor(() => {
            const probe = screen.getByTestId("location-probe");
            expect(probe.getAttribute("data-pathname")).toBe("/admin");
            expect(probe.getAttribute("data-search")).toBe("?taskCardId=42&assigneeId=7");
        });
    });

    it("stops the keyboard from capitalising or correcting the case-sensitive username", () => {
        renderPage({ fixedAccountType: "PERSONAL" });
        const username = screen.getByRole("textbox");
        expect(username.getAttribute("autocapitalize")).toBe("none");
        expect(username.getAttribute("autocorrect")).toBe("off");
        expect(username.getAttribute("spellcheck")).toBe("false");
    });

    it("opts the staff login surface out of browser auto-translate", () => {
        const { container } = renderPage();
        expect(container.querySelector('[translate="no"]')).not.toBeNull();
    });

    it("renders the Login label inside an element so a translator-wrapped text node cannot break unmounting", () => {
        localStorage.setItem("login_account_type", "PERSONAL");
        renderPage();

        const label = screen.getByText("Login", { selector: "button span" });
        expect(label.tagName).toBe("SPAN");
    });

    it("falls back to /admin with no query string when there is no redirect target to preserve", async () => {
        localStorage.setItem("login_account_type", "PERSONAL");
        const { container } = renderPage();

        fillAndSubmitLogin(container);

        await waitFor(() => {
            const probe = screen.getByTestId("location-probe");
            expect(probe.getAttribute("data-pathname")).toBe("/admin");
            expect(probe.getAttribute("data-search")).toBe("");
        });
    });

    describe("workstation login code", () => {
        it("asks for a numeric code, labelled just \"Code\", instead of a password", () => {
            localStorage.setItem("login_account_type", "WORKSTATION");
            renderPage();

            const input = screen.getByTestId("login-code-input") as HTMLInputElement;
            expect(screen.getByText("Code", { selector: "label *, label" })).not.toBeNull();
            expect(screen.queryByText(/6-digit/i)).toBeNull();
            expect(screen.queryByText(/No code yet/i)).toBeNull();
            expect(input.getAttribute("inputmode")).toBe("numeric");
            expect(input.getAttribute("pattern")).toBe("[0-9]*");
            expect(input.getAttribute("maxlength")).toBe("6");
            expect(input.getAttribute("autocomplete")).toBe("off");
            expect(input.type).toBe("password");
        });

        it("drops anything that is not a digit and stops at six", () => {
            localStorage.setItem("login_account_type", "WORKSTATION");
            renderPage();
            const input = screen.getByTestId("login-code-input") as HTMLInputElement;

            fireEvent.change(input, { target: { value: "04a2-1 95789" } });

            expect(input.value).toBe("042195");
        });

        it("keeps Login disabled until all six digits are in, then sends them as the password", async () => {
            localStorage.setItem("login_account_type", "WORKSTATION");
            mockLoginResponse(tokenWithRole("WORKSTATION"));
            const { login } = renderPage();
            fireEvent.change(screen.getByRole("textbox"), { target: { value: "ws-saar-1" } });
            const input = screen.getByTestId("login-code-input") as HTMLInputElement;

            fireEvent.change(input, { target: { value: "04219" } });
            expect(loginButton().disabled).toBe(true);
            fireEvent.change(input, { target: { value: "042195" } });
            expect(loginButton().disabled).toBe(false);
            fireEvent.click(loginButton());

            await waitFor(() => expect(mockInitiateAuth).toHaveBeenCalledWith({ username: "ws-saar-1", password: "042195" }));
            await waitFor(() => expect(login).toHaveBeenCalled());
        });

        it("keeps the free-text password field for a Personal account", () => {
            localStorage.setItem("login_account_type", "PERSONAL");
            const { container } = renderPage();

            expect(screen.queryByTestId("login-code-input")).toBeNull();
            fireEvent.change(screen.getByRole("textbox"), { target: { value: "casey" } });
            fireEvent.change(passwordInput(container), { target: { value: "s3cret pass!" } });

            expect(passwordInput(container).value).toBe("s3cret pass!");
            expect(loginButton().disabled).toBe(false);
        });

        it.each([
            ["WORKSTATION", "Wrong username or code"],
            ["PERSONAL", "Wrong username or password"],
        ] as const)("says the credentials are wrong when the server answers an empty 401 (%s)", async (type, message) => {
            localStorage.setItem("login_account_type", type);
            mockInitiateAuth.mockImplementation(async () => new Response(null, { status: 401 }));
            const { container, login } = renderPage();

            fillAndSubmitLogin(container);

            expect(await screen.findByText(message)).not.toBeNull();
            expect(login).not.toHaveBeenCalled();
        });

        it("shows the server's message when sign-in is throttled", async () => {
            localStorage.setItem("login_account_type", "WORKSTATION");
            mockInitiateAuth.mockImplementation(async () => new Response(
                JSON.stringify({ message: "Too many sign-in attempts. Try again later." }),
                { status: 429, headers: { "Retry-After": "900" } },
            ));
            const { container, login } = renderPage();

            fillAndSubmitLogin(container);

            expect(await screen.findByText("Too many sign-in attempts. Try again later.")).not.toBeNull();
            expect(login).not.toHaveBeenCalled();
        });
    });

    describe("fixedAccountType", () => {
        it("skips step 1, shows no account-type label or Change control and ignores storage", () => {
            localStorage.setItem("login_account_type", "PERSONAL");
            const setSpy = jest.spyOn(Storage.prototype, "setItem");
            const getSpy = jest.spyOn(Storage.prototype, "getItem");
            try {
                renderPage({ fixedAccountType: "WORKSTATION" });
                expect(screen.queryByText("How are you signing in?")).toBeNull();
                expect(screen.getByRole("textbox")).not.toBeNull();
                expect(screen.queryByText("Workstation")).toBeNull();
                expect(screen.queryByRole("button", { name: "Change" })).toBeNull();
                expect(setSpy).not.toHaveBeenCalled();
                expect(getSpy).not.toHaveBeenCalledWith("login_account_type");
            } finally {
                setSpy.mockRestore();
                getSpy.mockRestore();
            }
        });

        it("still blocks a mismatching account", async () => {
            mockLoginResponse(tokenWithRole("COOK"));
            const { container, login } = renderPage({ fixedAccountType: "WORKSTATION" });

            fillAndSubmitLogin(container);

            const alert = await screen.findByRole("alert");
            expect((alert.textContent ?? "").trim()).toBe("This is a personal account. This app is for workstation accounts only.");
            expect(login).not.toHaveBeenCalled();
            expect(localStorage.getItem("jwt_token")).toBeNull();
        });

        it("tells a workstation account that the app is for personal accounts", async () => {
            mockLoginResponse(tokenWithRole("WORKSTATION"));
            const { container, login } = renderPage({ fixedAccountType: "PERSONAL" });

            fillAndSubmitLogin(container);

            const alert = await screen.findByRole("alert");
            expect((alert.textContent ?? "").trim()).toBe("This is a workstation account. This app is for personal accounts only.");
            expect(login).not.toHaveBeenCalled();
        });
    });
});
