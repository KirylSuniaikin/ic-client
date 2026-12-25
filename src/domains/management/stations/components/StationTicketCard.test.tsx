import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { makeOrder, makeUnit } from "../testFixtures";
import type { ProductionStage, StationOrder, StationUnit } from "../types";
import StationTicketCard from "./StationTicketCard";

const onAdvance = jest.fn<void, [StationUnit]>();
const onUndo = jest.fn<void, [StationUnit]>();
const onRemake = jest.fn<void, [StationUnit]>();
const onDismiss = jest.fn<void, [StationUnit]>();
const onAllDone = jest.fn<void, [StationOrder, ProductionStage]>();

function renderCard(order: StationOrder, station: ProductionStage, undoable: number[] = []): void {
    render(
        <StationTicketCard order={order} station={station} undoableUnitIds={new Set(undoable)}
            onAdvance={onAdvance} onUndo={onUndo} onRemake={onRemake} onDismiss={onDismiss} onAllDone={onAllDone} />,
    );
}

describe("StationTicketCard", () => {
    beforeEach(() => { jest.clearAllMocks(); });

    it("shows the order number and source but never a price, customer number or Pay", () => {
        renderCard(makeOrder({ orderNo: 142, orderType: "Keeta", units: [makeUnit({ unitId: 1 })] }), "DOUGH");

        expect(screen.getByTestId("station-ticket-no").textContent).toBe("#142");
        expect(screen.getByText("KEETA")).toBeTruthy();
        expect(screen.queryByText(/pay/i)).toBeNull();
        expect(screen.queryByText(/BHD|price|phone/i)).toBeNull();
    });

    it("never lists items without dough on the Dough station", () => {
        renderCard(makeOrder({ units: [
            makeUnit({ unitId: 1, name: "Margherita" }),
            makeUnit({ unitId: 2, name: "Cola", hasDough: false, doughLabel: null, stage: "PACKING" }),
        ] }), "DOUGH");

        expect(screen.getByTestId("station-line-1")).toBeTruthy();
        expect(screen.queryByTestId("station-line-2")).toBeNull();
    });

    it("lists items without dough on Packing", () => {
        renderCard(makeOrder({ units: [makeUnit({ unitId: 2, name: "Cola", hasDough: false, doughLabel: null, stage: "PACKING" })] }), "PACKING");

        expect(screen.getByTestId("station-line-2").getAttribute("data-state")).toBe("active");
    });

    it("greys lines at other stages on Makeline", () => {
        renderCard(makeOrder({ units: [
            makeUnit({ unitId: 1, stage: "MAKELINE" }),
            makeUnit({ unitId: 2, stage: "DOUGH" }),
        ] }), "MAKELINE");

        expect(screen.getByTestId("station-line-1").getAttribute("data-state")).toBe("active");
        expect(screen.getByTestId("station-line-2").getAttribute("data-state")).toBe("inactive");
    });

    it("orders Dough lines by dough label", () => {
        renderCard(makeOrder({ units: [
            makeUnit({ unitId: 1, doughLabel: "L" }),
            makeUnit({ unitId: 2, doughLabel: "S" }),
            makeUnit({ unitId: 3, doughLabel: "M Thin" }),
        ] }), "DOUGH");

        const ids = screen.getAllByTestId(/^station-line-\d+$/).map(el => el.getAttribute("data-testid"));

        expect(ids).toEqual(["station-line-2", "station-line-3", "station-line-1"]);
    });

    it("calls allDone with this station", () => {
        const order = makeOrder({ units: [makeUnit({ unitId: 1, stage: "MAKELINE" })] });
        renderCard(order, "MAKELINE");

        fireEvent.click(screen.getByTestId(`station-all-done-${order.orderId}`));

        expect(onAllDone).toHaveBeenCalledWith(order, "MAKELINE");
    });

    it("hides All done when no line is active here", () => {
        renderCard(makeOrder({ units: [makeUnit({ unitId: 1, stage: "REMOVED", removedFromStage: "DOUGH" })] }), "DOUGH");

        expect(screen.queryByText("All done")).toBeNull();
    });

    it("shows a removed line struck out with a dismiss control", () => {
        renderCard(makeOrder({ units: [
            makeUnit({ unitId: 1, stage: "MAKELINE" }),
            makeUnit({ unitId: 2, stage: "REMOVED", removedFromStage: "DOUGH" }),
        ] }), "MAKELINE");

        expect(screen.getByTestId("station-line-2").getAttribute("data-state")).toBe("removed");
        fireEvent.click(screen.getByTestId("station-line-dismiss-2"));
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it("marks a just-advanced line as undoable", () => {
        renderCard(makeOrder({ units: [makeUnit({ unitId: 1, stage: "MAKELINE" })] }), "DOUGH", [1]);

        expect(screen.getByTestId("station-line-1").getAttribute("data-undoable")).toBe("true");
    });
});
