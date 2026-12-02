import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "../../../../../shared/i18n";

import { OptionList } from "./OptionList";
import { KeetaStatusProvider } from "../../context/KeetaStatusContext";
import { MenuNoticeProvider } from "../../../menu-editor/context/MenuNoticeContext";
import { fetchKeetaStatuses, setKeetaOptionStatus } from "../../../../../shared/api/keeta";
import { makeGroup, makeProductStatus, makeShopPush, makeStatusChange, makeStatuses } from "../../keetaCatalogFixtures.testutil";
import { makeGroupDetail, makeOption, makeOptionStatus } from "../../keetaGroupFixtures.testutil";
import type { KeetaGroupDetailTO, KeetaOptionStatusTO } from "../../types";

jest.mock("../../../../../shared/api/keeta");

const mockStatuses = jest.mocked(fetchKeetaStatuses);
const mockSet = jest.mocked(setKeetaOptionStatus);

const GARLIC = makeOption({ id: 501, groupId: 41, code: "opt-501", displayName: "Garlic mayo" });
const RANCH = makeOption({ id: 502, groupId: 41, code: "opt-502", displayName: "Ranch" });
const BBQ = makeOption({ id: 503, groupId: 41, code: "opt-503", displayName: "BBQ" });

const on = (optionId: number): KeetaOptionStatusTO => makeOptionStatus({ optionId, code: `opt-${optionId}`, groupId: 41 });
const off = (optionId: number): KeetaOptionStatusTO =>
    makeOptionStatus({ optionId, code: `opt-${optionId}`, groupId: 41, enabled: false, keetaStatus: "SOLD_OUT", soldOutReason: "SWITCHED_OFF" });

function detailOf(minNumber: number, options = [GARLIC, RANCH, BBQ]): KeetaGroupDetailTO {
    return makeGroupDetail({ group: makeGroup({ id: 41, minNumber }), options });
}

function Harness({ detail }: { detail: KeetaGroupDetailTO }): React.JSX.Element {
    return (
        <MenuNoticeProvider>
            <KeetaStatusProvider>
                <OptionList detail={detail} onOpen={jest.fn<void, [unknown]>()} onReorder={() => Promise.resolve()} />
            </KeetaStatusProvider>
        </MenuNoticeProvider>
    );
}

function switchOf(id: number): HTMLInputElement {
    const input = screen.getByTestId(`keeta-option-switch-${id}`);
    if (!(input instanceof HTMLInputElement)) throw new Error("the switch is not an input");
    return input;
}

beforeEach(() => {
    mockStatuses.mockReset();
    mockSet.mockReset();
    mockStatuses.mockResolvedValue(makeStatuses({ options: [on(501), off(502), on(503)] }));
});

describe("OptionList: the Sell on Keeta switches", () => {
    it("shows each option's pill and switch beside its drag handle", async () => {
        render(<Harness detail={detailOf(0)} />);

        await screen.findByTestId("keeta-option-status-501");

        expect(screen.getByTestId("keeta-option-status-501").textContent).toBe("On sale");
        expect(screen.getByTestId("keeta-option-status-502").textContent).toBe("Sold out");
        expect(switchOf(501).checked).toBe(true);
        expect(switchOf(502).checked).toBe(false);
        const row = screen.getByTestId("keeta-option-row-501");
        expect(row.contains(screen.getByTestId("keeta-option-501-handle"))).toBe(true);
        expect(row.contains(switchOf(501))).toBe(true);
    });

    it("shows a seeded option not available at the branch, naming it", async () => {
        const seeded = makeOptionStatus({
            optionId: 501,
            keetaStatus: "SOLD_OUT",
            soldOutReason: "NOT_AVAILABLE_AT_BRANCH",
            unavailableAt: [{ branchId: "branch-b", branchName: "Seef" }],
        });
        mockStatuses.mockResolvedValue(makeStatuses({ options: [seeded, on(502), on(503)] }));
        render(<Harness detail={detailOf(0)} />);

        await screen.findByTestId("keeta-option-status-501");

        expect(screen.getByTestId("keeta-option-status-501").textContent).toBe("Sold out (not available at the branch)");
        expect(screen.getByTestId("keeta-option-status-note-501").textContent).toContain("Seef");
        expect(switchOf(501).disabled).toBe(false);
    });

    it("switches a custom option off, toasts it and re-reads the statuses", async () => {
        mockSet.mockResolvedValue(makeStatusChange({ enabled: false, option: off(501) }));
        render(<Harness detail={detailOf(0)} />);
        await screen.findByTestId("keeta-option-status-501");
        mockStatuses.mockResolvedValue(makeStatuses({ options: [off(501), off(502), on(503)] }));

        fireEvent.click(switchOf(501));

        await screen.findByText("Sold out on Keeta");
        expect(mockSet).toHaveBeenCalledWith(501, false);
        await waitFor(() => expect(mockStatuses).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.getByTestId("keeta-option-status-501").textContent).toBe("Sold out"));
    });

    it("toasts the required-group sentence naming the products", async () => {
        mockSet.mockResolvedValue(
            makeStatusChange({
                enabled: false,
                option: off(503),
                requiredGroup: {
                    groupId: 41,
                    groupCode: "grp-41",
                    groupName: "Sauce choice",
                    products: [
                        { id: 12, code: "spu-12", displayName: "Margherita Medium" },
                        { id: 31, code: "spu-31", displayName: null },
                    ],
                },
            })
        );
        render(<Harness detail={detailOf(1)} />);
        await screen.findByTestId("keeta-option-status-503");

        fireEvent.click(switchOf(503));

        await screen.findByText("This is the last option on sale in a required group, so these products go sold out on Keeta: Margherita Medium, spu-31.");
        await waitFor(() => expect(mockStatuses).toHaveBeenCalledTimes(2));
    });

    it("shows the required alert when no option of a required group is on sale", async () => {
        mockStatuses.mockResolvedValue(makeStatuses({ options: [off(501), off(502), off(503)] }));
        render(<Harness detail={detailOf(1)} />);

        await screen.findByTestId("keeta-options-required-sold-out");
    });

    it("shows no required alert while one option of a required group is on sale", async () => {
        render(<Harness detail={detailOf(1)} />);
        await screen.findByTestId("keeta-option-status-501");

        expect(screen.queryByTestId("keeta-options-required-sold-out")).toBeNull();
    });

    it("shows no required alert for an optional group", async () => {
        mockStatuses.mockResolvedValue(makeStatuses({ options: [off(501), off(502), off(503)] }));
        render(<Harness detail={detailOf(0)} />);
        await screen.findByTestId("keeta-option-status-501");

        expect(screen.queryByTestId("keeta-options-required-sold-out")).toBeNull();
    });

    it("rolls the option switch back on FAILED", async () => {
        mockSet.mockResolvedValue(
            makeStatusChange({
                outcome: "FAILED",
                enabled: true,
                option: on(501),
                shops: [makeShopPush({ outcome: "REFUSED", keetaMessage: "Status cannot be changed during review" })],
            })
        );
        render(<Harness detail={detailOf(0)} />);
        await screen.findByTestId("keeta-option-status-501");

        fireEvent.click(switchOf(501));

        await screen.findByText("Keeta refused the change, so nothing was changed: Status cannot be changed during review");
        await waitFor(() => expect(switchOf(501).checked).toBe(true));
        expect(switchOf(501).disabled).toBe(false);
    });

    it("re-reads the statuses once when an option has none yet", async () => {
        mockStatuses.mockResolvedValue(makeStatuses({ products: [makeProductStatus()], options: [on(501), on(502)] }));
        render(<Harness detail={detailOf(0)} />);

        await waitFor(() => expect(mockStatuses).toHaveBeenCalledTimes(2));
        await screen.findByTestId("keeta-option-status-501");

        expect(mockStatuses).toHaveBeenCalledTimes(2);
        expect(screen.queryByTestId("keeta-option-status-503")).toBeNull();
    });

    it("shows the statuses error with Retry and no switches", async () => {
        mockStatuses.mockRejectedValue(new Error("down"));
        render(<Harness detail={detailOf(0)} />);

        await screen.findByTestId("keeta-statuses-error");

        expect(screen.queryByTestId("keeta-option-switch-501")).toBeNull();
        expect(screen.getByTestId("keeta-statuses-retry")).toBeTruthy();
    });
});
