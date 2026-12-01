import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { useKeetaStatuses } from "./useKeetaStatuses";
import { fetchKeetaStatuses, setKeetaOptionStatus, setKeetaProductStatus } from "../../../../shared/api/keeta";
import { MenuNoticeContext } from "../../menu-editor/context/MenuNoticeContext";
import type { MenuNotice } from "../../menu-editor/context/MenuNoticeContext";
import { KeetaApiError } from "../types";
import type { KeetaCatalogStatusesTO, KeetaStatusChangeTO } from "../types";
import { makeProductStatus, makeShopPush, makeStatusChange, makeStatuses } from "../keetaCatalogFixtures.testutil";
import { makeOptionStatus } from "../keetaGroupFixtures.testutil";

jest.mock("../../../../shared/api/keeta");

const mockRead = jest.mocked(fetchKeetaStatuses);
const mockSet = jest.mocked(setKeetaProductStatus);
const mockSetOption = jest.mocked(setKeetaOptionStatus);
const notify = jest.fn<void, [MenuNotice]>();

const ON_SALE = makeProductStatus({ productId: 12, enabled: true });
const SWITCHED_OFF = makeProductStatus({ productId: 11, enabled: false, keetaStatus: "SOLD_OUT", soldOutReason: "SWITCHED_OFF" });
const STATUSES = makeStatuses({ products: [ON_SALE, SWITCHED_OFF] });

function wrapper({ children }: { children: React.ReactNode }): React.JSX.Element {
    return React.createElement(MenuNoticeContext.Provider, { value: notify }, children);
}

function strict({ children }: { children: React.ReactNode }): React.JSX.Element {
    return React.createElement(React.StrictMode, null, wrapper({ children }));
}

async function loaded() {
    const hook = renderHook(() => useKeetaStatuses(), { wrapper });
    act(() => hook.result.current.ensureLoaded());
    await waitFor(() => expect(hook.result.current.status).toBe("ready"));
    return hook;
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(done => {
        resolve = done;
    });
    return { promise, resolve };
}

beforeEach(() => {
    mockRead.mockReset();
    mockSet.mockReset();
    mockSetOption.mockReset();
    notify.mockReset();
    mockRead.mockResolvedValue(STATUSES);
});

describe("useKeetaStatuses", () => {
    it("reads the statuses once however often ensureLoaded is called", async () => {
        const { result } = renderHook(
            () => {
                const store = useKeetaStatuses();
                React.useEffect(() => store.ensureLoaded(), [store]);
                return store;
            },
            { wrapper: strict }
        );

        await waitFor(() => expect(result.current.status).toBe("ready"));
        act(() => result.current.ensureLoaded());

        expect(mockRead).toHaveBeenCalledTimes(1);
        expect(result.current.products.get(12)).toEqual(ON_SALE);
    });

    it("keeps the rows already read when a reload fails", async () => {
        const { result } = await loaded();
        mockRead.mockRejectedValueOnce(new KeetaApiError("Down", 500));

        await act(() => result.current.reload());

        expect(result.current.status).toBe("error");
        expect(result.current.error).toBe("Down");
        expect(result.current.products.get(12)).toEqual(ON_SALE);
    });

    it("holds the asked value as pending, then takes the server's answer", async () => {
        const { result } = await loaded();
        const answer = deferred<KeetaStatusChangeTO>();
        mockSet.mockReturnValue(answer.promise);

        act(() => void result.current.setProductEnabled(12, false));

        expect(result.current.pendingProducts).toEqual({ 12: false });
        const off = makeProductStatus({ productId: 12, enabled: false, keetaStatus: "SOLD_OUT", soldOutReason: "SWITCHED_OFF" });
        await act(async () => answer.resolve(makeStatusChange({ enabled: false, product: off })));

        expect(result.current.pendingProducts).toEqual({});
        expect(result.current.products.get(12)).toEqual(off);
        expect(mockSet).toHaveBeenCalledWith(12, false);
        expect(notify).toHaveBeenCalledWith({ kind: "message", text: "Sold out on Keeta", severity: "success" });
    });

    it("rolls the switch back to the stored value on a 502", async () => {
        const { result } = await loaded();
        const failed = makeStatusChange({
            outcome: "FAILED",
            enabled: true,
            product: ON_SALE,
            shops: [makeShopPush({ outcome: "REFUSED", keetaMessage: "Under review" })],
        });
        mockSet.mockResolvedValue(failed);

        await act(() => result.current.setProductEnabled(12, false));

        expect(result.current.products.get(12)?.enabled).toBe(true);
        expect(result.current.pendingProducts).toEqual({});
        expect(notify).toHaveBeenCalledWith({
            kind: "message",
            text: "Keeta refused the change, so nothing was changed: Under review",
            severity: "error",
        });
    });

    it("rolls back and says why when the request itself fails", async () => {
        const { result } = await loaded();
        mockSet.mockRejectedValue(new KeetaApiError("No Keeta product 12", 404));

        await act(() => result.current.setProductEnabled(12, false));

        expect(result.current.products.get(12)).toEqual(ON_SALE);
        expect(result.current.pendingProducts).toEqual({});
        expect(notify).toHaveBeenCalledWith({
            kind: "message",
            text: "Could not change the Keeta status: No Keeta product 12",
            severity: "error",
        });
    });

    it("keeps the switch on SAVED_NOT_PUSHED", async () => {
        const { result } = await loaded();
        const off = makeProductStatus({ productId: 12, enabled: false, keetaStatus: "SOLD_OUT", soldOutReason: "SWITCHED_OFF" });
        mockSet.mockResolvedValue(makeStatusChange({ outcome: "SAVED_NOT_PUSHED", enabled: false, product: off, shops: [] }));

        await act(() => result.current.setProductEnabled(12, false));

        expect(result.current.products.get(12)?.enabled).toBe(false);
        expect(notify).toHaveBeenCalledWith({
            kind: "message",
            text: "Saved. It reaches Keeta at the next Send to Keeta.",
            severity: "warning",
        });
    });

    it("follows change.enabled and shows the backend's message for an outcome it does not know", async () => {
        const { result } = await loaded();
        mockSet.mockResolvedValue(Object.assign(makeStatusChange({ enabled: false, message: "Something new happened" }), { outcome: "SOMETHING_NEW" }));

        await act(() => result.current.setProductEnabled(12, false));

        expect(result.current.products.get(12)?.enabled).toBe(false);
        expect(notify).toHaveBeenCalledWith({ kind: "message", text: "Something new happened", severity: "warning" });
    });

    it("ignores a second flip while the first is out", async () => {
        const { result } = await loaded();
        const answer = deferred<KeetaStatusChangeTO>();
        mockSet.mockReturnValue(answer.promise);

        act(() => void result.current.setProductEnabled(12, false));
        await act(() => result.current.setProductEnabled(12, true));

        expect(mockSet).toHaveBeenCalledTimes(1);
        expect(result.current.pendingProducts).toEqual({ 12: false });
        await act(async () => answer.resolve(makeStatusChange({ product: ON_SALE, enabled: true })));
    });

    it("ignores a flip for a row with no status", async () => {
        const { result } = await loaded();

        await act(() => result.current.setProductEnabled(999, false));

        expect(mockSet).not.toHaveBeenCalled();
    });

    it("discards a read that was out when a toggle answered, and reads again", async () => {
        const { result } = await loaded();
        const staleRead = deferred<KeetaCatalogStatusesTO>();
        mockRead.mockReturnValueOnce(staleRead.promise);
        act(() => void result.current.reload());
        const off = makeProductStatus({ productId: 12, enabled: false, keetaStatus: "SOLD_OUT", soldOutReason: "SWITCHED_OFF" });
        mockSet.mockResolvedValue(makeStatusChange({ enabled: false, product: off }));
        mockRead.mockResolvedValueOnce(makeStatuses({ products: [off, SWITCHED_OFF] }));

        await act(() => result.current.setProductEnabled(12, false));
        await act(async () => staleRead.resolve(STATUSES));

        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(mockRead).toHaveBeenCalledTimes(3);
        expect(result.current.products.get(12)?.enabled).toBe(false);
    });

    it("re-reads every status after an option toggle", async () => {
        const option = makeOptionStatus({ optionId: 501, enabled: true });
        mockRead.mockResolvedValue(makeStatuses({ products: [ON_SALE], options: [option] }));
        const { result } = await loaded();
        const off = makeOptionStatus({ optionId: 501, enabled: false, keetaStatus: "SOLD_OUT", soldOutReason: "SWITCHED_OFF" });
        mockSetOption.mockResolvedValue(makeStatusChange({ enabled: false, option: off }));
        const productOff = makeProductStatus({ productId: 12, enabled: true, keetaStatus: "SOLD_OUT", soldOutReason: "REQUIRED_GROUP" });
        mockRead.mockResolvedValue(makeStatuses({ products: [productOff], options: [off] }));

        await act(() => result.current.setOptionEnabled(501, false));

        await waitFor(() => expect(result.current.products.get(12)?.soldOutReason).toBe("REQUIRED_GROUP"));
        expect(mockSetOption).toHaveBeenCalledWith(501, false);
        expect(mockRead).toHaveBeenCalledTimes(2);
        expect(result.current.options.get(501)).toEqual(off);
        expect(result.current.pendingOptions).toEqual({});
    });

    it("holds an option's asked value as pending and takes the reverted row on a failure", async () => {
        const option = makeOptionStatus({ optionId: 501, enabled: true });
        mockRead.mockResolvedValue(makeStatuses({ options: [option] }));
        const { result } = await loaded();
        const answer = deferred<KeetaStatusChangeTO>();
        mockSetOption.mockReturnValue(answer.promise);

        act(() => void result.current.setOptionEnabled(501, false));
        expect(result.current.pendingOptions).toEqual({ 501: false });
        await act(async () =>
            answer.resolve(makeStatusChange({ outcome: "FAILED", enabled: true, option, shops: [makeShopPush({ outcome: "UNREACHABLE" })] }))
        );

        expect(result.current.options.get(501)?.enabled).toBe(true);
        expect(result.current.pendingOptions).toEqual({});
        expect(notify).toHaveBeenCalledWith(expect.objectContaining({ severity: "error" }));
    });

    it("rolls an option back and says why when the request itself fails", async () => {
        const option = makeOptionStatus({ optionId: 501, enabled: true });
        mockRead.mockResolvedValue(makeStatuses({ options: [option] }));
        const { result } = await loaded();
        mockSetOption.mockRejectedValue(new KeetaApiError("No Keeta option 501", 404));

        await act(() => result.current.setOptionEnabled(501, false));

        expect(result.current.options.get(501)).toEqual(option);
        expect(result.current.pendingOptions).toEqual({});
        expect(notify).toHaveBeenCalledWith({
            kind: "message",
            text: "Could not change the Keeta status: No Keeta option 501",
            severity: "error",
        });
    });

    it("ignores an option flip for an option with no status", async () => {
        const { result } = await loaded();

        await act(() => result.current.setOptionEnabled(999, false));

        expect(mockSetOption).not.toHaveBeenCalled();
    });
});
