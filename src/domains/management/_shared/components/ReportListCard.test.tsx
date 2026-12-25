import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { ReportListCard } from "./ReportListCard";

function renderCard(onOpen = jest.fn<void, []>(), onAction = jest.fn<void, []>()) {
    render(
        <ReportListCard
            name="dec-26-bh-al-hidd-salman"
            title="dec-26-bh-al-hidd-salman"
            subheader="Total: 12 BHD"
            onOpen={onOpen}
            actions={<button onClick={e => { e.stopPropagation(); onAction(); }}>Download</button>}
        />,
    );
    return { onOpen, onAction };
}

describe("ReportListCard", () => {
    it("opens the report from anywhere on the card, and shows a chevron rather than an edit button", () => {
        const { onOpen } = renderCard();

        const card = screen.getByRole("button", { name: "Open dec-26-bh-al-hidd-salman" });
        expect(within(card).getByTestId("ChevronRightRoundedIcon")).toBeTruthy();
        expect(within(card).queryByRole("button", { name: /edit/i })).toBeNull();
        fireEvent.click(screen.getByText("Total: 12 BHD"));

        expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it.each(["Enter", " "])("opens on the %p key", key => {
        const { onOpen } = renderCard();

        fireEvent.keyDown(screen.getByRole("button", { name: "Open dec-26-bh-al-hidd-salman" }), { key });

        expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it("leaves the card's other actions to themselves, by click and by key", () => {
        const { onOpen, onAction } = renderCard();

        const action = screen.getByRole("button", { name: "Download" });
        fireEvent.click(action);
        fireEvent.keyDown(action, { key: "Enter" });

        expect(onAction).toHaveBeenCalledTimes(1);
        expect(onOpen).not.toHaveBeenCalled();
    });

    it("keeps the title and subheader on one line, ending in an ellipsis, so every card is the same height", () => {
        renderCard();

        for (const text of ["dec-26-bh-al-hidd-salman", "Total: 12 BHD"]) {
            const style = window.getComputedStyle(screen.getByText(text));
            expect(style.whiteSpace).toBe("nowrap");
            expect(style.textOverflow).toBe("ellipsis");
            expect(style.overflow).toBe("hidden");
        }
    });

    it("is focusable", () => {
        renderCard();

        expect(screen.getByRole("button", { name: "Open dec-26-bh-al-hidd-salman" }).getAttribute("tabindex")).toBe("0");
    });
});
