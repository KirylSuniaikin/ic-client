import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, render, screen, fireEvent } from "@testing-library/react";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/public.ts
jest.mock("../../../../shared/api/public");

import { sendShiftEvent } from "../../../../shared/api/public";
import CashPopup, { CASH_EVENT_FAILED_MESSAGE } from "./CashPopup";
import type { ShiftEventResponse } from "../../../../shared/types/EventTypes";

const mockSendShiftEvent = jest.mocked(sendShiftEvent);

const SAVED = { shiftNo: 3, cashWarning: null } as unknown as ShiftEventResponse;
const MISMATCH: ShiftEventResponse = { shiftNo: 3, cashWarning: { error: "Amounts doesn't match", expected: 20 } };

function renderPopup() {
    const onClose = jest.fn<void, []>();
    const onSubmitted = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
    const onCashWarning = jest.fn<void, [string]>();
    render(
        <CashPopup isOpen onClose={onClose} stage="OPEN_SHIFT_CASH_CHECK" branchId="branch-1"
            onCashWarning={onCashWarning} onSubmitted={onSubmitted} />,
    );
    return { onClose, onSubmitted, onCashWarning };
}

function typeCash(value: string): void {
    fireEvent.change(screen.getByLabelText("Cash Amount"), { target: { value } });
}

const submitButton = (): HTMLButtonElement =>
    screen.getByRole("button", { name: /submit|saving/i }) as HTMLButtonElement;

describe("CashPopup", () => {
    beforeEach(() => {
        mockSendShiftEvent.mockResolvedValue(SAVED);
    });

    it("sends the count, re-reads the stage, then closes", async () => {
        const { onClose, onSubmitted, onCashWarning } = renderPopup();
        typeCash("12.5");

        await act(async () => {
            fireEvent.click(submitButton());
        });

        expect(mockSendShiftEvent).toHaveBeenCalledWith(expect.objectContaining({
            type: "OPEN_SHIFT_CASH_CHECK", branch_id: "branch-1", cash_amount: 12.5,
        }));
        expect(onCashWarning).toHaveBeenCalledWith(null);
        expect(onSubmitted).toHaveBeenCalledTimes(1);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("stays open with a spinner until the request has finished", async () => {
        let finish!: (value: ShiftEventResponse) => void;
        mockSendShiftEvent.mockReturnValue(new Promise<ShiftEventResponse>(resolve => { finish = resolve; }));
        const { onClose } = renderPopup();
        typeCash("10");

        fireEvent.click(submitButton());

        expect(await screen.findByRole("progressbar")).toBeTruthy();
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
        typeCash("10");
        const button = submitButton();

        act(() => {
            fireEvent.click(button);
            fireEvent.click(button);
        });
        await act(async () => {
            finish(SAVED);
        });

        expect(mockSendShiftEvent).toHaveBeenCalledTimes(1);
    });

    it("reports a cash mismatch and closes, as before", async () => {
        jest.useFakeTimers();
        try {
            mockSendShiftEvent.mockResolvedValue(MISMATCH);
            const { onClose, onCashWarning } = renderPopup();
            typeCash("10");

            await act(async () => {
                fireEvent.click(submitButton());
            });

            expect(onCashWarning).toHaveBeenCalledWith("Amounts doesn't match");
            expect(onClose).toHaveBeenCalledTimes(1);
        } finally {
            jest.useRealTimers();
        }
    });

    it.each([
        ["the request never got through", undefined],
        ["the server refused it", { error: true } as unknown as ShiftEventResponse],
    ])("stays open and shows an error when %s", async (_label, answer) => {
        mockSendShiftEvent.mockResolvedValue(answer);
        const { onClose, onSubmitted, onCashWarning } = renderPopup();
        typeCash("10");

        await act(async () => {
            fireEvent.click(submitButton());
        });

        expect(screen.getByText(CASH_EVENT_FAILED_MESSAGE)).toBeTruthy();
        expect(onClose).not.toHaveBeenCalled();
        expect(onCashWarning).not.toHaveBeenCalled();
        expect(onSubmitted).toHaveBeenCalledTimes(1);
        expect((screen.getByLabelText("Cash Amount") as HTMLInputElement).value).toBe("10");
    });
});
