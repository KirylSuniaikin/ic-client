import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { makeUnit } from "../testFixtures";
import type { LineState } from "../utils/stationSelectors";
import type { StationUnit } from "../types";
import StationLine from "./StationLine";

const onAdvance = jest.fn<void, [StationUnit]>();
const onUndo = jest.fn<void, [StationUnit]>();
const onRemake = jest.fn<void, [StationUnit]>();
const onDismiss = jest.fn<void, [StationUnit]>();

function renderLine(unit: StationUnit, state: LineState, undoable = false, showExtras = true): void {
    render(
        <StationLine unit={unit} state={state} undoable={undoable} showExtras={showExtras}
            onAdvance={onAdvance} onUndo={onUndo} onRemake={onRemake} onDismiss={onDismiss} />,
    );
}

describe("StationLine", () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.clearAllMocks();
    });
    afterEach(() => { jest.useRealTimers(); });

    it("advances an active line on tap", () => {
        const unit = makeUnit({ unitId: 5 });
        renderLine(unit, "active");

        fireEvent.click(screen.getByTestId("station-line-5"));

        expect(onAdvance).toHaveBeenCalledWith(unit);
    });

    it("undoes a dimmed, just-advanced line on tap", () => {
        const unit = makeUnit({ unitId: 5, stage: "MAKELINE" });
        renderLine(unit, "done", true);

        fireEvent.click(screen.getByTestId("station-line-5"));

        expect(onUndo).toHaveBeenCalledWith(unit);
        expect(onAdvance).not.toHaveBeenCalled();
    });

    it("ignores taps on an inactive line", () => {
        renderLine(makeUnit({ unitId: 5, stage: "PACKING" }), "inactive");

        fireEvent.click(screen.getByTestId("station-line-5"));

        expect(onAdvance).not.toHaveBeenCalled();
        expect(onUndo).not.toHaveBeenCalled();
    });

    it("ignores taps on a finished line that is past its undo window", () => {
        renderLine(makeUnit({ unitId: 5, stage: "DONE" }), "done", false);

        fireEvent.click(screen.getByTestId("station-line-5"));

        expect(onUndo).not.toHaveBeenCalled();
    });

    it("fills the name in proportion to the hold time", () => {
        renderLine(makeUnit({ unitId: 5 }), "active");
        const line = screen.getByTestId("station-line-5");

        fireEvent.pointerDown(line);
        act(() => { jest.advanceTimersByTime(2500); });

        expect(screen.getByTestId("station-line-fill-5").style.width).toMatch(/^(4[89]|5[0-2])(\.\d+)?%$/);
        expect(onRemake).not.toHaveBeenCalled();
    });

    it("makes no remake call when released early", () => {
        renderLine(makeUnit({ unitId: 5 }), "active");
        const line = screen.getByTestId("station-line-5");

        fireEvent.pointerDown(line);
        act(() => { jest.advanceTimersByTime(3000); });
        fireEvent.pointerUp(line);
        act(() => { jest.advanceTimersByTime(5000); });

        expect(onRemake).not.toHaveBeenCalled();
        expect(screen.queryByTestId("station-line-fill-5")).toBeNull();
    });

    it("makes no remake call when the pointer leaves the line", () => {
        renderLine(makeUnit({ unitId: 5 }), "active");
        const line = screen.getByTestId("station-line-5");

        fireEvent.pointerDown(line);
        act(() => { jest.advanceTimersByTime(4000); });
        fireEvent.pointerLeave(line);
        act(() => { jest.advanceTimersByTime(5000); });

        expect(onRemake).not.toHaveBeenCalled();
    });

    it("remakes at 5 s and the trailing click does not advance", () => {
        const unit = makeUnit({ unitId: 5 });
        renderLine(unit, "active");
        const line = screen.getByTestId("station-line-5");

        fireEvent.pointerDown(line);
        act(() => { jest.advanceTimersByTime(5100); });
        fireEvent.pointerUp(line);
        fireEvent.click(line);

        expect(onRemake).toHaveBeenCalledTimes(1);
        expect(onRemake).toHaveBeenCalledWith(unit);
        expect(onAdvance).not.toHaveBeenCalled();
    });

    it("suppresses the context menu on the line", () => {
        renderLine(makeUnit({ unitId: 5 }), "active");

        const notPrevented = fireEvent.contextMenu(screen.getByTestId("station-line-5"));

        expect(notPrevented).toBe(false);
    });

    it("does not start a hold on lines that are not active", () => {
        renderLine(makeUnit({ unitId: 5, stage: "PACKING" }), "inactive");

        fireEvent.pointerDown(screen.getByTestId("station-line-5"));
        act(() => { jest.advanceTimersByTime(6000); });

        expect(onRemake).not.toHaveBeenCalled();
    });

    it("shows a small Remake label on a remade line", () => {
        renderLine(makeUnit({ unitId: 5, isRemake: true }), "active");

        expect(screen.getByTestId("station-line-remake-5")).toBeTruthy();
    });

    it("shows the dough label only when the unit has dough", () => {
        renderLine(makeUnit({ unitId: 5, doughLabel: "L Thin" }), "active");
        expect(screen.getByTestId("station-line-dough-5").textContent).toBe("L Thin");
    });

    it("shows no dough label for a sauce", () => {
        renderLine(makeUnit({ unitId: 6, hasDough: false, doughLabel: null, name: "Garlic sauce", stage: "PACKING" }), "active");
        expect(screen.queryByTestId("station-line-dough-6")).toBeNull();
    });

    it("renders a removed line without tap and dismisses through the Clear button", () => {
        const unit = makeUnit({ unitId: 5, stage: "REMOVED", removedFromStage: "DOUGH" });
        renderLine(unit, "removed");

        fireEvent.click(screen.getByTestId("station-line-5"));
        expect(onAdvance).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId("station-line-dismiss-5"));
        expect(onDismiss).toHaveBeenCalledWith(unit);
    });

    it("shows the parent name and notes as extras, but not on the Dough station", () => {
        const unit = makeUnit({ unitId: 5, parentName: "Family Combo", note: "no basil" });
        const { unmount } = render(
            <StationLine unit={unit} state="active" undoable={false} showExtras
                onAdvance={onAdvance} onUndo={onUndo} onRemake={onRemake} onDismiss={onDismiss} />,
        );
        expect(screen.getByTestId("station-line-5").textContent).toContain("Family Combo");
        expect(screen.getByTestId("station-line-5").textContent).toContain("no basil");
        unmount();

        renderLine(unit, "active", false, false);
        expect(screen.getByTestId("station-line-5").textContent).not.toContain("no basil");
    });
});
