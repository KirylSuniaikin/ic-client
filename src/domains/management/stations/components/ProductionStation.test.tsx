import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { makeOrder, makeUnit } from "../testFixtures";
import type { ProductionStage, ProductionStationProps, StationOrder, StationUnit } from "../types";
import ProductionStation from "./ProductionStation";

const advance = jest.fn<Promise<void>, [StationUnit]>();
const undo = jest.fn<Promise<void>, [StationUnit]>();
const remake = jest.fn<Promise<void>, [StationUnit]>();
const allDone = jest.fn<Promise<void>, [StationOrder, ProductionStage]>();
const dismiss = jest.fn<Promise<void>, [StationUnit]>();

function props(overrides: Partial<ProductionStationProps> = {}): ProductionStationProps {
    return {
        station: "DOUGH",
        tickets: [makeOrder({ units: [makeUnit({ unitId: 1 })] })],
        advance, undo, remake, allDone, dismiss,
        doughWidget: null,
        ...overrides,
    };
}

function stubMatchMedia(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches, media: query, onchange: null,
            addListener: (): void => {}, removeListener: (): void => {},
            addEventListener: (): void => {}, removeEventListener: (): void => {}, dispatchEvent: (): boolean => false,
        }),
    });
}

describe("ProductionStation", () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.clearAllMocks();
        advance.mockResolvedValue(undefined);
        undo.mockResolvedValue(undefined);
        remake.mockResolvedValue(undefined);
        allDone.mockResolvedValue(undefined);
        dismiss.mockResolvedValue(undefined);
    });
    afterEach(() => { jest.useRealTimers(); });

    describe("dough widget", () => {
        it("renders the widget on Dough", () => {
            render(<ProductionStation {...props({ doughWidget: <div data-testid="dw" /> })} />);

            expect(screen.getByTestId("dw")).toBeTruthy();
        });

        it.each(["MAKELINE", "PACKING"] as const)("does not render the widget on %s", station => {
            render(<ProductionStation {...props({ station, doughWidget: <div data-testid="dw" /> })} />);

            expect(screen.queryByTestId("dw")).toBeNull();
        });

        it("renders nothing when the widget is switched off", () => {
            render(<ProductionStation {...props({ doughWidget: null })} />);

            expect(screen.queryByTestId("station-dough-widget")).toBeNull();
        });
    });

    it("advances with the unit as shown on tap", () => {
        render(<ProductionStation {...props()} />);

        fireEvent.click(screen.getByTestId("station-line-1"));

        expect(advance).toHaveBeenCalledTimes(1);
        expect(advance.mock.calls[0][0].stage).toBe("DOUGH");
    });

    it("calls allDone for this station", () => {
        const tickets = [makeOrder({ orderId: 9, units: [makeUnit({ unitId: 1, stage: "MAKELINE" })] })];
        render(<ProductionStation {...props({ station: "MAKELINE", tickets })} />);

        fireEvent.click(screen.getByTestId("station-all-done-9"));

        expect(allDone).toHaveBeenCalledWith(tickets[0], "MAKELINE");
    });

    it("calls dismiss for a removed line", () => {
        const tickets = [makeOrder({ units: [makeUnit({ unitId: 1, stage: "REMOVED", removedFromStage: "DOUGH" })] })];
        render(<ProductionStation {...props({ tickets })} />);

        fireEvent.click(screen.getByTestId("station-line-dismiss-1"));

        expect(dismiss).toHaveBeenCalledTimes(1);
    });

    it("remakes after a 5 s hold with the current stage", () => {
        render(<ProductionStation {...props()} />);
        const line = screen.getByTestId("station-line-1");

        fireEvent.pointerDown(line);
        act(() => { jest.advanceTimersByTime(5100); });

        expect(remake).toHaveBeenCalledTimes(1);
        expect(remake.mock.calls[0][0].stage).toBe("DOUGH");
    });

    describe("undo window", () => {
        // After the advance the server moves the unit to MAKELINE; the ticket then stays here only
        // because another line is still at Dough.
        const afterAdvance = [makeOrder({ units: [
            makeUnit({ unitId: 1, stage: "MAKELINE" }),
            makeUnit({ unitId: 2, stage: "DOUGH" }),
        ] })];

        async function tapAdvance(rerender: (ui: React.ReactElement) => void): Promise<void> {
            fireEvent.click(screen.getByTestId("station-line-1"));
            await act(async () => { await Promise.resolve(); });
            rerender(<ProductionStation {...props({ tickets: afterAdvance })} />);
        }

        const before = [makeOrder({ units: [
            makeUnit({ unitId: 1, stage: "DOUGH" }),
            makeUnit({ unitId: 2, stage: "DOUGH" }),
        ] })];

        it("keeps the advanced line dimmed and undoes with the new stage on a second tap", async () => {
            const { rerender } = render(<ProductionStation {...props({ tickets: before })} />);
            await tapAdvance(rerender);

            expect(screen.getByTestId("station-line-1").getAttribute("data-undoable")).toBe("true");
            fireEvent.click(screen.getByTestId("station-line-1"));

            expect(undo).toHaveBeenCalledTimes(1);
            expect(undo.mock.calls[0][0].stage).toBe("MAKELINE");
        });

        it("drops the undo option after 5 s", async () => {
            const { rerender } = render(<ProductionStation {...props({ tickets: before })} />);
            await tapAdvance(rerender);

            act(() => { jest.advanceTimersByTime(5100); });
            fireEvent.click(screen.getByTestId("station-line-1"));

            expect(screen.getByTestId("station-line-1").getAttribute("data-undoable")).toBeNull();
            expect(undo).not.toHaveBeenCalled();
        });

        it("keeps a ticket on screen for the window when its last line here was advanced, then removes it", async () => {
            const single = [makeOrder({ orderId: 50, units: [makeUnit({ unitId: 1, stage: "DOUGH" })] })];
            const { rerender } = render(<ProductionStation {...props({ tickets: single })} />);

            fireEvent.click(screen.getByTestId("station-line-1"));
            await act(async () => { await Promise.resolve(); });
            rerender(<ProductionStation {...props({ tickets: [] })} />);

            expect(screen.getByTestId("station-ticket-50")).toBeTruthy();
            act(() => { jest.advanceTimersByTime(5100); });
            expect(screen.queryByTestId("station-ticket-50")).toBeNull();
        });

        it("undoes a kept ticket's line with the stage it moved to", async () => {
            const single = [makeOrder({ orderId: 50, units: [makeUnit({ unitId: 1, stage: "DOUGH" })] })];
            const { rerender } = render(<ProductionStation {...props({ tickets: single })} />);

            fireEvent.click(screen.getByTestId("station-line-1"));
            await act(async () => { await Promise.resolve(); });
            rerender(<ProductionStation {...props({ tickets: [] })} />);
            fireEvent.click(screen.getByTestId("station-line-1"));

            expect(undo.mock.calls[0][0].stage).toBe("MAKELINE");
        });
    });

    describe("layouts", () => {
        it.each([["phone", false], ["desktop", true]])("renders the station on a %s", (_name, matches) => {
            stubMatchMedia(matches);

            render(<ProductionStation {...props()} />);

            expect(screen.getByTestId("station-ticket-100")).toBeTruthy();
        });
    });

    it("shows an empty message with no tickets", () => {
        render(<ProductionStation {...props({ tickets: [] })} />);

        expect(screen.getByTestId("production-station-empty")).toBeTruthy();
    });
});
