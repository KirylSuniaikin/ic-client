import { jest, describe, it, expect, beforeEach, beforeAll, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { StaffAdminTO } from "../types";
import ResetPasswordDrawer from "./ResetPasswordDrawer";
import { copyToClipboard } from "../utils/copyToClipboard";

// jsdom lacks crypto.getRandomValues, which generatePassword needs. Mirrors the stub in
// HireStaffDrawer.test.tsx / generatePassword.test.ts.
beforeAll(function () {
    if (typeof globalThis.crypto === "undefined" || typeof globalThis.crypto.getRandomValues !== "function") {
        const cryptoStub = {
            getRandomValues: (arr: Uint32Array): Uint32Array => {
                for (let i = 0; i < arr.length; i++) {
                    arr[i] = Math.floor(Math.random() * 0xffffffff);
                }
                return arr;
            },
        };
        Object.defineProperty(globalThis, "crypto", { value: cryptoStub, configurable: true });
    }
});

jest.mock("../utils/copyToClipboard");

const mockCopyToClipboard = jest.mocked(copyToClipboard);
const makeResetCode = () => jest.fn<Promise<string>, [number]>();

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

function makeStaff(overrides: Partial<StaffAdminTO> = {}): StaffAdminTO {
    return {
        id: 7,
        username: "casey.cook",
        fullName: "Casey Cook",
        role: StaffRoles.COOK,
        branchId: "branch-1",
        pricePerHour: null,
        enabled: true,
        cprNumber: null,
        basicSalary: null,
        housingAllowance: null,
        transportAllowance: null,
        telegramConnected: false,
        ...overrides,
    };
}

function passwordValue(): string {
    return (screen.getByTestId("reset-password-field").querySelector("input") as HTMLInputElement).value;
}

describe("ResetPasswordDrawer", () => {
    beforeEach(() => jest.clearAllMocks());

    it("arrives with a generated password already filled in", () => {
        render(
            <ResetPasswordDrawer
                open
                target={makeStaff()}
                onClose={jest.fn<void, []>()}
                resetPassword={jest.fn<Promise<void>, [number, string]>()}
                resetWorkstationCode={makeResetCode()}
            />,
        );

        expect(passwordValue().length).toBeGreaterThan(0);
    });

    it("re-rolls the password on Generate", () => {
        render(
            <ResetPasswordDrawer
                open
                target={makeStaff()}
                onClose={jest.fn<void, []>()}
                resetPassword={jest.fn<Promise<void>, [number, string]>()}
                resetWorkstationCode={makeResetCode()}
            />,
        );

        const first = passwordValue();
        fireEvent.click(screen.getByTestId("reset-password-generate"));

        expect(passwordValue()).not.toBe(first);
    });

    it("submits the shown password for the target, then reveals it once", async () => {
        const resetPassword = jest.fn<Promise<void>, [number, string]>().mockResolvedValue(undefined);
        render(
            <ResetPasswordDrawer open target={makeStaff()} onClose={jest.fn<void, []>()} resetPassword={resetPassword} resetWorkstationCode={makeResetCode()} />,
        );

        const shown = passwordValue();
        fireEvent.click(screen.getByTestId("reset-password-submit"));

        await waitFor(() => expect(resetPassword).toHaveBeenCalledWith(7, shown));

        const panel = await screen.findByTestId("reset-password-credentials");
        expect(panel).toBeTruthy();
        expect(screen.getByText("This password will not be shown again.")).toBeTruthy();
    });

    // Says the true thing: a reset does not end the person's current session, because there is
    // no passwordChangedAt and no revocation list. Deactivation is what cuts access.
    it("warns that resetting does not sign the person out", () => {
        render(
            <ResetPasswordDrawer
                open
                target={makeStaff()}
                onClose={jest.fn<void, []>()}
                resetPassword={jest.fn<Promise<void>, [number, string]>()}
                resetWorkstationCode={makeResetCode()}
            />,
        );

        expect(screen.getByText(/does not sign this person out/)).toBeTruthy();
    });

    it("shows the failure inline and keeps the password when the reset is rejected", async () => {
        const resetPassword = jest.fn<Promise<void>, [number, string]>()
            .mockRejectedValue(new Error("Response: 403"));
        render(
            <ResetPasswordDrawer open target={makeStaff()} onClose={jest.fn<void, []>()} resetPassword={resetPassword} resetWorkstationCode={makeResetCode()} />,
        );

        const shown = passwordValue();
        fireEvent.click(screen.getByTestId("reset-password-submit"));

        expect(await screen.findByTestId("reset-password-error")).toBeTruthy();
        expect(passwordValue()).toBe(shown);
        expect(screen.queryByTestId("reset-password-credentials")).toBeNull();
    });

    // The whole point of a one-time reveal: nothing may survive the drawer closing.
    it("keeps no plaintext once closed", () => {
        const { rerender } = render(
            <ResetPasswordDrawer
                open
                target={makeStaff()}
                onClose={jest.fn<void, []>()}
                resetPassword={jest.fn<Promise<void>, [number, string]>()}
                resetWorkstationCode={makeResetCode()}
            />,
        );

        const first = passwordValue();

        rerender(
            <ResetPasswordDrawer
                open={false}
                target={makeStaff()}
                onClose={jest.fn<void, []>()}
                resetPassword={jest.fn<Promise<void>, [number, string]>()}
                resetWorkstationCode={makeResetCode()}
            />,
        );
        rerender(
            <ResetPasswordDrawer
                open
                target={makeStaff()}
                onClose={jest.fn<void, []>()}
                resetPassword={jest.fn<Promise<void>, [number, string]>()}
                resetWorkstationCode={makeResetCode()}
            />,
        );

        expect(passwordValue()).not.toBe(first);
        expect(screen.queryByTestId("reset-password-credentials")).toBeNull();
    });
});

describe("ResetPasswordDrawer for a workstation", () => {
    const workstation = (): StaffAdminTO => makeStaff({
        id: 12, username: "ws-saar-1", fullName: null, role: StaffRoles.WORKSTATION,
    });

    beforeEach(() => {
        jest.clearAllMocks();
        mockCopyToClipboard.mockResolvedValue(undefined);
    });

    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    it("offers no password input, only a server-generated code", () => {
        render(
            <ResetPasswordDrawer
                open
                target={workstation()}
                onClose={jest.fn<void, []>()}
                resetPassword={jest.fn<Promise<void>, [number, string]>()}
                resetWorkstationCode={makeResetCode()}
            />,
        );

        expect(screen.queryByTestId("reset-password-field")).toBeNull();
        expect(screen.queryByTestId("reset-password-generate")).toBeNull();
        expect(screen.getByText("New login code")).toBeTruthy();
        expect(screen.getByTestId("reset-password-code-helper").textContent).toContain("6-digit login code");
        expect(screen.getByTestId("reset-password-submit").textContent).toBe("Generate new code");
    });

    it("asks the server for a code and reveals it once, large, never calling the password reset", async () => {
        const resetPassword = jest.fn<Promise<void>, [number, string]>();
        const resetWorkstationCode = makeResetCode().mockResolvedValue("007310");
        render(
            <ResetPasswordDrawer
                open
                target={workstation()}
                onClose={jest.fn<void, []>()}
                resetPassword={resetPassword}
                resetWorkstationCode={resetWorkstationCode}
            />,
        );

        fireEvent.click(screen.getByTestId("reset-password-submit"));

        await waitFor(() => expect(screen.getByTestId("reset-password-credentials-code").textContent).toBe("007 310"));
        expect(resetWorkstationCode).toHaveBeenCalledWith(12);
        expect(resetPassword).not.toHaveBeenCalled();
        expect(screen.getByText(/This code will not be shown again/)).toBeTruthy();
        await waitFor(() => expect(mockCopyToClipboard).toHaveBeenCalledWith("ws-saar-1 / 007310"));
    });

    it("shows the failure inline and reveals nothing when the server refuses", async () => {
        const resetWorkstationCode = makeResetCode().mockRejectedValue(new Error("Response: 403"));
        render(
            <ResetPasswordDrawer
                open
                target={workstation()}
                onClose={jest.fn<void, []>()}
                resetPassword={jest.fn<Promise<void>, [number, string]>()}
                resetWorkstationCode={resetWorkstationCode}
            />,
        );

        fireEvent.click(screen.getByTestId("reset-password-submit"));

        expect(await screen.findByTestId("reset-password-error")).toBeTruthy();
        expect(screen.queryByTestId("reset-password-credentials")).toBeNull();
    });

    it.each([
        ["phone", true],
        ["PC", false],
    ])("reveals the code on a %s layout", async (_label: string, isPhone: boolean) => {
        stubMatchMedia(isPhone);
        render(
            <ResetPasswordDrawer
                open
                target={workstation()}
                onClose={jest.fn<void, []>()}
                resetPassword={jest.fn<Promise<void>, [number, string]>()}
                resetWorkstationCode={makeResetCode().mockResolvedValue("123456")}
            />,
        );

        fireEvent.click(screen.getByTestId("reset-password-submit"));

        await waitFor(() => expect(screen.getByTestId("reset-password-credentials-code").textContent).toBe("123 456"));
    });
});
