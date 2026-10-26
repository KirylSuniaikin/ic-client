import { describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
import { chipClasses } from "@mui/material/Chip";
import "../../../../shared/i18n";

import { KeetaSyncStateChip } from "./KeetaSyncStateChip";
import type { KeetaSyncState } from "../types";

const STATES: Array<[KeetaSyncState, string]> = [
    ["PENDING", "Waiting for Keeta"],
    ["COMPLETED", "Completed"],
    ["COMPLETED_WITH_ERRORS", "Completed with errors"],
    ["UNSOLICITED", "Reported by Keeta"],
];

// The colour each state had in the sync history before the chip was extracted: the extraction changes nothing visible.
const STATE_COLOR_CLASSES: Array<[KeetaSyncState, string]> = [
    ["PENDING", chipClasses.colorInfo],
    ["COMPLETED", chipClasses.colorSuccess],
    ["COMPLETED_WITH_ERRORS", chipClasses.colorWarning],
    ["UNSOLICITED", chipClasses.colorDefault],
];

describe("KeetaSyncStateChip", () => {
    it.each(STATES)("shows %s as %s", (state, label) => {
        render(<KeetaSyncStateChip state={state} testId="state-chip" />);

        expect(screen.getByTestId("state-chip").textContent).toBe(label);
    });

    it("renders without a test id", () => {
        render(<KeetaSyncStateChip state="COMPLETED" />);

        expect(screen.getByText("Completed")).toBeTruthy();
    });

    it.each(STATE_COLOR_CLASSES)("colours %s with %s", (state, colorClass) => {
        render(<KeetaSyncStateChip state={state} testId="state-chip" />);

        expect(screen.getByTestId("state-chip").classList.contains(colorClass)).toBe(true);
    });

    it.each(STATE_COLOR_CLASSES)("gives %s no colour of another state", (state, colorClass) => {
        render(<KeetaSyncStateChip state={state} testId="state-chip" />);

        const others = STATE_COLOR_CLASSES.filter(([, other]) => other !== colorClass).map(([, other]) => other);
        expect(others.filter(other => screen.getByTestId("state-chip").classList.contains(other))).toEqual([]);
    });

    it("is a small chip", () => {
        render(<KeetaSyncStateChip state="COMPLETED" testId="state-chip" />);

        expect(screen.getByTestId("state-chip").classList.contains(chipClasses.sizeSmall)).toBe(true);
    });
});
