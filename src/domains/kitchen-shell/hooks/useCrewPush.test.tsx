import React from "react";
import { render, act } from "@testing-library/react";
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { MemoryRouter, useLocation } from "react-router-dom";

const mockRegister = jest.fn<Promise<void>, []>();
let mockNavigator: ((path: string) => void) | null = null;
jest.mock("../../../shared/platform/crewPush", () => ({
    registerCrewPushDevice: () => mockRegister(),
    setCrewNotificationNavigator: (next: (path: string) => void) => {
        mockNavigator = next;
        return () => {
            mockNavigator = null;
        };
    },
}));

import { useCrewPush } from "./useCrewPush";

function Harness({ userId }: { userId: number | null }): React.JSX.Element {
    useCrewPush(userId);
    const location = useLocation();
    return <span data-testid="where">{location.pathname + location.search}</span>;
}

beforeEach(() => {
    mockRegister.mockReset().mockResolvedValue(undefined);
    mockNavigator = null;
});

describe("useCrewPush", () => {
    it("registers the phone only once someone is signed in", () => {
        const { rerender } = render(<MemoryRouter><Harness userId={null} /></MemoryRouter>);
        expect(mockRegister).not.toHaveBeenCalled();

        rerender(<MemoryRouter><Harness userId={7} /></MemoryRouter>);
        expect(mockRegister).toHaveBeenCalledTimes(1);
    });

    it("routes a tapped notification inside the app and lets go on unmount", () => {
        const { getByTestId, unmount } = render(
            <MemoryRouter initialEntries={["/admin"]}><Harness userId={7} /></MemoryRouter>);

        act(() => mockNavigator?.("/admin?taskCardId=5"));
        expect(getByTestId("where").textContent).toBe("/admin?taskCardId=5");

        unmount();
        expect(mockNavigator).toBeNull();
    });
});
