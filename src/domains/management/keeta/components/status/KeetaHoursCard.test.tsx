import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaHoursCard } from "./KeetaHoursCard";
import { compareKeetaHours, pushKeetaHours } from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaHoursResultTO } from "../../types";
import { makeHoursResult, makeStore, makeWeek } from "../../keetaFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockCompare = jest.mocked(compareKeetaHours);
const mockPush = jest.mocked(pushKeetaHours);

const OURS = makeWeek([32400, 82800], ["fri"]); // 09:00-23:00, Friday closed
const KEETA = { ...makeWeek([32400, 82800], ["fri"]), tue: [{ startTime: 36000, endTime: 82800 }] }; // Tuesday opens at 10:00

function renderCard(onPushed: () => void = () => undefined): void {
    render(<KeetaHoursCard store={makeStore()} onPushed={onPushed} />);
}

function dryRunResult(overrides: Partial<KeetaHoursResultTO> = {}): KeetaHoursResultTO {
    return makeHoursResult({ outcome: "DRY_RUN", payload: OURS, errors: [], warnings: [], ...overrides });
}

beforeEach(() => {
    mockCompare.mockReset();
    mockPush.mockReset();
});

describe("KeetaHoursCard: compare", () => {
    it("says the hours match when they do", async () => {
        mockCompare.mockResolvedValue(makeHoursResult({ matches: true, payload: OURS, keetaHours: OURS, differingDays: [] }));
        renderCard();

        fireEvent.click(screen.getByTestId("keeta-hours-compare-101"));

        expect((await screen.findByTestId("keeta-hours-comparison-101")).textContent).toContain("Our weekly hours match Keeta's.");
        expect(mockCompare).toHaveBeenCalledWith(101);
        expect(screen.queryByTestId("keeta-week-table")).toBeNull();
    });

    it("shows the differing days with both weeks", async () => {
        mockCompare.mockResolvedValue(makeHoursResult({ matches: false, payload: OURS, keetaHours: KEETA, differingDays: ["tue"] }));
        renderCard();

        fireEvent.click(screen.getByTestId("keeta-hours-compare-101"));

        const tuesday = await screen.findByTestId("keeta-week-row-tue");
        expect(tuesday.getAttribute("data-differs")).toBe("true");
        expect(tuesday.textContent).toContain("09:00–23:00");
        expect(tuesday.textContent).toContain("10:00–23:00");
        expect(screen.getByTestId("keeta-week-row-mon").getAttribute("data-differs")).toBe("false");
        expect(screen.getByTestId("keeta-week-row-fri").textContent).toContain("Closed");
    });

    it("tells a day Keeta did not send apart from a closed day", async () => {
        const { tue: _sent, ...withoutTuesday } = KEETA;
        mockCompare.mockResolvedValue(makeHoursResult({ matches: false, payload: OURS, keetaHours: withoutTuesday, differingDays: ["tue"] }));
        renderCard();

        fireEvent.click(screen.getByTestId("keeta-hours-compare-101"));

        const cells = within(await screen.findByTestId("keeta-week-row-tue")).getAllByRole("cell");
        expect(cells[2].textContent).toBe("—");
    });

    it("says our schedule is unusable instead of claiming a match", async () => {
        mockCompare.mockResolvedValue(
            makeHoursResult({ errors: [{ code: "OVERLAP", day: "Thursday", message: "Two shifts overlap" }] })
        );
        renderCard();

        fireEvent.click(screen.getByTestId("keeta-hours-compare-101"));

        const result = await screen.findByTestId("keeta-hours-comparison-101");
        expect(result.textContent).toContain("cannot be turned into Keeta hours");
        expect(result.textContent).toContain("OVERLAP");
        expect(result.textContent).toContain("Two shifts overlap");
        expect(result.textContent).not.toContain("match Keeta");
    });

    it("shows Keeta's code and message when Keeta refuses the read", async () => {
        mockCompare.mockResolvedValue(
            makeHoursResult({ outcome: "KEETA_REJECTED", keetaCode: 107000711, keetaMessage: "Shop is not authorized" })
        );
        renderCard();

        fireEvent.click(screen.getByTestId("keeta-hours-compare-101"));

        const result = await screen.findByTestId("keeta-hours-comparison-101");
        expect(result.textContent).toContain("Keeta refused the request.");
        expect(result.textContent).toContain("Keeta answered 107000711: Shop is not authorized");
    });

    it("shows an unreachable Keeta without inventing a code", async () => {
        mockCompare.mockResolvedValue(makeHoursResult({ outcome: "KEETA_UNREACHABLE", keetaMessage: "Keeta unreachable" }));
        renderCard();

        fireEvent.click(screen.getByTestId("keeta-hours-compare-101"));

        const result = await screen.findByTestId("keeta-hours-comparison-101");
        expect(result.textContent).toContain("Keeta could not be reached.");
        expect(result.textContent).toContain("Keeta said: Keeta unreachable");
    });

    it("shows the message of a request that failed outright", async () => {
        mockCompare.mockRejectedValue(new KeetaApiError("Access Denied", 403));
        renderCard();

        fireEvent.click(screen.getByTestId("keeta-hours-compare-101"));

        expect((await screen.findByTestId("keeta-hours-error-101")).textContent).toBe("Access Denied");
    });
});

describe("KeetaHoursCard: push", () => {
    it("runs a dry run, shows the week, and only a confirmation sends it live", async () => {
        const onPushed = jest.fn();
        mockPush
            .mockResolvedValueOnce(dryRunResult())
            .mockResolvedValueOnce(makeHoursResult({ outcome: "PUSHED", payload: OURS }));
        renderCard(onPushed);

        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));

        const sheet = await screen.findByTestId("keeta-hours-preview-101");
        expect(mockPush).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenLastCalledWith(101, true);
        expect(within(sheet).getByTestId("keeta-week-row-mon").textContent).toContain("09:00–23:00");
        expect(onPushed).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId("keeta-hours-confirm-101"));

        await waitFor(() => expect(mockPush).toHaveBeenLastCalledWith(101, false));
        expect((await screen.findByTestId("keeta-hours-push-result-101")).textContent).toContain("Hours sent to Keeta.");
        expect(onPushed).toHaveBeenCalledTimes(1);
        // The sheet leaves with a transition, so it is gone a moment later, not at once.
        await waitFor(() => expect(screen.queryByTestId("keeta-hours-preview-101")).toBeNull());
    });

    it("sends nothing when the owner cancels after the dry run", async () => {
        mockPush.mockResolvedValue(dryRunResult());
        renderCard();
        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));
        await screen.findByTestId("keeta-hours-preview-101");

        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

        await waitFor(() => expect(screen.queryByTestId("keeta-hours-preview-101")).toBeNull());
        expect(mockPush).toHaveBeenCalledTimes(1);
    });

    it("shows the dry run's warnings next to the week", async () => {
        mockPush.mockResolvedValue(
            dryRunResult({ warnings: [{ code: "DAY_MISSING", day: "Sunday", message: "Sunday has no hours and is sent closed" }] })
        );
        renderCard();

        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));

        expect((await screen.findByTestId("keeta-hours-preview-warnings")).textContent).toContain("Sunday has no hours and is sent closed");
    });

    it("shows DISABLED in words when the switched-off backend refuses the live push, and does not report it as pushed", async () => {
        const onPushed = jest.fn();
        // The dry run answers even with the integration off; only the live call is refused.
        mockPush
            .mockResolvedValueOnce(dryRunResult())
            .mockResolvedValueOnce(makeHoursResult({ outcome: "DISABLED" }));
        renderCard(onPushed);
        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));
        await screen.findByTestId("keeta-hours-preview-101");

        fireEvent.click(screen.getByTestId("keeta-hours-confirm-101"));

        expect((await screen.findByTestId("keeta-hours-push-result-101")).textContent)
            .toContain("The Keeta integration is switched off, so nothing was sent.");
        await waitFor(() => expect(screen.queryByTestId("keeta-hours-preview-101")).toBeNull());
        expect(mockPush).toHaveBeenLastCalledWith(101, false);
        expect(onPushed).not.toHaveBeenCalled();
    });

    it("lists why a closed week was refused", async () => {
        mockPush.mockResolvedValue(
            makeHoursResult({ outcome: "CLOSED_WEEK", errors: [{ code: "CLOSED_WEEK", day: null, message: "Every day is closed" }] })
        );
        renderCard();

        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));

        const result = await screen.findByTestId("keeta-hours-push-result-101");
        expect(result.textContent).toContain("our schedule has no open day");
        expect(result.textContent).toContain("Every day is closed");
    });

    it("shows Keeta's code and message when Keeta rejects the live push, and does not report it as pushed", async () => {
        const onPushed = jest.fn();
        mockPush
            .mockResolvedValueOnce(dryRunResult())
            .mockResolvedValueOnce(makeHoursResult({ outcome: "KEETA_REJECTED", keetaCode: 107000600, keetaMessage: "Hours overlap" }));
        renderCard(onPushed);
        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));
        await screen.findByTestId("keeta-hours-preview-101");

        fireEvent.click(screen.getByTestId("keeta-hours-confirm-101"));

        const result = await screen.findByTestId("keeta-hours-push-result-101");
        expect(result.textContent).toContain("Keeta refused the request.");
        expect(result.textContent).toContain("Keeta answered 107000600: Hours overlap");
        expect(onPushed).not.toHaveBeenCalled();
    });

    it("keeps both buttons disabled while the dry run is in flight", async () => {
        let finish: (value: KeetaHoursResultTO) => void = () => undefined;
        mockPush.mockReturnValue(new Promise(resolve => { finish = resolve; }));
        renderCard();
        const push = screen.getByTestId("keeta-hours-push-101") as HTMLButtonElement;
        const compare = screen.getByTestId("keeta-hours-compare-101") as HTMLButtonElement;

        fireEvent.click(push);
        fireEvent.click(push);

        await waitFor(() => expect(push.disabled).toBe(true));
        expect(compare.disabled).toBe(true);
        expect(mockPush).toHaveBeenCalledTimes(1);
        finish(makeHoursResult({ outcome: "NO_SCHEDULE" }));
        await screen.findByTestId("keeta-hours-push-result-101");
    });
});

describe("KeetaHoursCard: more refusals and the live step", () => {
    it("lists the errors of an invalid week at the dry run and offers no confirmation", async () => {
        mockPush.mockResolvedValue(
            makeHoursResult({
                outcome: "INVALID",
                errors: [{ code: "OVERLAP", day: "Thursday", message: "Two shifts overlap" }],
            })
        );
        renderCard();

        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));

        const result = await screen.findByTestId("keeta-hours-push-result-101");
        expect(result.textContent).toContain("Not sent: the data has errors that must be fixed first.");
        expect(result.textContent).toContain("OVERLAP");
        expect(result.textContent).toContain("Thursday");
        expect(result.textContent).toContain("Two shifts overlap");
        expect(screen.queryByTestId("keeta-hours-preview-101")).toBeNull();
        expect(mockPush).toHaveBeenCalledTimes(1);
    });

    it.each([
        ["NO_ACTIVE_TOKEN", "There is no active Keeta authorization"],
        ["NO_SCHEDULE", "This branch has no working hours saved"],
        ["SHOP_NOT_MAPPED", "This shop is not linked to a branch yet"],
        ["BUSY", "Another menu, store or hours operation is running"],
    ] as const)("shows %s in words at the dry run", async (outcome, wording) => {
        mockPush.mockResolvedValue(makeHoursResult({ outcome }));
        renderCard();

        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));

        expect((await screen.findByTestId("keeta-hours-push-result-101")).textContent).toContain(wording);
        expect(screen.queryByTestId("keeta-hours-preview-101")).toBeNull();
    });

    it("shows an unreachable Keeta at the dry run", async () => {
        mockPush.mockResolvedValue(makeHoursResult({ outcome: "KEETA_UNREACHABLE", keetaMessage: "Keeta unreachable" }));
        renderCard();

        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));

        const result = await screen.findByTestId("keeta-hours-push-result-101");
        expect(result.textContent).toContain("Keeta could not be reached.");
        expect(result.textContent).toContain("Keeta said: Keeta unreachable");
    });

    it("shows the message of a dry run that failed outright", async () => {
        mockPush.mockRejectedValue(new KeetaApiError("Access Denied", 403));
        renderCard();

        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));

        expect((await screen.findByTestId("keeta-hours-error-101")).textContent).toBe("Access Denied");
        expect(screen.queryByTestId("keeta-hours-preview-101")).toBeNull();
    });

    it("shows the dry run's week with ours alone, closed days as Closed", async () => {
        mockPush.mockResolvedValue(dryRunResult());
        renderCard();

        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));

        const friday = await screen.findByTestId("keeta-week-row-fri");
        expect(friday.textContent).toContain("Closed");
        expect(within(friday).getAllByRole("cell")).toHaveLength(2);
    });

    it("sends the live push once for a double click on Send, and holds Cancel while it runs", async () => {
        let finish: (value: KeetaHoursResultTO) => void = () => undefined;
        mockPush
            .mockResolvedValueOnce(dryRunResult())
            .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
        renderCard();
        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));
        const confirm = (await screen.findByTestId("keeta-hours-confirm-101")) as HTMLButtonElement;

        fireEvent.click(confirm);
        fireEvent.click(confirm);

        await waitFor(() => expect(confirm.disabled).toBe(true));
        expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(true);
        expect(mockPush).toHaveBeenCalledTimes(2);
        expect(mockPush).toHaveBeenLastCalledWith(101, false);
        finish(makeHoursResult({ outcome: "PUSHED", payload: OURS }));
        await screen.findByTestId("keeta-hours-push-result-101");
    });

    it("shows a live push that failed outright, closes the sheet, and does not report it as pushed", async () => {
        const onPushed = jest.fn();
        mockPush
            .mockResolvedValueOnce(dryRunResult())
            .mockRejectedValueOnce(new KeetaApiError("Request failed (HTTP 500)", 500));
        renderCard(onPushed);
        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));
        await screen.findByTestId("keeta-hours-preview-101");

        fireEvent.click(screen.getByTestId("keeta-hours-confirm-101"));

        expect((await screen.findByTestId("keeta-hours-error-101")).textContent).toBe("Request failed (HTTP 500)");
        await waitFor(() => expect(screen.queryByTestId("keeta-hours-preview-101")).toBeNull());
        expect(onPushed).not.toHaveBeenCalled();
    });

    it("drops a comparison that a successful push has made stale", async () => {
        mockCompare.mockResolvedValue(makeHoursResult({ matches: false, payload: OURS, keetaHours: KEETA, differingDays: ["tue"] }));
        mockPush
            .mockResolvedValueOnce(dryRunResult())
            .mockResolvedValueOnce(makeHoursResult({ outcome: "PUSHED", payload: OURS }));
        renderCard();
        fireEvent.click(screen.getByTestId("keeta-hours-compare-101"));
        await screen.findByTestId("keeta-hours-comparison-101");
        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));
        await screen.findByTestId("keeta-hours-preview-101");

        fireEvent.click(screen.getByTestId("keeta-hours-confirm-101"));

        await screen.findByTestId("keeta-hours-push-result-101");
        expect(screen.queryByTestId("keeta-hours-comparison-101")).toBeNull();
    });

    it("clears the previous push answer when a new push starts", async () => {
        mockPush
            .mockResolvedValueOnce(makeHoursResult({ outcome: "NO_SCHEDULE" }))
            .mockResolvedValueOnce(dryRunResult());
        renderCard();
        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));
        await screen.findByTestId("keeta-hours-push-result-101");

        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));

        await screen.findByTestId("keeta-hours-preview-101");
        expect(screen.queryByTestId("keeta-hours-push-result-101")).toBeNull();
    });

    it("keeps a comparison on screen after a push that Keeta refused", async () => {
        mockCompare.mockResolvedValue(makeHoursResult({ matches: false, payload: OURS, keetaHours: KEETA, differingDays: ["tue"] }));
        mockPush
            .mockResolvedValueOnce(dryRunResult())
            .mockResolvedValueOnce(makeHoursResult({ outcome: "KEETA_REJECTED", keetaCode: 107000600, keetaMessage: "Hours overlap" }));
        renderCard();
        fireEvent.click(screen.getByTestId("keeta-hours-compare-101"));
        await screen.findByTestId("keeta-hours-comparison-101");
        fireEvent.click(screen.getByTestId("keeta-hours-push-101"));
        await screen.findByTestId("keeta-hours-preview-101");

        fireEvent.click(screen.getByTestId("keeta-hours-confirm-101"));

        await screen.findByTestId("keeta-hours-push-result-101");
        expect(screen.getByTestId("keeta-hours-comparison-101")).toBeTruthy();
    });

    it("disables both buttons while a comparison is in flight, so a double click reads Keeta once", async () => {
        let finish: (value: KeetaHoursResultTO) => void = () => undefined;
        mockCompare.mockReturnValue(new Promise(resolve => { finish = resolve; }));
        renderCard();
        const compare = screen.getByTestId("keeta-hours-compare-101") as HTMLButtonElement;
        const push = screen.getByTestId("keeta-hours-push-101") as HTMLButtonElement;

        fireEvent.click(compare);
        fireEvent.click(compare);

        await waitFor(() => expect(compare.disabled).toBe(true));
        expect(push.disabled).toBe(true);
        expect(mockCompare).toHaveBeenCalledTimes(1);
        finish(makeHoursResult({ matches: true, payload: OURS, keetaHours: OURS, differingDays: [] }));
        await screen.findByTestId("keeta-hours-comparison-101");
        expect(compare.disabled).toBe(false);
    });
});

