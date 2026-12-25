import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { WorkstationOnlyScreen } from "./WorkstationOnlyScreen";
import { KITCHEN_SHELL_COPY } from "../copy";

describe("WorkstationOnlyScreen", () => {
    it("shows the copy and a single button that calls the handler", () => {
        const onBack = jest.fn<void, []>();
        render(<WorkstationOnlyScreen onBackToSignIn={onBack} />);

        expect(screen.getByText(KITCHEN_SHELL_COPY.workstationOnly.title)).toBeTruthy();
        expect(screen.getByText(KITCHEN_SHELL_COPY.workstationOnly.body)).toBeTruthy();
        expect(screen.getAllByRole("button")).toHaveLength(1);

        fireEvent.click(screen.getByRole("button", { name: "Back to sign in" }));
        expect(onBack).toHaveBeenCalledTimes(1);
    });
});
