import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import TaskCardLink from "./TaskCardLink";
import type { TaskCard } from "../types";
import { fetchTaskBoard, fetchTaskCardAttachments } from "../../../../shared/api/management";

jest.mock("../../../../shared/api/management");
jest.mock("../../../../shared/utils/logger");
const mockFetchTaskBoard = jest.mocked(fetchTaskBoard);
const mockFetchTaskCardAttachments = jest.mocked(fetchTaskCardAttachments);

function makeCard(overrides: Partial<TaskCard> = {}): TaskCard {
    return {
        id: 5,
        title: "Fix the oven door",
        description: null,
        priority: "RED",
        status: "DOING",
        position: 0,
        assigneeId: 7,
        createdAt: "2026-12-20T10:00:00",
        updatedAt: "2026-12-20T10:00:00",
        deadline: null,
        hasImage: false,
        ...overrides,
    };
}

function stubViewportAsMobile(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches,
            media: query,
            onchange: null,
            addListener: jest.fn(),
            removeListener: jest.fn(),
            addEventListener: jest.fn(),
            removeEventListener: jest.fn(),
            dispatchEvent: jest.fn(),
        }),
    });
}

describe("TaskCardLink", () => {
    beforeEach(() => {
        mockFetchTaskCardAttachments.mockResolvedValue([]);
    });

    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    it("reads the caller's own board and opens the linked card read-only", async () => {
        mockFetchTaskBoard.mockResolvedValue([makeCard({ id: 4, title: "Other" }), makeCard()]);

        render(<TaskCardLink cardId={5} onClose={jest.fn()} />);

        expect(await screen.findByText("Fix the oven door")).toBeTruthy();
        expect(mockFetchTaskBoard.mock.calls[0]).toEqual([]);
        expect(screen.queryByText("Other")).toBeNull();
        expect(screen.queryByText("Edit")).toBeNull();
        expect(screen.queryByText("Delete")).toBeNull();
    });

    it("is a bottom sheet on a phone and a dialog on a PC", async () => {
        mockFetchTaskBoard.mockResolvedValue([makeCard()]);
        stubViewportAsMobile(true);
        const { unmount } = render(<TaskCardLink cardId={5} onClose={jest.fn()} />);
        await screen.findByText("Fix the oven door");
        expect(document.querySelector(".MuiDrawer-root")).toBeTruthy();
        unmount();

        stubViewportAsMobile(false);
        render(<TaskCardLink cardId={5} onClose={jest.fn()} />);
        await screen.findByText("Fix the oven door");
        expect(document.querySelector(".MuiDialog-root")).toBeTruthy();
        expect(document.querySelector(".MuiDrawer-root")).toBeNull();
    });

    it("closes from the card's close button", async () => {
        mockFetchTaskBoard.mockResolvedValue([makeCard()]);
        const onClose = jest.fn();
        render(<TaskCardLink cardId={5} onClose={onClose} />);

        fireEvent.click(await screen.findByRole("button", { name: "Close" }));

        expect(onClose).toHaveBeenCalled();
    });

    it("closes itself when the card is not on the caller's board", async () => {
        mockFetchTaskBoard.mockResolvedValue([makeCard({ id: 9 })]);
        const onClose = jest.fn();
        render(<TaskCardLink cardId={5} onClose={onClose} />);

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(screen.queryByTestId("task-card-drawer")).toBeNull();
    });

    it("closes itself when the board cannot be read", async () => {
        mockFetchTaskBoard.mockRejectedValue(new Error("HTTP 403"));
        const onClose = jest.fn();
        render(<TaskCardLink cardId={5} onClose={onClose} />);

        await waitFor(() => expect(onClose).toHaveBeenCalled());
    });
});
