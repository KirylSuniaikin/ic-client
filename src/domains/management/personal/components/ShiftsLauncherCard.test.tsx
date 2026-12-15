import { jest, describe, it, expect } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import ShiftsLauncherCard from "./ShiftsLauncherCard";

describe("ShiftsLauncherCard", () => {
    it("shows the Shifts card and opens the shifts view from its button", () => {
        const onOpen = jest.fn();
        render(<ShiftsLauncherCard onOpen={onOpen} />);

        expect(screen.getByTestId("personal-shifts-card")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Open shifts" }));

        expect(onOpen).toHaveBeenCalledTimes(1);
    });
});
