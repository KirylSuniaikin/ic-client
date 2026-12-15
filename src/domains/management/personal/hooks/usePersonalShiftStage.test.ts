import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { IMessage, StompSubscription } from "@stomp/stompjs";

jest.mock("../../../../shared/api/socket");
jest.mock("../../../../shared/api/public");

import { connectSocket, socket } from "../../../../shared/api/socket";
import { getBaseAdminInfo } from "../../../../shared/api/public";
import { usePersonalShiftStage } from "./usePersonalShiftStage";

const BRANCH = "2e8c35f7-d75e-4442-b496-cbb929842c10";
const TOPIC = `/topic/${BRANCH}/shift-state`;

const mockConnectSocket = jest.mocked(connectSocket);
const mockSubscribe = jest.mocked(socket.subscribe);
const mockBaseInfo = jest.mocked(getBaseAdminInfo);

let fireConnect: () => void;
let frameHandler: (frame: IMessage) => void;
const unregister = jest.fn<void, []>();
const handles: { unsubscribe: typeof unregister }[] = [];

function frame(body: unknown): IMessage {
    const message: Partial<IMessage> = { body: typeof body === "string" ? body : JSON.stringify(body) };
    return message as IMessage; // only `body` is read by the hook
}

beforeEach(() => {
    jest.clearAllMocks();
    handles.length = 0;
    mockConnectSocket.mockImplementation((cb: () => void) => {
        fireConnect = cb;
        cb();
        return unregister;
    });
    mockSubscribe.mockImplementation((_dest: string, cb: (f: IMessage) => void) => {
        frameHandler = cb;
        const handle = { unsubscribe: jest.fn<void, []>() };
        handles.push(handle);
        const sub: Partial<StompSubscription> = handle;
        return sub as StompSubscription; // the hook only calls unsubscribe()
    });
    mockBaseInfo.mockResolvedValue({
        branchId: BRANCH, workloadLevel: "IDLE",
        cashStage: "OPEN_SHIFT_CASH_CHECK", checklistStage: "OPEN_SHIFT_EVENT",
    });
});

describe("usePersonalShiftStage", () => {
    it("reads the stage once by REST and maps it to the next action", async () => {
        const { result } = renderHook(() => usePersonalShiftStage(BRANCH));

        await waitFor(() => expect(result.current.cashStage).toBe("CLOSE_SHIFT_CASH_CHECK"));
        expect(result.current.eventStage).toBe("CLOSE_SHIFT_EVENT");
        expect(mockBaseInfo).toHaveBeenCalledTimes(1);
        expect(mockBaseInfo).toHaveBeenCalledWith(BRANCH);
    });

    it("leaves both stages undefined when the read fails", async () => {
        mockBaseInfo.mockResolvedValue(undefined);

        const { result } = renderHook(() => usePersonalShiftStage(BRANCH));

        await waitFor(() => expect(mockBaseInfo).toHaveBeenCalled());
        expect(result.current.cashStage).toBeUndefined();
        expect(result.current.eventStage).toBeUndefined();
    });

    it("does nothing without a branch id", () => {
        renderHook(() => usePersonalShiftStage(null));

        expect(mockConnectSocket).not.toHaveBeenCalled();
        expect(mockBaseInfo).not.toHaveBeenCalled();
    });

    it("opens one connection and exactly one subscription, to the shift-state topic", async () => {
        const { result } = renderHook(() => usePersonalShiftStage(BRANCH));
        await waitFor(() => expect(result.current.cashStage).toBeDefined());

        expect(mockConnectSocket).toHaveBeenCalledTimes(1);
        expect(mockSubscribe).toHaveBeenCalledTimes(1);
        expect(mockSubscribe.mock.calls[0][0]).toBe(TOPIC);
    });

    it("applies a live frame for its branch through the same flow mapping", async () => {
        const { result } = renderHook(() => usePersonalShiftStage(BRANCH));
        await waitFor(() => expect(result.current.cashStage).toBeDefined());

        act(() => frameHandler(frame({ branchId: BRANCH, cashStage: "CLOSE_SHIFT_CASH_CHECK", checklistStage: "CLOSE_SHIFT_EVENT" })));

        expect(result.current.cashStage).toBe("OPEN_SHIFT_CASH_CHECK");
        expect(result.current.eventStage).toBe("OPEN_SHIFT_EVENT");
    });

    it("ignores a frame for another branch and a malformed frame without throwing", async () => {
        const { result } = renderHook(() => usePersonalShiftStage(BRANCH));
        await waitFor(() => expect(result.current.cashStage).toBe("CLOSE_SHIFT_CASH_CHECK"));

        act(() => frameHandler(frame({ branchId: "other", cashStage: "CLOSE_SHIFT_CASH_CHECK", checklistStage: "CLOSE_SHIFT_EVENT" })));
        act(() => frameHandler(frame("{not json")));
        act(() => frameHandler(frame({ branchId: BRANCH, cashStage: "BOGUS" })));

        expect(result.current.cashStage).toBe("CLOSE_SHIFT_CASH_CHECK");
        expect(result.current.eventStage).toBe("CLOSE_SHIFT_EVENT");
    });

    it("on a reconnect drops the old handle, re-subscribes first, then re-reads by REST", async () => {
        const { result } = renderHook(() => usePersonalShiftStage(BRANCH));
        await waitFor(() => expect(result.current.cashStage).toBeDefined());

        await act(async () => fireConnect());

        expect(handles).toHaveLength(2);
        expect(handles[0].unsubscribe).toHaveBeenCalledTimes(1);
        expect(handles[1].unsubscribe).not.toHaveBeenCalled();
        expect(mockBaseInfo).toHaveBeenCalledTimes(2);
        expect(mockSubscribe.mock.invocationCallOrder[1]).toBeLessThan(mockBaseInfo.mock.invocationCallOrder[1]);
    });

    it("refresh() re-reads the stage once", async () => {
        const { result } = renderHook(() => usePersonalShiftStage(BRANCH));
        await waitFor(() => expect(result.current.cashStage).toBeDefined());

        await act(async () => result.current.refresh());

        expect(mockBaseInfo).toHaveBeenCalledTimes(2);
    });

    it("unsubscribes every handle and unregisters on unmount", async () => {
        const { result, unmount } = renderHook(() => usePersonalShiftStage(BRANCH));
        await waitFor(() => expect(result.current.cashStage).toBeDefined());

        unmount();

        expect(handles[0].unsubscribe).toHaveBeenCalledTimes(1);
        expect(unregister).toHaveBeenCalledTimes(1);
    });
});
