import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import i18n from "../../../../../shared/i18n";

import { KeetaStatusTab } from "./KeetaStatusTab";
import { useKeetaStatus } from "../../hooks/useKeetaStatus";
import { ManagementBranchScopeProvider } from "../../../_shared/context/ManagementBranchScope";
import { fetchKeetaStatus, fetchKeetaSyncs, refreshKeetaToken } from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaRefreshTO } from "../../types";
import { BRANCHES, makeStatus } from "../../keetaFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockFetchStatus = jest.mocked(fetchKeetaStatus);
const mockHistory = jest.mocked(fetchKeetaSyncs);
const mockRefresh = jest.mocked(refreshKeetaToken);

function Harness(): React.JSX.Element | null {
    const keeta = useKeetaStatus();
    return keeta.status ? <KeetaStatusTab status={keeta.status} keeta={keeta} /> : null;
}

async function renderTab(): Promise<HTMLElement> {
    render(
        <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
            <Harness />
        </ManagementBranchScopeProvider>
    );
    return screen.findByTestId("keeta-token-refresh");
}

async function click(button: HTMLElement): Promise<void> {
    await act(async () => {
        fireEvent.click(button);
    });
}

async function answerWith(answer: KeetaRefreshTO): Promise<HTMLElement> {
    mockRefresh.mockResolvedValue(answer);
    const button = await renderTab();
    await click(button);
    return button;
}

beforeEach(() => {
    // Integration, the connection test and the webhooks sit in the Technical card, folded by default; open it.
    window.localStorage.clear();
    window.localStorage.setItem("keetaAdmin.section.technical", "expanded");
    mockFetchStatus.mockReset();
    mockHistory.mockReset();
    mockRefresh.mockReset();
    mockFetchStatus.mockResolvedValue(makeStatus());
    mockHistory.mockResolvedValue([]);
});

afterEach(async () => {
    jest.useRealTimers();
    await i18n.changeLanguage("en");
});

describe("Refresh token: success", () => {
    it("sends one request, toasts, and re-reads the status", async () => {
        mockFetchStatus
            .mockResolvedValueOnce(makeStatus())
            .mockResolvedValueOnce(
                makeStatus({ token: { exists: true, status: "ACTIVE", expiresAt: "2027-01-02T10:20:00", lastRefreshAt: "2026-12-02T08:05:00", lastRefreshError: null } })
            );

        await answerWith({ outcome: "REFRESHED", expiresAt: "2027-01-02T10:20:00" });

        expect(mockRefresh).toHaveBeenCalledTimes(1);
        expect(await screen.findByText("Token refreshed")).toBeTruthy();
        expect(mockFetchStatus).toHaveBeenCalledTimes(2);
        expect(screen.getByTestId("keeta-token-expiry").textContent).toContain("2027-01-02 10:20");
        expect(screen.getByTestId("keeta-integration-card").textContent).toContain("2026-12-02 08:05");
        expect(screen.getByTestId("keeta-token-status").textContent).toContain("Active");
    });
});

describe("Refresh token: in flight", () => {
    it("disables the button, ignores a double click, and re-enables after the answer", async () => {
        let release: (answer: KeetaRefreshTO) => void = () => undefined;
        mockRefresh.mockReturnValue(new Promise<KeetaRefreshTO>(resolve => (release = resolve)));
        const button = await renderTab();

        await click(button);
        await click(button);

        expect((button as HTMLButtonElement).disabled).toBe(true);
        expect(mockRefresh).toHaveBeenCalledTimes(1);

        await act(async () => {
            release({ outcome: "LOCKED_BY_OTHER" });
        });

        expect((button as HTMLButtonElement).disabled).toBe(false);
    });
});

describe("Refresh token: cooldown", () => {
    it("counts down, keeps the button disabled, and then re-enables it", async () => {
        jest.useFakeTimers();
        mockRefresh.mockResolvedValue({ outcome: "RATE_LIMITED", retryAfterSeconds: 3 });
        const button = await renderTab();

        await click(button);

        expect(screen.getByTestId("keeta-token-refresh-notice").textContent).toContain("try again in 3 s");
        expect((button as HTMLButtonElement).disabled).toBe(true);

        act(() => {
            jest.advanceTimersByTime(1000);
        });
        expect(screen.getByTestId("keeta-token-refresh-notice").textContent).toContain("try again in 2 s");

        act(() => {
            jest.advanceTimersByTime(2000);
        });
        expect(screen.queryByTestId("keeta-token-refresh-notice")).toBeNull();
        expect((button as HTMLButtonElement).disabled).toBe(false);
        expect(mockFetchStatus).toHaveBeenCalledTimes(1);
        expect(screen.queryByText("Token refreshed")).toBeNull();
    });

    it("falls back to 60 s when the answer names no seconds", async () => {
        await answerWith({ outcome: "RATE_LIMITED" });

        expect(screen.getByTestId("keeta-token-refresh-notice").textContent).toContain("try again in 60 s");
    });
});

describe("Refresh token: refusals", () => {
    it("shows Keeta's error on FAILED, with no toast and no re-read", async () => {
        const button = await answerWith({ outcome: "FAILED", lastRefreshError: "KeetaApiException: 5000 bad secret" });

        expect(screen.getByTestId("keeta-token-refresh-notice").textContent).toContain(
            "Keeta did not accept the refresh: KeetaApiException: 5000 bad secret"
        );
        expect(screen.queryByText("Token refreshed")).toBeNull();
        expect(mockFetchStatus).toHaveBeenCalledTimes(1);
        expect((button as HTMLButtonElement).disabled).toBe(false);
    });

    it("shows the no-detail wording when FAILED has no error", async () => {
        await answerWith({ outcome: "FAILED", lastRefreshError: null });

        expect(screen.getByTestId("keeta-token-refresh-notice").textContent).toContain("The old authorization is kept.");
    });

    it("tells the owner another refresh is running, and re-enables the button", async () => {
        const button = await answerWith({ outcome: "LOCKED_BY_OTHER" });

        expect(screen.getByTestId("keeta-token-refresh-notice").textContent).toContain("Another token refresh is already running");
        expect((button as HTMLButtonElement).disabled).toBe(false);
    });

    it.each(["DISABLED", "NO_ACTIVE_TOKEN"] as const)("shows the %s outcome wording", async outcome => {
        const button = await answerWith({ outcome });

        const notice = screen.getByTestId("keeta-token-refresh-outcome");
        expect(notice.textContent).toBe(String(i18n.t(`outcomes.${outcome}`, { ns: "keetaAdmin" })));
        expect((button as HTMLButtonElement).disabled).toBe(false);
    });
});

describe("Refresh token: errors", () => {
    it("shows a 403 in words", async () => {
        mockRefresh.mockRejectedValue(new KeetaApiError("Access Denied", 403));
        const button = await renderTab();

        await click(button);

        expect(screen.getByTestId("keeta-token-refresh-notice").textContent).toContain("The token refresh could not be completed: Access Denied");
        expect((button as HTMLButtonElement).disabled).toBe(false);
    });

    it("never shows the raw network error text", async () => {
        mockRefresh.mockRejectedValue(new TypeError("Failed to fetch"));
        const button = await renderTab();

        await click(button);

        const text = screen.getByTestId("keeta-token-refresh-notice").textContent ?? "";
        expect(text).toContain("Could not reach the server");
        expect(text).not.toContain("Failed to fetch");
    });
});

describe("Refresh token: Arabic", () => {
    it("takes the button and the cooldown from the ar file", async () => {
        await i18n.changeLanguage("ar");

        const button = await answerWith({ outcome: "RATE_LIMITED", retryAfterSeconds: 42 });

        expect(button.textContent).toBe("تجديد التفويض");
        expect(screen.getByTestId("keeta-token-refresh-notice").textContent).toBe(
            "تسمح كيتا بتجديد واحد في الدقيقة — حاول مرة أخرى بعد 42 ث"
        );
    });
});
