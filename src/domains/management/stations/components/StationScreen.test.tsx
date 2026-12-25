import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { ProductionStationProps, HandoffStationProps } from "../types";
import { makeOrder, makeUnit } from "../testFixtures";

// Stubs echo the props contract P8/P9 will fill; the screen's own job is routing and wiring.
function mockProductionStation(props: ProductionStationProps): JSX.Element {
    return (
        <div data-testid="production-station" data-station={props.station} data-tickets={props.tickets.length}>
            {props.doughWidget}
            <button data-testid="do-advance" onClick={(): void => { void props.advance(props.tickets[0].units[0]); }} />
            <button data-testid="do-undo" onClick={(): void => { void props.undo(props.tickets[0].units[0]); }} />
            <button data-testid="do-all-done" onClick={(): void => { void props.allDone(props.tickets[0], "DOUGH"); }} />
        </div>
    );
}
function mockHandoffStation(props: HandoffStationProps): JSX.Element {
    return <div data-testid="handoff-station" data-tickets={props.tickets.length} data-orders={props.orders.length} />;
}
jest.mock("./ProductionStation", () => ({ __esModule: true, default: mockProductionStation }));
jest.mock("./HandoffStation", () => ({ __esModule: true, default: mockHandoffStation }));
jest.mock("../hooks/useStationView");
jest.mock("../../../../shared/api/stations");
jest.mock("../../../../shared/components/ErrorSnackbar", () => ({
    __esModule: true,
    default: ({ open, message }: { open: boolean; message: string }): JSX.Element => <div data-testid="snackbar" data-open={String(open)}>{message}</div>,
}));

import { useStationView } from "../hooks/useStationView";
import type { UseStationViewResult } from "../hooks/useStationView";
import { advanceStationUnit, undoStationUnit, allDoneStationOrder, StationConflictError } from "../../../../shared/api/stations";
import StationScreen from "./StationScreen";

const mockUseStationView = jest.mocked(useStationView);
const mockAdvance = jest.mocked(advanceStationUnit);
const mockUndo = jest.mocked(undoStationUnit);
const mockAllDone = jest.mocked(allDoneStationOrder);

const applyOrder = jest.fn<void, [unknown]>();
const reload = jest.fn<Promise<void>, []>();
const onStationsForbidden = jest.fn<void, []>();

function viewValue(doughWidgetEnabled: boolean): UseStationViewResult {
    return {
        orders: [makeOrder({ units: [makeUnit({ stage: "DOUGH" })] })],
        settings: { doughWidgetEnabled },
        loading: false,
        error: null,
        applyOrder,
        reload,
    };
}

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

function renderScreen(station: "DOUGH" | "MAKELINE" | "PACKING" | "HANDOFF", doughWidgetEnabled = true): void {
    mockUseStationView.mockReturnValue(viewValue(doughWidgetEnabled));
    render(
        <StationScreen branchId="b1" station={station} orders={[]} doughSection={<div data-testid="dough-section" />}
            onPay={jest.fn()} onPickedUp={jest.fn()} onStationsForbidden={onStationsForbidden} />
    );
}

beforeEach(() => {
    jest.clearAllMocks();
    applyOrder.mockReset();
    reload.mockResolvedValue(undefined);
});

afterEach(() => {
    Reflect.deleteProperty(window, "matchMedia");
});

describe("StationScreen routing", () => {
    it.each(["DOUGH", "MAKELINE", "PACKING"] as const)("renders only the production station for %s", station => {
        renderScreen(station);

        expect(screen.getByTestId("production-station").getAttribute("data-station")).toBe(station);
        expect(screen.queryByTestId("handoff-station")).toBeNull();
    });

    it("renders only the handoff station for HANDOFF", () => {
        renderScreen("HANDOFF");

        expect(screen.getByTestId("handoff-station")).toBeTruthy();
        expect(screen.queryByTestId("production-station")).toBeNull();
    });

    it("hands the station's filtered tickets to the production station", () => {
        renderScreen("DOUGH");
        expect(screen.getByTestId("production-station").getAttribute("data-tickets")).toBe("1");
    });

    it("hands no tickets to a station that holds none of the units", () => {
        mockUseStationView.mockReturnValue(viewValue(true));
        render(<StationScreen branchId="b1" station="MAKELINE" orders={[]} doughSection={null} onPay={jest.fn()} onPickedUp={jest.fn()} onStationsForbidden={onStationsForbidden} />);

        expect(screen.getByTestId("production-station").getAttribute("data-tickets")).toBe("0");
    });

    it.each([false, true])("renders at phone and desktop widths (phone=%s)", phone => {
        stubMatchMedia(phone);

        renderScreen("DOUGH");

        expect(screen.getByTestId("station-screen")).toBeTruthy();
    });
});

describe("StationScreen load error", () => {
    it("shows the load error with a retry that reloads", () => {
        mockUseStationView.mockReturnValue({ ...viewValue(true), error: "Could not load the station view" });
        render(<StationScreen branchId="b1" station="DOUGH" orders={[]} doughSection={null} onPay={jest.fn()} onPickedUp={jest.fn()} onStationsForbidden={onStationsForbidden} />);

        expect(screen.getByTestId("station-load-error").textContent).toContain("Could not load the station view");
        fireEvent.click(screen.getByText("Retry"));
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it("shows no error banner when the load succeeded", () => {
        renderScreen("DOUGH");

        expect(screen.queryByTestId("station-load-error")).toBeNull();
    });
});

describe("StationScreen dough widget slot", () => {
    it("passes the dough element when the branch switch is on", () => {
        renderScreen("DOUGH", true);

        expect(screen.getByTestId("dough-section")).toBeTruthy();
    });

    it("passes null when the branch switch is off", () => {
        renderScreen("DOUGH", false);

        expect(screen.queryByTestId("dough-section")).toBeNull();
    });
});

describe("StationScreen actions", () => {
    it("advances with the stage the unit currently shows and applies the returned order", async () => {
        const fresh = makeOrder({ revision: 2 });
        mockAdvance.mockResolvedValue(fresh);
        renderScreen("DOUGH");

        fireEvent.click(screen.getByTestId("do-advance"));

        await waitFor(() => expect(applyOrder).toHaveBeenCalledWith(fresh));
        expect(mockAdvance).toHaveBeenCalledWith(1, "DOUGH");
    });

    it("undoes with the unit's current stage", async () => {
        mockUndo.mockResolvedValue(makeOrder());
        renderScreen("DOUGH");

        fireEvent.click(screen.getByTestId("do-undo"));

        await waitFor(() => expect(mockUndo).toHaveBeenCalledWith(1, "DOUGH"));
    });

    it("calls all-done for the order and the given stage", async () => {
        mockAllDone.mockResolvedValue(makeOrder());
        renderScreen("DOUGH");

        fireEvent.click(screen.getByTestId("do-all-done"));

        await waitFor(() => expect(mockAllDone).toHaveBeenCalledWith(100, "DOUGH"));
    });

    it("applies the order of a 409 silently, with no error message", async () => {
        const fresh = makeOrder({ revision: 5 });
        mockAdvance.mockRejectedValue(new StationConflictError("STAGE_MISMATCH", "moved", fresh));
        renderScreen("DOUGH");

        fireEvent.click(screen.getByTestId("do-advance"));

        await waitFor(() => expect(applyOrder).toHaveBeenCalledWith(fresh));
        expect(screen.getByTestId("snackbar").getAttribute("data-open")).toBe("false");
    });

    it("reloads the view when a 409 carries no order", async () => {
        mockAdvance.mockRejectedValue(new StationConflictError("ORDER_NOT_LIVE", "gone", null));
        renderScreen("DOUGH");

        fireEvent.click(screen.getByTestId("do-advance"));

        await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    });

    it("shows an error for any other failure", async () => {
        mockAdvance.mockRejectedValue(new Error("Advance unit failed (500)"));
        renderScreen("DOUGH");

        fireEvent.click(screen.getByTestId("do-advance"));

        await waitFor(() => expect(screen.getByTestId("snackbar").getAttribute("data-open")).toBe("true"));
        expect(screen.getByTestId("snackbar").textContent).toBe("Advance unit failed (500)");
    });

    it("reloads the view after a failed non-409 action, so a stale screen finds out", async () => {
        mockAdvance.mockRejectedValue(new Error("Advance unit failed (404)"));
        renderScreen("DOUGH");

        fireEvent.click(screen.getByTestId("do-advance"));

        await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
        expect(screen.getByTestId("snackbar").getAttribute("data-open")).toBe("true");
    });

    it("hands the page's 403 callback to the view hook", () => {
        renderScreen("DOUGH");

        expect(mockUseStationView).toHaveBeenCalledWith("b1", true, onStationsForbidden);
    });
});
