import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaStatusTab } from "./KeetaStatusTab";
import { useKeetaStatus } from "../../hooks/useKeetaStatus";
import { ManagementBranchScopeProvider } from "../../../_shared/context/ManagementBranchScope";
import { fetchKeetaStatus, fetchKeetaSyncs, mapKeetaShopToBranch, pushKeetaHours, runKeetaConnectionTest } from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaConnectionTestTO, KeetaShopTO } from "../../types";
import { BRANCHES, BRANCH_ADLIYA_ID, BRANCH_SEEF_ID, makeHoursResult, makeShop, makeStatus, makeStore, makeWeek } from "../../keetaFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockFetchStatus = jest.mocked(fetchKeetaStatus);
const mockMapShop = jest.mocked(mapKeetaShopToBranch);
const mockConnectionTest = jest.mocked(runKeetaConnectionTest);
const mockPushHours = jest.mocked(pushKeetaHours);
const mockHistory = jest.mocked(fetchKeetaSyncs);

// The tab renders whatever the shared status hook hands it, so the harness is the screen's own wiring.
function Harness({ menu }: { menu?: React.ReactNode }): React.JSX.Element | null {
    const keeta = useKeetaStatus();
    return keeta.status ? <KeetaStatusTab status={keeta.status} keeta={keeta} menu={menu} /> : null;
}

function renderTab(): void {
    render(
        <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
            <Harness />
        </ManagementBranchScopeProvider>
    );
}

function branchSelectOf(shopId: number): HTMLElement {
    return within(screen.getByTestId(`keeta-shop-branch-${shopId}`)).getByRole("combobox");
}

beforeEach(() => {
    // Integration, the connection test and the webhooks sit in the Technical card, folded by default; open it.
    window.localStorage.clear();
    window.localStorage.setItem("keetaAdmin.section.technical", "expanded");
    mockFetchStatus.mockReset();
    mockMapShop.mockReset();
    mockConnectionTest.mockReset();
    mockPushHours.mockReset();
    mockFetchStatus.mockResolvedValue(makeStatus());
    mockHistory.mockReset();
    mockHistory.mockResolvedValue([]);
});

describe("KeetaStatusTab: what it shows", () => {
    it("renders the sync history, reading it once", async () => {
        renderTab();

        expect(await screen.findByTestId("keeta-sync-history")).toBeTruthy();
        expect(mockHistory).toHaveBeenCalledTimes(1);
    });

    it("folds the technical settings by default, mounting none of them, and opens them on a tap", async () => {
        window.localStorage.clear();
        renderTab();

        await screen.findByTestId("keeta-status-tab");
        expect(screen.getByTestId("keeta-technical-toggle").getAttribute("aria-expanded")).toBe("false");
        expect(screen.getByTestId("keeta-technical-toggle").textContent).toContain("Technical");
        expect(screen.queryByTestId("keeta-webhooks-card")).toBeNull();
        expect(screen.getByTestId("keeta-shops-card")).toBeTruthy();

        fireEvent.click(screen.getByTestId("keeta-technical-toggle"));

        expect(await screen.findByTestId("keeta-webhooks-card")).toBeTruthy();
        expect(window.localStorage.getItem("keetaAdmin.section.technical")).toBe("expanded");
    });

    it("shows the menu slot right after the stores' open/pause cards and before the shops", async () => {
        render(
            <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
                <Harness menu={<div data-testid="menu-slot" />} />
            </ManagementBranchScopeProvider>
        );

        const slot = await screen.findByTestId("menu-slot");
        const shops = screen.getByTestId("keeta-shops-card");
        expect(slot.compareDocumentPosition(shops) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("shows the token's state and expiry", async () => {
        renderTab();

        expect((await screen.findByTestId("keeta-token-status")).textContent).toContain("Active");
        expect(screen.getByTestId("keeta-token-expiry").textContent).toContain("2026-11-05 09:15");
    });

    it("says the integration is enabled or disabled", async () => {
        mockFetchStatus.mockResolvedValue(makeStatus({ enabled: false }));

        renderTab();

        expect((await screen.findByTestId("keeta-integration-enabled")).textContent).toContain("Disabled");
    });

    it("shows a failed token refresh as a warning with the reason", async () => {
        mockFetchStatus.mockResolvedValue(
            makeStatus({ token: { exists: true, status: "ACTIVE", expiresAt: null, lastRefreshAt: null, lastRefreshError: "KeetaApiException: 5000 bad secret" } })
        );

        renderTab();

        expect((await screen.findByTestId("keeta-token-error")).textContent).toContain("KeetaApiException: 5000 bad secret");
    });

    it("says there is no authorization when no token is stored", async () => {
        mockFetchStatus.mockResolvedValue(
            makeStatus({ token: { exists: false, status: null, expiresAt: null, lastRefreshAt: null, lastRefreshError: null } })
        );

        renderTab();

        expect((await screen.findByTestId("keeta-token-status")).textContent).toContain("None stored");
    });

    it("lists each shop with its mapped branch", async () => {
        renderTab();

        const shop = await screen.findByTestId("keeta-shop-101");
        expect(shop.textContent).toContain("IC Pizza Seef");
        expect(branchSelectOf(101).textContent).toBe("Seef");
    });

    it("shows the last webhook per event, newest labelled, an unknown event as Event N", async () => {
        renderTab();

        const menuResult = await screen.findByTestId("keeta-webhook-1202");
        expect(menuResult.textContent).toContain("Menu sync result (1202)");
        expect(menuResult.textContent).toContain("2026-10-22 20:01");
        expect(screen.getByTestId("keeta-webhook-1101").textContent).toContain("Opening hours changed (1101)");
        expect(screen.getByTestId("keeta-webhook-9999").textContent).toContain("Event 9999");
    });

    it("says so when no webhook has arrived", async () => {
        mockFetchStatus.mockResolvedValue(makeStatus({ lastReceivedByEvent: [] }));

        renderTab();

        expect(await screen.findByTestId("keeta-webhooks-empty")).toBeTruthy();
    });

    it("shows the four inbox counts", async () => {
        renderTab();

        expect((await screen.findByTestId("keeta-inbox-RECEIVED")).textContent).toBe("Received: 1");
        expect(screen.getByTestId("keeta-inbox-PROCESSED").textContent).toBe("Processed: 12");
        expect(screen.getByTestId("keeta-inbox-IGNORED").textContent).toBe("Ignored: 3");
        expect(screen.getByTestId("keeta-inbox-FAILED").textContent).toBe("Failed: 2");
    });

    it("shows the store state of each shop", async () => {
        mockFetchStatus.mockResolvedValue(
            makeStatus({ stores: [makeStore({ pausedByUs: true, pausedBy: "owner", pausedAt: "2026-10-22T21:00:00", keetaOpen: false })] })
        );

        renderTab();

        expect((await screen.findByTestId("keeta-store-headline-101")).textContent).toContain("Paused from our POS");
        expect(screen.getByTestId("keeta-store-101").textContent).toContain("Yes, by owner at 2026-10-22 21:00");
    });

    it("points to Keeta authorization when there are no shops at all", async () => {
        mockFetchStatus.mockResolvedValue(makeStatus({ shops: [], stores: [] }));

        renderTab();

        expect((await screen.findByTestId("keeta-shops-empty")).textContent).toContain("Authorize the brand's shops in Keeta");
    });
});

describe("KeetaStatusTab: branch mapping", () => {
    it("maps the shop to the chosen branch, then reloads the status", async () => {
        mockMapShop.mockResolvedValue(makeShop({ branchId: BRANCH_ADLIYA_ID }));
        mockFetchStatus
            .mockResolvedValueOnce(makeStatus())
            .mockResolvedValueOnce(makeStatus({ shops: [makeShop({ branchId: BRANCH_ADLIYA_ID })] }));
        renderTab();
        await screen.findByTestId("keeta-shop-101");

        fireEvent.mouseDown(branchSelectOf(101));
        fireEvent.click(screen.getByRole("option", { name: "Adliya" }));

        await waitFor(() => expect(mockMapShop).toHaveBeenCalledWith(101, BRANCH_ADLIYA_ID));
        await waitFor(() => expect(mockFetchStatus).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(branchSelectOf(101).textContent).toBe("Adliya"));
    });

    it("shows the server's reason when the mapping is refused, and does not reload", async () => {
        mockMapShop.mockRejectedValue(new KeetaApiError("Branch Adliya is not active", 409));
        renderTab();
        await screen.findByTestId("keeta-shop-101");

        fireEvent.mouseDown(branchSelectOf(101));
        fireEvent.click(screen.getByRole("option", { name: "Adliya" }));

        expect((await screen.findByTestId("keeta-shop-error-101")).textContent).toBe("Branch Adliya is not active");
        expect(mockFetchStatus).toHaveBeenCalledTimes(1);
        expect(branchSelectOf(101).textContent).toBe("Seef");
    });

    it("leaves a removed shop read-only", async () => {
        mockFetchStatus.mockResolvedValue(
            makeStatus({ shops: [makeShop({ removedAt: "2026-10-20T10:00:00", branchId: BRANCH_SEEF_ID })] })
        );

        renderTab();

        const text = await screen.findByTestId("keeta-shop-branch-text-101");
        expect(text.textContent).toContain("Seef");
        expect(screen.queryByTestId("keeta-shop-branch-101")).toBeNull();
    });
});

describe("KeetaStatusTab: branch mapping in flight", () => {
    it("disables the shop's select until the request answers, so a second choice cannot overlap", async () => {
        let finish: (shop: KeetaShopTO) => void = () => undefined;
        mockMapShop.mockReturnValue(new Promise(resolve => { finish = resolve; }));
        mockFetchStatus
            .mockResolvedValueOnce(makeStatus())
            .mockResolvedValueOnce(makeStatus({ shops: [makeShop({ branchId: BRANCH_ADLIYA_ID })] }));
        renderTab();
        await screen.findByTestId("keeta-shop-101");

        fireEvent.mouseDown(branchSelectOf(101));
        fireEvent.click(screen.getByRole("option", { name: "Adliya" }));

        await waitFor(() => expect(branchSelectOf(101).getAttribute("aria-disabled")).toBe("true"));
        expect(mockMapShop).toHaveBeenCalledTimes(1);
        finish(makeShop({ branchId: BRANCH_ADLIYA_ID }));
        await waitFor(() => expect(branchSelectOf(101).textContent).toBe("Adliya"));
        expect(branchSelectOf(101).getAttribute("aria-disabled")).toBeNull();
    });

    it("clears a mapping refusal when the owner tries again", async () => {
        mockMapShop
            .mockRejectedValueOnce(new KeetaApiError("Branch Adliya is not active", 409))
            .mockResolvedValueOnce(makeShop({ branchId: BRANCH_ADLIYA_ID }));
        mockFetchStatus
            .mockResolvedValueOnce(makeStatus())
            .mockResolvedValueOnce(makeStatus({ shops: [makeShop({ branchId: BRANCH_ADLIYA_ID })] }));
        renderTab();
        await screen.findByTestId("keeta-shop-101");
        fireEvent.mouseDown(branchSelectOf(101));
        fireEvent.click(screen.getByRole("option", { name: "Adliya" }));
        await screen.findByTestId("keeta-shop-error-101");

        fireEvent.mouseDown(branchSelectOf(101));
        fireEvent.click(screen.getByRole("option", { name: "Adliya" }));

        await waitFor(() => expect(screen.queryByTestId("keeta-shop-error-101")).toBeNull());
        await waitFor(() => expect(branchSelectOf(101).textContent).toBe("Adliya"));
    });
});

describe("KeetaStatusTab: integration and store details", () => {
    it("shows the webhook signature and IP check modes and the last token refresh", async () => {
        mockFetchStatus.mockResolvedValue(makeStatus({ signatureMode: "ENFORCE", ipCheckMode: "LOG" }));

        renderTab();

        const card = await screen.findByTestId("keeta-integration-card");
        expect(card.textContent).toContain("Webhook signature checkEnforced");
        expect(card.textContent).toContain("Webhook IP checkLog only");
        expect(card.textContent).toContain("Last refresh2026-10-22 09:15");
        expect(screen.queryByTestId("keeta-token-error")).toBeNull();
    });

    it.each([
        ["has not learned Keeta's status yet", { keetaOpen: null }, "Keeta's status has not been learned yet."],
        ["is paused from our POS", { keetaOpen: false, pausedByUs: true }, "Paused from our POS"],
        ["is blocked by the platform", { keetaOpen: false, platformOverride: true }, "Keeta is blocking delivery orders"],
        ["is open", { keetaOpen: true }, "Open and taking delivery orders."],
        ["is closed", { keetaOpen: false }, "Not taking delivery orders."],
    ])("words a shop that %s", async (_label, state, headline) => {
        mockFetchStatus.mockResolvedValue(makeStatus({ stores: [makeStore(state)] }));

        renderTab();

        expect((await screen.findByTestId("keeta-store-headline-101")).textContent).toContain(headline);
    });

    it("spells out Keeta's status, the delivery and pickup rest statuses and where the state was learned", async () => {
        mockFetchStatus.mockResolvedValue(
            makeStatus({
                stores: [makeStore({ keetaStatus: 4, deliveryRestStatus: 2, pickupRestStatus: 0, keetaStateSource: "STORE_DETAILS", keetaStateAt: "2026-10-22T18:30:00" })],
            })
        );

        renderTab();

        const store = await screen.findByTestId("keeta-store-101");
        expect(store.textContent).toContain("Keeta statusResting");
        expect(store.textContent).toContain("DeliveryUnavailable");
        expect(store.textContent).toContain("PickupNot enabled");
        expect(store.textContent).toContain("Learned fromStore details read · 2026-10-22 18:30");
    });

    it("shows a Keeta status the web has no word for as the raw value, not as nothing", async () => {
        mockFetchStatus.mockResolvedValue(makeStatus({ stores: [makeStore({ keetaStatus: 9 })] }));

        renderTab();

        expect((await screen.findByTestId("keeta-store-101")).textContent).toContain("Keeta status9");
    });

    it.each([
        ["not compared yet", null, "Not compared yet"],
        ["not compared yet when our schedule was unusable", { matches: null, keetaHoursAt: null, checkedAt: null, lastPushAt: null }, "Not compared yet"],
        ["matching", { matches: true, keetaHoursAt: "2026-10-22T10:00:00", checkedAt: "2026-10-22T10:05:00", lastPushAt: "2026-10-21T09:00:00" }, "Matches"],
        ["differing", { matches: false, keetaHoursAt: null, checkedAt: "2026-10-22T10:05:00", lastPushAt: null }, "Differs"],
    ])("summarises the hours as %s", async (_label, hours, summary) => {
        mockFetchStatus.mockResolvedValue(makeStatus({ stores: [makeStore({}, hours)] }));

        renderTab();

        expect((await screen.findByTestId("keeta-hours-summary-101")).textContent).toContain(summary);
    });

    it("shows when the hours were last checked and pushed", async () => {
        mockFetchStatus.mockResolvedValue(
            makeStatus({ stores: [makeStore({}, { matches: true, keetaHoursAt: "2026-10-22T10:00:00", checkedAt: "2026-10-22T10:05:00", lastPushAt: "2026-10-21T09:00:00" })] })
        );

        renderTab();

        const store = await screen.findByTestId("keeta-store-101");
        expect(store.textContent).toContain("Keeta hours reported2026-10-22 10:00");
        expect(store.textContent).toContain("Last checked2026-10-22 10:05");
        expect(store.textContent).toContain("Last push2026-10-21 09:00");
    });

    it("renders one store and hours card for each shop", async () => {
        mockFetchStatus.mockResolvedValue(
            makeStatus({ stores: [makeStore(), makeStore({ shopId: 202, shopName: "IC Pizza Adliya" })] })
        );

        renderTab();

        expect((await screen.findByTestId("keeta-store-101")).textContent).toContain("IC Pizza Seef");
        expect(screen.getByTestId("keeta-store-202").textContent).toContain("IC Pizza Adliya");
        expect(screen.getByTestId("keeta-hours-compare-202")).toBeTruthy();
        expect(screen.getByTestId("keeta-hours-push-202")).toBeTruthy();
    });

    it("says a shop is not linked to a branch and leaves the select empty", async () => {
        mockFetchStatus.mockResolvedValue(makeStatus({ shops: [makeShop({ branchId: null })] }));

        renderTab();

        const shop = await screen.findByTestId("keeta-shop-101");
        expect(shop.textContent).toContain("Not linked to a branch");
        expect(branchSelectOf(101).textContent).not.toContain("Seef");
    });

    it("shows when a shop was authorized, and when a removed shop left", async () => {
        mockFetchStatus.mockResolvedValue(
            makeStatus({ shops: [makeShop({ removedAt: "2026-10-20T10:00:00" }), makeShop({ shopId: 202, name: "IC Pizza Adliya", removedAt: null })] })
        );

        renderTab();

        const removed = await screen.findByTestId("keeta-shop-101");
        expect(removed.textContent).toContain("Authorized 2026-10-01 10:00");
        expect(removed.textContent).toContain("removed 2026-10-20 10:00");
        expect(removed.textContent).toContain("Removed");
        expect(screen.getByTestId("keeta-shop-202").textContent).not.toContain("removed");
    });

    it("shows the branch of a shop that is outside the signed-in user's scope by its id", async () => {
        const outsideScope = "99999999-9999-9999-9999-999999999999";
        mockFetchStatus.mockResolvedValue(makeStatus({ shops: [makeShop({ removedAt: "2026-10-20T10:00:00", branchId: outsideScope })] }));

        renderTab();

        expect((await screen.findByTestId("keeta-shop-branch-text-101")).textContent).toContain(outsideScope);
    });
});

describe("KeetaStatusTab: hours push", () => {
    it("reloads the status after Keeta accepted the week, so the summary is fresh", async () => {
        mockFetchStatus
            .mockResolvedValueOnce(makeStatus({ stores: [makeStore({}, null)] }))
            .mockResolvedValueOnce(
                makeStatus({ stores: [makeStore({}, { matches: true, keetaHoursAt: null, checkedAt: null, lastPushAt: "2026-10-23T09:30:00" })] })
            );
        mockPushHours
            .mockResolvedValueOnce(makeHoursResult({ outcome: "DRY_RUN", payload: makeWeek([32400, 82800]), errors: [], warnings: [] }))
            .mockResolvedValueOnce(makeHoursResult({ outcome: "PUSHED", payload: makeWeek([32400, 82800]) }));
        renderTab();
        fireEvent.click(await screen.findByTestId("keeta-hours-push-101"));
        fireEvent.click(await screen.findByTestId("keeta-hours-confirm-101"));

        await waitFor(() => expect(mockFetchStatus).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.getByTestId("keeta-store-101").textContent).toContain("Last push2026-10-23 09:30"));
        expect(mockPushHours).toHaveBeenLastCalledWith(101, false);
    });

    it("does not reload the status when the live push is refused", async () => {
        // The dry run answers even with the integration off; only the live call is refused.
        mockPushHours
            .mockResolvedValueOnce(makeHoursResult({ outcome: "DRY_RUN", payload: makeWeek([32400, 82800]), errors: [], warnings: [] }))
            .mockResolvedValueOnce(makeHoursResult({ outcome: "DISABLED" }));
        renderTab();
        fireEvent.click(await screen.findByTestId("keeta-hours-push-101"));
        fireEvent.click(await screen.findByTestId("keeta-hours-confirm-101"));

        expect((await screen.findByTestId("keeta-hours-push-result-101")).textContent)
            .toContain("The Keeta integration is switched off, so nothing was sent.");
        await waitFor(() => expect(screen.queryByTestId("keeta-hours-preview-101")).toBeNull());
        expect(mockPushHours).toHaveBeenLastCalledWith(101, false);
        expect(mockFetchStatus).toHaveBeenCalledTimes(1);
    });
});

describe("KeetaStatusTab: connection test", () => {
    it("shows a passed test with the resources check and each shop", async () => {
        const passed: KeetaConnectionTestTO = {
            ok: true,
            checkedAt: "2026-10-23T09:00:00",
            resources: { ok: true, brandId: 9, shopCount: 1, keetaCode: 0, keetaMessage: "success" },
            shops: [{ shopId: 101, name: "IC Pizza Seef", availableForOrder: true, status: 3, ok: true, keetaCode: 0, keetaMessage: "success" }],
        };
        mockConnectionTest.mockResolvedValue(passed);
        renderTab();

        fireEvent.click(await screen.findByTestId("keeta-connection-run"));

        const result = await screen.findByTestId("keeta-connection-result");
        expect(result.textContent).toContain("The connection test passed.");
        expect(screen.getByTestId("keeta-connection-resources").textContent).toContain("brand 9, 1 shops");
        expect(screen.getByTestId("keeta-connection-shop-101").textContent).toContain("IC Pizza Seef answered (status: Open)");
    });

    it("shows the backend's DISABLED refusal in words", async () => {
        mockConnectionTest.mockResolvedValue({ ok: false, failure: "DISABLED" });
        renderTab();

        fireEvent.click(await screen.findByTestId("keeta-connection-run"));

        expect((await screen.findByTestId("keeta-connection-refusal")).textContent)
            .toContain("The Keeta integration is switched off, so nothing was sent.");
    });

    it("shows Keeta's code and message for a failing shop check", async () => {
        mockConnectionTest.mockResolvedValue({
            ok: false,
            checkedAt: "2026-10-23T09:00:00",
            resources: { ok: true, brandId: 9, shopCount: 1, keetaCode: 0, keetaMessage: "success" },
            shops: [{ shopId: 101, name: "IC Pizza Seef", availableForOrder: null, status: null, ok: false, keetaCode: 107000711, keetaMessage: "Shop is not authorized" }],
        });
        renderTab();

        fireEvent.click(await screen.findByTestId("keeta-connection-run"));

        const shop = await screen.findByTestId("keeta-connection-shop-101");
        expect(shop.textContent).toContain("IC Pizza Seef did not answer.");
        expect(shop.textContent).toContain("Keeta answered 107000711: Shop is not authorized");
        expect(screen.getByTestId("keeta-connection-result").textContent).toContain("The connection test found a problem.");
    });

    it("shows a thrown failure of the test call itself", async () => {
        mockConnectionTest.mockRejectedValue(new KeetaApiError("Access Denied", 403));
        renderTab();

        fireEvent.click(await screen.findByTestId("keeta-connection-run"));

        expect((await screen.findByTestId("keeta-connection-error")).textContent).toBe("Access Denied");
    });

    it("disables the button while the test runs, so a double click sends one request", async () => {
        let finish: (value: KeetaConnectionTestTO) => void = () => undefined;
        mockConnectionTest.mockReturnValue(new Promise(resolve => { finish = resolve; }));
        renderTab();
        const button = await screen.findByTestId("keeta-connection-run");

        fireEvent.click(button);
        fireEvent.click(button);

        await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(true));
        expect(mockConnectionTest).toHaveBeenCalledTimes(1);
        finish({ ok: false, failure: "NO_ACTIVE_TOKEN" });
        expect((await screen.findByTestId("keeta-connection-refusal")).textContent).toContain("no active Keeta authorization");
    });

    it("shows Keeta's code and message when the authorized-resources check fails", async () => {
        mockConnectionTest.mockResolvedValue({
            ok: false,
            checkedAt: "2026-10-23T09:00:00",
            resources: { ok: false, brandId: null, shopCount: null, keetaCode: 107000001, keetaMessage: "Invalid access token" },
            shops: [],
        });
        renderTab();

        fireEvent.click(await screen.findByTestId("keeta-connection-run"));

        const resources = await screen.findByTestId("keeta-connection-resources");
        expect(resources.textContent).toContain("Keeta did not return the authorized resources.");
        expect(resources.textContent).toContain("Keeta answered 107000001: Invalid access token");
    });

    it("shows a shop check that never reached Keeta without inventing a code", async () => {
        mockConnectionTest.mockResolvedValue({
            ok: false,
            shops: [{ shopId: 101, name: "IC Pizza Seef", availableForOrder: null, status: null, ok: false, keetaCode: null, keetaMessage: "Keeta unreachable" }],
        });
        renderTab();

        fireEvent.click(await screen.findByTestId("keeta-connection-run"));

        const shop = await screen.findByTestId("keeta-connection-shop-101");
        expect(shop.textContent).toContain("Keeta said: Keeta unreachable");
        expect(shop.textContent).not.toContain("Keeta answered");
    });

    it("names a shop that has no name by its id, and shows an unknown Keeta status as the raw value", async () => {
        mockConnectionTest.mockResolvedValue({
            ok: true,
            shops: [{ shopId: 101, name: null, availableForOrder: true, status: 7, ok: true, keetaCode: 0, keetaMessage: "success" }],
        });
        renderTab();

        fireEvent.click(await screen.findByTestId("keeta-connection-run"));

        expect((await screen.findByTestId("keeta-connection-shop-101")).textContent).toContain("101 answered (status: 7)");
    });

    it("shows the NO_ACTIVE_TOKEN refusal as a state to fix", async () => {
        mockConnectionTest.mockResolvedValue({ ok: false, failure: "NO_ACTIVE_TOKEN" });
        renderTab();

        fireEvent.click(await screen.findByTestId("keeta-connection-run"));

        expect((await screen.findByTestId("keeta-connection-refusal")).textContent)
            .toContain("There is no active Keeta authorization. Authorize the brand in Keeta first.");
    });

    it("replaces the previous result when the test is run again", async () => {
        mockConnectionTest
            .mockResolvedValueOnce({ ok: false, failure: "DISABLED" })
            .mockResolvedValueOnce({ ok: true, checkedAt: "2026-10-23T09:00:00", shops: [] });
        renderTab();
        fireEvent.click(await screen.findByTestId("keeta-connection-run"));
        await screen.findByTestId("keeta-connection-refusal");

        fireEvent.click(screen.getByTestId("keeta-connection-run"));

        expect((await screen.findByTestId("keeta-connection-result")).textContent).toContain("The connection test passed.");
        expect(screen.queryByTestId("keeta-connection-refusal")).toBeNull();
    });
});
