import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/public.ts
jest.mock("../../../../shared/api/public");

import { sendShiftEvent } from "../../../../shared/api/public";
import ShiftPopup, { SHIFT_EVENT_FAILED_MESSAGE } from "./ShiftPopup";
import type { ShiftEventResponse } from "../../../../shared/types/EventTypes";

const mockSendShiftEvent = jest.mocked(sendShiftEvent);

const SAVED = { shiftNo: 3, cashWarning: null } as unknown as ShiftEventResponse;

function renderPopup(overrides: Partial<React.ComponentProps<typeof ShiftPopup>> = {}) {
    const onClose = jest.fn<void, []>();
    const onSubmitted = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
    render(
        <ShiftPopup isOpen onClose={onClose} stage="OPEN_SHIFT_EVENT" branchId="branch-1"
            onSubmitted={onSubmitted} {...overrides} />,
    );
    return { onClose, onSubmitted };
}

function tickEverything(): void {
    screen.getAllByRole("checkbox").forEach(box => fireEvent.click(box));
}

const submitButton = (): HTMLButtonElement =>
    screen.getByRole("button", { name: /submit|saving/i }) as HTMLButtonElement;

describe("ShiftPopup", () => {
    beforeEach(() => {
        mockSendShiftEvent.mockResolvedValue(SAVED);
    });

    it("keeps Submit disabled until every checklist item is ticked", () => {
        renderPopup();

        expect(submitButton().disabled).toBe(true);
        tickEverything();
        expect(submitButton().disabled).toBe(false);
    });

    it("sends the step, re-reads the stage, then closes", async () => {
        const { onClose, onSubmitted } = renderPopup();
        tickEverything();

        await act(async () => {
            fireEvent.click(submitButton());
        });

        expect(mockSendShiftEvent).toHaveBeenCalledTimes(1);
        expect(mockSendShiftEvent).toHaveBeenCalledWith(expect.objectContaining({
            type: "OPEN_SHIFT_EVENT", branch_id: "branch-1", cash_amount: null,
        }));
        expect(onSubmitted).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("stays open with a spinner until the request has finished", async () => {
        let finish!: (value: ShiftEventResponse) => void;
        mockSendShiftEvent.mockReturnValue(new Promise<ShiftEventResponse>(resolve => { finish = resolve; }));
        const { onClose } = renderPopup();
        tickEverything();

        fireEvent.click(submitButton());

        expect(await screen.findByRole("progressbar")).toBeTruthy();
        expect(submitButton().disabled).toBe(true);
        expect(onClose).not.toHaveBeenCalled();

        await act(async () => {
            finish(SAVED);
        });
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("sends one event when Submit is tapped twice", async () => {
        let finish!: (value: ShiftEventResponse) => void;
        mockSendShiftEvent.mockReturnValue(new Promise<ShiftEventResponse>(resolve => { finish = resolve; }));
        renderPopup();
        tickEverything();
        const button = submitButton();

        // Both taps land in the same tick, before React has re-rendered the button as disabled.
        act(() => {
            fireEvent.click(button);
            fireEvent.click(button);
        });
        await act(async () => {
            finish(SAVED);
        });

        expect(mockSendShiftEvent).toHaveBeenCalledTimes(1);
    });

    it("does not close on a backdrop tap while the request is in flight", async () => {
        let finish!: (value: ShiftEventResponse) => void;
        mockSendShiftEvent.mockReturnValue(new Promise<ShiftEventResponse>(resolve => { finish = resolve; }));
        const { onClose } = renderPopup();
        tickEverything();

        fireEvent.click(submitButton());
        await screen.findByRole("progressbar");
        fireEvent.keyDown(screen.getByRole("presentation"), { key: "Escape" });

        expect(onClose).not.toHaveBeenCalled();
        await act(async () => {
            finish(SAVED);
        });
    });

    it.each([
        ["the request never got through", undefined],
        ["the server refused it", { error: true } as unknown as ShiftEventResponse],
    ])("stays open and shows an error when %s", async (_label, answer) => {
        mockSendShiftEvent.mockResolvedValue(answer);
        const { onClose, onSubmitted } = renderPopup();
        tickEverything();

        await act(async () => {
            fireEvent.click(submitButton());
        });

        expect(screen.getByText(SHIFT_EVENT_FAILED_MESSAGE)).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
        // The stage is still re-read: the event may have been stored with only the answer lost.
        expect(onSubmitted).toHaveBeenCalledTimes(1);
        expect(submitButton().disabled).toBe(false);
    });

    it("can be retried after a failure, and closes once the retry succeeds", async () => {
        mockSendShiftEvent.mockResolvedValueOnce(undefined);
        const { onClose } = renderPopup();
        tickEverything();
        await act(async () => {
            fireEvent.click(submitButton());
        });

        await act(async () => {
            fireEvent.click(submitButton());
        });

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockSendShiftEvent).toHaveBeenCalledTimes(2);
        expect(screen.queryByText(SHIFT_EVENT_FAILED_MESSAGE)).toBeNull();
    });
});
