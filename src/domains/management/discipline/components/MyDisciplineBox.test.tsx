import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import type { UseStaffDisciplineResult } from "../hooks/useStaffDiscipline";
import { makeRecord, makeViolation } from "../testFixtures";
import MyDisciplineBox from "./MyDisciplineBox";

const mockUseMyDiscipline = jest.fn<UseStaffDisciplineResult, [boolean]>();
jest.mock("../hooks/useMyDiscipline", () => ({
    useMyDiscipline: (enabled: boolean) => mockUseMyDiscipline(enabled),
}));

const mockLoggerError = jest.fn();
jest.mock("../../../../shared/utils/logger", () => ({
    logger: { error: (...args: unknown[]) => mockLoggerError(...args) },
}));

const refresh = jest.fn();

function state(overrides: Partial<UseStaffDisciplineResult> = {}): UseStaffDisciplineResult {
    return { record: null, loading: false, error: null, refresh, ...overrides };
}

beforeEach(() => {
    mockUseMyDiscipline.mockReset();
    mockLoggerError.mockReset();
    refresh.mockReset();
});

describe("MyDisciplineBox visibility", () => {
    it.each([
        ["record is null", state()],
        ["loading", state({ loading: true })],
        ["errored", state({ error: "boom" })],
        ["no violations", state({ record: makeRecord() })],
        [
            "only expired or cancelled violations",
            state({
                record: makeRecord({
                    violations: [
                        makeViolation({ id: 1, status: "ACTIVE", expired: true }),
                        makeViolation({ id: 2, status: "CANCELLED" }),
                    ],
                }),
            }),
        ],
    ])("renders nothing when %s", (_name, value) => {
        mockUseMyDiscipline.mockReturnValue(value);

        render(<MyDisciplineBox onOpen={jest.fn()} drawerOpen={false} />);

        expect(screen.queryByTestId("my-discipline-box")).toBeNull();
    });

    it("shows one active violation", () => {
        mockUseMyDiscipline.mockReturnValue(state({ record: makeRecord({ violations: [makeViolation({ id: 5 })] }) }));

        render(<MyDisciplineBox onOpen={jest.fn()} drawerOpen={false} />);

        expect(screen.getByTestId("my-discipline-box")).toBeTruthy();
        expect(screen.getByTestId("box-active-violation-5")).toBeTruthy();
    });

    it("shows one pending violation", () => {
        mockUseMyDiscipline.mockReturnValue(
            state({ record: makeRecord({ violations: [makeViolation({ id: 6, status: "PENDING_EXPLANATION" })] }) }),
        );

        render(<MyDisciplineBox onOpen={jest.fn()} drawerOpen={false} />);

        expect(screen.getByTestId("box-pending-violation-6")).toBeTruthy();
    });
});

describe("MyDisciplineBox interaction", () => {
    beforeEach(() => {
        mockUseMyDiscipline.mockReturnValue(state({ record: makeRecord({ violations: [makeViolation()] }) }));
    });

    it("calls onOpen when tapped", () => {
        const onOpen = jest.fn();
        render(<MyDisciplineBox onOpen={onOpen} drawerOpen={false} />);

        fireEvent.click(screen.getByTestId("my-discipline-box"));

        expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it("calls onOpen from the keyboard", () => {
        const onOpen = jest.fn();
        render(<MyDisciplineBox onOpen={onOpen} drawerOpen={false} />);

        fireEvent.keyDown(screen.getByTestId("my-discipline-box"), { key: "Enter" });

        expect(onOpen).toHaveBeenCalledTimes(1);
    });
});

describe("MyDisciplineBox data handling", () => {
    it("logs the error and stays hidden when the fetch fails", () => {
        mockUseMyDiscipline.mockReturnValue(state({ error: "boom" }));

        render(<MyDisciplineBox onOpen={jest.fn()} drawerOpen={false} />);

        expect(mockLoggerError).toHaveBeenCalled();
    });

    it("re-fetches when the drawer goes from open to closed, and not otherwise", () => {
        mockUseMyDiscipline.mockReturnValue(state());
        const { rerender } = render(<MyDisciplineBox onOpen={jest.fn()} drawerOpen={true} />);
        expect(refresh).not.toHaveBeenCalled();

        rerender(<MyDisciplineBox onOpen={jest.fn()} drawerOpen={false} />);
        expect(refresh).toHaveBeenCalledTimes(1);

        rerender(<MyDisciplineBox onOpen={jest.fn()} drawerOpen={true} />);
        expect(refresh).toHaveBeenCalledTimes(1);
    });
});
