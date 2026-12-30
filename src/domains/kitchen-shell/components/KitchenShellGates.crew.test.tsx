import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, act } from "@testing-library/react";
import { KitchenShellGates } from "./KitchenShellGates";
import { UpdateRequiredScreen } from "./UpdateRequiredScreen";
import { fetchAppVersionStatus } from "../../../shared/api/appVersion";
import { KITCHEN_SHELL_COPY } from "../copy";

let mockRole: string | null = null;

jest.mock("../../../shared/platform/crewShell", () => ({ isCrewShell: () => true }));
jest.mock("../../auth/context/AuthProvider", () => ({
    useAuth: () => ({ role: mockRole, logout: () => undefined }),
}));

const fetchMock = jest.fn<Promise<{ ok: boolean; json: () => Promise<unknown> }>, [string, RequestInit]>();

beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({ ok: true, json: () => Promise.resolve({ status: "OK" }) });
    global.fetch = fetchMock as unknown as typeof fetch;
    localStorage.clear();
    localStorage.setItem("jwt_token", "t");
});

async function renderGates(role: string | null): Promise<void> {
    mockRole = role;
    await act(async () => {
        render(<KitchenShellGates><div>app</div></KitchenShellGates>);
    });
}

describe("the gates in IC Crew", () => {
    it.each(["COOK", "MANAGER", "SUPER_MANAGER", "OWNER", "CONTENT_CREATOR", null])("lets %s in", async (role) => {
        await renderGates(role);

        expect(screen.getByText("app")).toBeTruthy();
        expect(localStorage.getItem("jwt_token")).toBe("t");
    });

    it("refuses a workstation account and drops its token", async () => {
        await renderGates("WORKSTATION");

        expect(screen.queryByText("app")).toBeNull();
        expect(screen.getByText(KITCHEN_SHELL_COPY.personalOnly.title)).toBeTruthy();
        expect(localStorage.getItem("jwt_token")).toBeNull();
    });

    it("asks the server about the crew version", async () => {
        await fetchAppVersionStatus();

        const headers = fetchMock.mock.calls[0][1].headers as Headers;
        expect(headers.get("X-Client-Platform")).toBe("crew");
        expect(headers.get("X-App-Version")).toBe("1.1.1");
    });

    it("names IC Crew on the update screen", () => {
        render(<UpdateRequiredScreen minSupportedVersion="1.1.0" storeUrl={null} />);

        expect(screen.getByText(KITCHEN_SHELL_COPY.updateRequired.crewBody)).toBeTruthy();
    });
});
