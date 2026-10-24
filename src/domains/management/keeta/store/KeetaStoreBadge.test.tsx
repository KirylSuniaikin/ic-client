import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import { ThemeProvider, hexToRgb } from "@mui/material/styles";
import type { StompHeaders, StompSubscription, IMessage } from "@stomp/stompjs";
// KeetaConfirmSheet words its Cancel button from the keetaAdmin namespace.
import "../../../../shared/i18n";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/socket.ts
jest.mock("../../../../shared/api/socket");
// Factoryless jest.mock() — an automock of the API module; KeetaApiError comes from the types module
jest.mock("../../../../shared/api/keetaStore");

import { connectSocket, socket } from "../../../../shared/api/socket";
import { fetchKeetaShops, pauseKeetaShop, resumeKeetaShop } from "../../../../shared/api/keetaStore";
import { logger } from "../../../../shared/utils/logger";
import theme, { BRAND_RED } from "../../../../shared/utils/theme";
import { StaffRoles } from "../../../auth/types";
import { makeStore } from "../keetaFixtures.testutil";
import { KeetaApiError } from "../types";
import type { KeetaStoreActionResultTO, KeetaStoreStatePushTO, KeetaStoreStateTO } from "../types";
import { KeetaStoreBadge } from "./KeetaStoreBadge";

const mockConnectSocket = jest.mocked(connectSocket);
const mockSubscribe = jest.mocked(socket.subscribe);
const mockFetchShops = jest.mocked(fetchKeetaShops);
const mockPause = jest.mocked(pauseKeetaShop);
const mockResume = jest.mocked(resumeKeetaShop);

const BRANCH = "branch-1";
const TOPIC = `/topic/${BRANCH}/keeta-store-state`;
const PLATFORM_TOOLTIP = "Keeta's platform or portal stopped delivery orders. Only Keeta can lift this.";

function shop(overrides: Partial<KeetaStoreStateTO> = {}): KeetaStoreStateTO {
    return makeStore(overrides).state;
}

const OPEN = shop();
const PAUSED = shop({ pausedByUs: true, pausedBy: "amira", pausedAt: "2026-10-24T14:05:00", keetaOpen: false });
const BLOCKED = shop({ platformOverride: true, keetaOpen: false });

function pausedResult(state: KeetaStoreStateTO = PAUSED): KeetaStoreActionResultTO {
    return { outcome: "PAUSED", shopId: state.shopId, state };
}

function resumedResult(state: KeetaStoreStateTO = OPEN): KeetaStoreActionResultTO {
    return { outcome: "RESUMED", shopId: state.shopId, state };
}

function push(overrides: Partial<KeetaStoreStatePushTO> = {}): KeetaStoreStatePushTO {
    return { shopId: 101, keetaOpen: true, pausedByUs: false, pausedBy: null, platformOverride: false, at: null, ...overrides };
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>(onResolve => {
        resolve = onResolve;
    });
    return { promise, resolve };
}

function makeSub(id: string): StompSubscription {
    return { id, unsubscribe: jest.fn<void, [StompHeaders?]>() };
}

function buttonByTestId(testId: string): HTMLButtonElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`${testId} is not a button`);
    return element;
}

const chip = (shopId: number = 101): HTMLElement => screen.getByTestId(`keeta-store-chip-${shopId}`);
const sheet = (shopId: number = 101): HTMLElement => screen.getByTestId(`keeta-store-sheet-${shopId}`);
const confirmButton = (shopId: number = 101): HTMLButtonElement => buttonByTestId(`keeta-store-sheet-${shopId}-confirm`);
const cancelButton = (shopId: number = 101): HTMLButtonElement => buttonByTestId(`keeta-store-sheet-${shopId}-cancel`);

async function renderBadge(role: StaffRoles | null = StaffRoles.MANAGER, branchId: string = BRANCH): Promise<RenderResult> {
    let view!: RenderResult;
    await act(async () => {
        view = render(<KeetaStoreBadge branchId={branchId} role={role} />);
    });
    return view;
}

/** As renderBadge, inside the app's theme: the chip takes its primary and success colours from it. */
async function renderBadgeThemed(): Promise<RenderResult> {
    let view!: RenderResult;
    await act(async () => {
        view = render(
            <ThemeProvider theme={theme}>
                <KeetaStoreBadge branchId={BRANCH} role={StaffRoles.MANAGER} />
            </ThemeProvider>
        );
    });
    return view;
}

// The sheet's fade is ~200 ms; the ceiling leaves room for a machine that is busy with other builds.
const SHEET_WAIT = { timeout: 3000 };

/** Taps the chip and waits for its sheet. */
async function openSheet(shopId: number = 101): Promise<void> {
    fireEvent.click(chip(shopId));
    await screen.findByTestId(`keeta-store-sheet-${shopId}`, {}, SHEET_WAIT);
}

async function confirm(shopId: number = 101): Promise<void> {
    await act(async () => {
        fireEvent.click(confirmButton(shopId));
    });
}

async function waitForSheetToClose(shopId: number = 101): Promise<void> {
    await waitFor(() => expect(screen.queryByTestId(`keeta-store-sheet-${shopId}`)).toBeNull(), SHEET_WAIT);
}

describe("KeetaStoreBadge", () => {
    let handlers: Record<string, (msg: IMessage) => void>;
    let connect: () => void;
    let unregister: ReturnType<typeof jest.fn<void, []>>;

    /** Delivers a frame of the branch's topic the way the socket does, and lets the list it starts answer. */
    async function sendFrame(body: unknown): Promise<void> {
        await act(async () => {
            // The hook reads `body` and nothing else of an IMessage; a whole STOMP message would test the library.
            handlers[TOPIC]({ body: typeof body === "string" ? body : JSON.stringify(body) } as unknown as IMessage);
        });
    }

    beforeEach(() => {
        handlers = {};
        unregister = jest.fn<void, []>();
        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            connect = onConnect;
            onConnect();
            return unregister;
        });
        mockSubscribe.mockImplementation((destination: string, callback: (msg: IMessage) => void) => {
            handlers[destination] = callback;
            return makeSub(destination);
        });
        mockFetchShops.mockResolvedValue([OPEN]);
    });

    afterEach(() => {
        // A test that needs the transitions to run on a clock turns fake timers on; none may leak into the next.
        jest.useRealTimers();
        jest.restoreAllMocks();
    });

    describe("who sees it", () => {
        it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])("shows the chip to role %s", async role => {
            await renderBadge(role);

            expect(chip().textContent).toBe("Keeta open");
            expect(mockFetchShops).toHaveBeenCalledWith(BRANCH);
        });

        it.each([StaffRoles.COOK, StaffRoles.SUPERVISOR, StaffRoles.REVIEWER, null])(
            "shows nothing to role %s and calls nothing",
            async role => {
                await renderBadge(role);

                expect(screen.queryByTestId("keeta-store-badge")).toBeNull();
                expect(mockFetchShops).not.toHaveBeenCalled();
                expect(mockConnectSocket).not.toHaveBeenCalled();
                expect(mockSubscribe).not.toHaveBeenCalled();
            }
        );

        it("goes away, and lets go of the socket, when the role stops being a manager's", async () => {
            const view = await renderBadge(StaffRoles.MANAGER);
            expect(screen.getByTestId("keeta-store-badge")).toBeTruthy();

            await act(async () => view.rerender(<KeetaStoreBadge branchId={BRANCH} role={StaffRoles.COOK} />));

            expect(screen.queryByTestId("keeta-store-badge")).toBeNull();
            expect(unregister).toHaveBeenCalledTimes(1);
        });

        it("shows nothing while the branch has no Keeta shop, or the integration is off, which both list as empty", async () => {
            mockFetchShops.mockResolvedValue([]);

            await renderBadge();

            expect(screen.queryByTestId("keeta-store-badge")).toBeNull();
        });

        it("shows nothing before the list has answered", async () => {
            mockFetchShops.mockReturnValue(deferred<KeetaStoreStateTO[]>().promise);

            await renderBadge();

            expect(screen.queryByTestId("keeta-store-badge")).toBeNull();
        });

        it("shows nothing when the list fails, and logs it", async () => {
            const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
            mockFetchShops.mockRejectedValue(new KeetaApiError("Forbidden", 403));

            await renderBadge();

            expect(screen.queryByTestId("keeta-store-badge")).toBeNull();
            expect(warn).toHaveBeenCalledTimes(1);
        });
    });

    describe("the chip", () => {
        it("says Keeta is open", async () => {
            await renderBadge();

            expect(chip().textContent).toBe("Keeta open");
            expect(chip().getAttribute("title")).toBeNull();
        });

        it("says Keeta is closed", async () => {
            mockFetchShops.mockResolvedValue([shop({ keetaOpen: false })]);

            await renderBadge();

            expect(chip().textContent).toBe("Keeta closed");
        });

        it("says Keeta's status is unknown rather than closed", async () => {
            mockFetchShops.mockResolvedValue([shop({ keetaOpen: null })]);

            await renderBadge();

            expect(chip().textContent).toBe("Keeta status unknown");
        });

        it("says who paused the shop and when", async () => {
            mockFetchShops.mockResolvedValue([PAUSED]);

            await renderBadge();

            expect(chip().textContent).toBe("Keeta paused by amira at 14:05");
        });

        it("says that Keeta paused the shop, and explains it in a tooltip that only Keeta can lift", async () => {
            mockFetchShops.mockResolvedValue([BLOCKED]);

            await renderBadge();

            expect(chip().textContent).toBe("Keeta paused by Keeta (delivery blocked)");
            expect(chip().getAttribute("title")).toBe(PLATFORM_TOOLTIP);
        });

        it("keeps its own words as its name when it has a tooltip", async () => {
            mockFetchShops.mockResolvedValue([BLOCKED]);

            await renderBadge();

            expect(screen.getByRole("button", { name: "Keeta paused by Keeta (delivery blocked)" })).toBe(chip());
        });

        it("asks for nothing until it is tapped", async () => {
            await renderBadge();

            expect(screen.queryByTestId("keeta-store-sheet-101")).toBeNull();
            expect(mockPause).not.toHaveBeenCalled();
            expect(mockResume).not.toHaveBeenCalled();
        });

        it("shows the tooltip of Keeta's block on hover, describing the chip without renaming it", async () => {
            mockFetchShops.mockResolvedValue([BLOCKED]);
            await renderBadge();

            fireEvent.mouseOver(chip());

            const tooltip = await screen.findByRole("tooltip");
            expect(tooltip.textContent).toBe(PLATFORM_TOOLTIP);
            expect(chip().getAttribute("aria-describedby")).toBe(tooltip.id);
            expect(chip().textContent).toBe("Keeta paused by Keeta (delivery blocked)");
        });
    });

    describe("the chip's colour and shape", () => {
        // jsdom answers a clickable chip's :hover colours in place of its resting ones, so a filled chip's colour is
        // read from the palette slot MUI draws it with (its class), and the slot's value from the app theme below.
        it.each([
            ["open", "filled", "colorSuccess", OPEN],
            ["closed", "filled", "colorDefault", shop({ keetaOpen: false })],
            ["of unknown status", "filled", "colorDefault", shop({ keetaOpen: null })],
            ["paused by us", "filled", "colorPrimary", PAUSED],
            ["blocked by Keeta", "outlined", "colorPrimary", BLOCKED],
        ] as const)("draws a shop that is %s in the %s variant with MUI's %s", async (_name, variant, colour, state) => {
            mockFetchShops.mockResolvedValue([state]);

            await renderBadgeThemed();

            expect(chip().classList.contains(`MuiChip-${variant}`)).toBe(true);
            expect(chip().classList.contains(`MuiChip-${colour}`)).toBe(true);
        });

        it("takes its brand red and its green from the app theme's primary and success colours", () => {
            expect(theme.palette.primary.main).toBe(BRAND_RED);
            expect(theme.palette.success.main).toBe("#4CAF50");
        });

        it("writes Keeta's block in the brand red", async () => {
            mockFetchShops.mockResolvedValue([BLOCKED]);

            await renderBadgeThemed();

            expect(getComputedStyle(chip()).color).toBe(hexToRgb(BRAND_RED));
        });

        it.each([
            ["closed", shop({ keetaOpen: false })],
            ["of unknown status", shop({ keetaOpen: null })],
        ] as const)("writes a shop that is %s in the theme's secondary grey", async (_name, state) => {
            mockFetchShops.mockResolvedValue([state]);

            await renderBadgeThemed();

            expect(getComputedStyle(chip()).color).toBe(theme.palette.text.secondary);
        });
    });

    describe("pausing", () => {
        it("asks first, in words that name the shop, and sends nothing until confirmed", async () => {
            await renderBadge();

            await openSheet();

            expect(sheet().textContent).toContain("Pause Keeta orders?");
            expect(sheet().textContent).toContain("Keeta stops sending new orders to IC Pizza Seef until a manager resumes it.");
            expect(confirmButton().textContent).toBe("Pause Keeta");
            expect(sheet().textContent).toContain("Cancel");
            expect(mockPause).not.toHaveBeenCalled();
        });

        it("pauses the shop, shows the state Keeta's answer carries, and closes the sheet", async () => {
            mockPause.mockResolvedValue(pausedResult());
            await renderBadge();
            await openSheet();

            await confirm();

            expect(mockPause).toHaveBeenCalledTimes(1);
            expect(mockPause).toHaveBeenCalledWith(101);
            expect(mockResume).not.toHaveBeenCalled();
            expect(chip().textContent).toBe("Keeta paused by amira at 14:05");
            await waitForSheetToClose();
        });

        it("does not list the shops again to learn what the answer already said", async () => {
            mockPause.mockResolvedValue(pausedResult());
            await renderBadge();
            await openSheet();

            await confirm();

            expect(mockFetchShops).toHaveBeenCalledTimes(1);
        });

        it("keeps the sheet's words while it fades out, though the shop is now paused", async () => {
            mockPause.mockResolvedValue(pausedResult());
            await renderBadge();
            await openSheet();

            await confirm();

            expect(sheet().textContent).toContain("Pause Keeta orders?");
            await waitForSheetToClose();
        });

        it("pauses a shop that Keeta has blocked, which is allowed and recorded", async () => {
            mockFetchShops.mockResolvedValue([BLOCKED]);
            mockPause.mockResolvedValue(pausedResult(shop({ pausedByUs: true, pausedBy: "amira", platformOverride: true })));
            await renderBadge();
            await openSheet();

            expect(sheet().textContent).toContain("Pause Keeta orders?");
            await confirm();

            expect(mockPause).toHaveBeenCalledWith(101);
            expect(chip().textContent).toContain("Keeta paused by amira");
        });

        it("closes without sending anything when the manager cancels", async () => {
            await renderBadge();
            await openSheet();

            fireEvent.click(cancelButton());

            await waitForSheetToClose();
            expect(mockPause).not.toHaveBeenCalled();
            expect(chip().textContent).toBe("Keeta open");
        });

        it("closes the sheet when the answer carries no state, and shows the new state once the push lists the shops again", async () => {
            mockPause.mockResolvedValue({ outcome: "PAUSED", shopId: 101 });
            await renderBadge();
            await openSheet();

            await confirm();

            await waitForSheetToClose();
            expect(chip().textContent).toBe("Keeta open");
            mockFetchShops.mockResolvedValue([PAUSED]);
            await sendFrame(push({ pausedByUs: true, pausedBy: "amira" }));
            expect(chip().textContent).toBe("Keeta paused by amira at 14:05");
        });
    });

    describe("resuming", () => {
        beforeEach(() => {
            mockFetchShops.mockResolvedValue([PAUSED]);
        });

        it("asks first, naming the shop and who paused it and when", async () => {
            await renderBadge();

            await openSheet();

            expect(sheet().textContent).toContain("Resume Keeta orders?");
            expect(sheet().textContent).toContain(
                "Keeta starts sending new orders to IC Pizza Seef again. Paused by amira on 2026-10-24 14:05."
            );
            expect(confirmButton().textContent).toBe("Resume Keeta");
            expect(mockResume).not.toHaveBeenCalled();
        });

        it("resumes the shop, shows the state Keeta's answer carries, and closes the sheet", async () => {
            mockResume.mockResolvedValue(resumedResult());
            await renderBadge();
            await openSheet();

            await confirm();

            expect(mockResume).toHaveBeenCalledTimes(1);
            expect(mockResume).toHaveBeenCalledWith(101);
            expect(mockPause).not.toHaveBeenCalled();
            expect(chip().textContent).toBe("Keeta open");
            await waitForSheetToClose();
        });

        it("shows Keeta's own block when a resume leaves it in place", async () => {
            mockResume.mockResolvedValue(resumedResult(shop({ platformOverride: true, keetaOpen: false })));
            await renderBadge();
            await openSheet();

            await confirm();

            expect(chip().textContent).toBe("Keeta paused by Keeta (delivery blocked)");
            expect(chip().getAttribute("title")).toBe(PLATFORM_TOOLTIP);
            await waitForSheetToClose();
        });

        it("closes the sheet when the answer carries no state, leaving the chip for the push to update", async () => {
            mockResume.mockResolvedValue({ outcome: "RESUMED", shopId: 101 });
            await renderBadge();
            await openSheet();

            await confirm();

            await waitForSheetToClose();
            expect(mockResume).toHaveBeenCalledWith(101);
            expect(chip().textContent).toBe("Keeta paused by amira at 14:05");
        });
    });

    describe("a refusal", () => {
        it("keeps the sheet open and shows Keeta's code and message", async () => {
            mockPause.mockResolvedValue({ outcome: "KEETA_REJECTED", shopId: 101, keetaCode: 40001, keetaMessage: "Store is closed" });
            await renderBadge();
            await openSheet();

            await confirm();

            expect(screen.getByTestId("keeta-store-sheet-101-error").textContent).toBe("Keeta refused: Store is closed (code 40001)");
            expect(sheet()).toBeTruthy();
            expect(chip().textContent).toBe("Keeta open");
        });

        it("tells the manager when another pause or resume is running", async () => {
            mockPause.mockResolvedValue({ outcome: "BUSY", shopId: 101 });
            await renderBadge();
            await openSheet();

            await confirm();

            expect(screen.getByTestId("keeta-store-sheet-101-error").textContent).toBe(
                "Another pause or resume is running. Try again in a moment."
            );
        });

        it.each([
            ["DISABLED", "The Keeta integration is switched off."],
            ["NO_ACTIVE_TOKEN", "Keeta is not connected. Ask the owner to reconnect it."],
            ["SHOP_NOT_FOUND", "This Keeta shop is no longer linked to the branch."],
            ["SHOP_REMOVED", "This Keeta shop is no longer linked to the branch."],
            ["SHOP_NOT_MAPPED", "This Keeta shop is no longer linked to the branch."],
            ["KEETA_UNREACHABLE", "Keeta could not be reached. Try again."],
        ] as const)("shows what %s means", async (outcome, text) => {
            mockPause.mockResolvedValue({ outcome, shopId: 101 });
            await renderBadge();
            await openSheet();

            await confirm();

            expect(screen.getByTestId("keeta-store-sheet-101-error").textContent).toBe(text);
        });

        it("lets the manager try again after Keeta could not be reached", async () => {
            mockPause.mockResolvedValueOnce({ outcome: "KEETA_UNREACHABLE", shopId: 101 }).mockResolvedValueOnce(pausedResult());
            await renderBadge();
            await openSheet();
            await confirm();
            expect(confirmButton().disabled).toBe(false);

            await confirm();

            expect(mockPause).toHaveBeenCalledTimes(2);
            expect(chip().textContent).toBe("Keeta paused by amira at 14:05");
            await waitForSheetToClose();
        });

        it("shows the message of a refusal the server sent without an outcome, such as a 403", async () => {
            mockPause.mockRejectedValue(new KeetaApiError("You may not act for this branch", 403));
            await renderBadge();
            await openSheet();

            await confirm();

            expect(screen.getByTestId("keeta-store-sheet-101-error").textContent).toBe("You may not act for this branch");
            expect(chip().textContent).toBe("Keeta open");
        });

        it("says the request failed when the failure carries no words", async () => {
            mockPause.mockRejectedValue(new Error(""));
            await renderBadge();
            await openSheet();

            await confirm();

            expect(screen.getByTestId("keeta-store-sheet-101-error").textContent).toBe("Request failed");
        });

        it("shows a refusal of a resume the same way", async () => {
            mockFetchShops.mockResolvedValue([PAUSED]);
            mockResume.mockResolvedValue({ outcome: "KEETA_REJECTED", shopId: 101, keetaMessage: "Try later" });
            await renderBadge();
            await openSheet();

            await confirm();

            expect(screen.getByTestId("keeta-store-sheet-101-error").textContent).toBe("Keeta refused: Try later");
            expect(chip().textContent).toBe("Keeta paused by amira at 14:05");
        });

        it("starts the next question without the last refusal", async () => {
            mockPause.mockResolvedValue({ outcome: "BUSY", shopId: 101 });
            await renderBadge();
            await openSheet();
            await confirm();
            fireEvent.click(cancelButton());
            await waitForSheetToClose();

            await openSheet();

            expect(screen.queryByTestId("keeta-store-sheet-101-error")).toBeNull();
        });
    });

    describe("while a request is running", () => {
        it("disables the buttons, ignores a second tap and closes on success", async () => {
            const pending = deferred<KeetaStoreActionResultTO>();
            mockPause.mockReturnValue(pending.promise);
            await renderBadge();
            await openSheet();

            await confirm();

            expect(confirmButton().disabled).toBe(true);
            expect(cancelButton().disabled).toBe(true);
            fireEvent.click(confirmButton());
            expect(mockPause).toHaveBeenCalledTimes(1);

            await act(async () => pending.resolve(pausedResult()));

            expect(chip().textContent).toBe("Keeta paused by amira at 14:05");
            await waitForSheetToClose();
        });

        // The sheet fades out over ~200 ms, so it is still in the DOM straight after a close is asked for. Each way of
        // asking is therefore run twice with the clock moved past the fade: it closes an idle sheet (the control),
        // and it leaves a sheet with a request in flight open.
        const CLOSE_GESTURES = [
            ["Escape", (): void => void fireEvent.keyDown(sheet(), { key: "Escape" })],
            ["its close icon", (): void => void fireEvent.click(screen.getByLabelText("Close"))],
            [
                "its backdrop",
                (): void => {
                    const container = document.querySelector(".MuiDialog-container");
                    if (container === null) throw new Error("The sheet has no dialog container");
                    fireEvent.mouseDown(container);
                    fireEvent.click(container);
                },
            ],
        ] as const;

        it.each(CLOSE_GESTURES)("closes the sheet from %s when nothing is running", async (_gesture, askToClose) => {
            jest.useFakeTimers();
            await renderBadge();
            await openSheet();

            askToClose();
            await act(async () => jest.advanceTimersByTime(1000));

            expect(screen.queryByTestId("keeta-store-sheet-101")).toBeNull();
        });

        it.each(CLOSE_GESTURES)("keeps the sheet open against %s until the request has answered", async (_gesture, askToClose) => {
            jest.useFakeTimers();
            const pending = deferred<KeetaStoreActionResultTO>();
            mockPause.mockReturnValue(pending.promise);
            await renderBadge();
            await openSheet();
            await confirm();

            askToClose();
            await act(async () => jest.advanceTimersByTime(1000));

            expect(sheet()).toBeTruthy();
            await act(async () => pending.resolve(pausedResult()));
            await waitForSheetToClose();
        });

        it("enables the buttons again after a refusal", async () => {
            mockPause.mockResolvedValue({ outcome: "BUSY", shopId: 101 });
            await renderBadge();
            await openSheet();

            await confirm();

            expect(confirmButton().disabled).toBe(false);
            expect(cancelButton().disabled).toBe(false);
        });
    });

    describe("several shops", () => {
        const ADLIYA = shop({ shopId: 202, shopName: "IC Pizza Adliya", pausedByUs: true, pausedBy: "sara", pausedAt: "2026-10-24T09:30:00", keetaOpen: false });

        beforeEach(() => {
            mockFetchShops.mockResolvedValue([OPEN, ADLIYA]);
        });

        it("shows one chip per shop, each prefixed with its shop's name", async () => {
            await renderBadge();

            expect(chip(101).textContent).toBe("IC Pizza Seef: Keeta open");
            expect(chip(202).textContent).toBe("IC Pizza Adliya: Keeta paused by sara at 09:30");
        });

        it("acts for the shop whose chip was tapped", async () => {
            mockResume.mockResolvedValue(resumedResult(shop({ shopId: 202, shopName: "IC Pizza Adliya" })));
            await renderBadge();

            await openSheet(202);
            expect(sheet(202).textContent).toContain("Keeta starts sending new orders to IC Pizza Adliya again.");
            await confirm(202);

            expect(mockResume).toHaveBeenCalledWith(202);
            expect(mockPause).not.toHaveBeenCalled();
            expect(chip(202).textContent).toBe("IC Pizza Adliya: Keeta open");
            expect(chip(101).textContent).toBe("IC Pizza Seef: Keeta open");
        });

        it("drops the prefix when only one shop is left", async () => {
            await renderBadge();
            mockFetchShops.mockResolvedValue([OPEN]);

            await sendFrame(push());

            expect(chip(101).textContent).toBe("Keeta open");
            expect(screen.queryByTestId("keeta-store-chip-202")).toBeNull();
        });
    });

    describe("staying current", () => {
        it("follows a push of the branch's topic by listing the shops again", async () => {
            await renderBadge();
            expect(handlers[TOPIC]).toBeDefined();
            mockFetchShops.mockResolvedValue([PAUSED]);

            await sendFrame(push({ pausedByUs: true }));

            expect(chip().textContent).toBe("Keeta paused by amira at 14:05");
        });

        it("does not list again for a message that is not a push", async () => {
            jest.spyOn(logger, "warn").mockImplementation(() => undefined);
            await renderBadge();

            await sendFrame("{}");

            expect(mockFetchShops).toHaveBeenCalledTimes(1);
        });

        it("lists again after a reconnect", async () => {
            await renderBadge();
            mockFetchShops.mockResolvedValue([BLOCKED]);

            await act(async () => connect());

            expect(chip().textContent).toBe("Keeta paused by Keeta (delivery blocked)");
        });

        it("takes the chip away when the shop has gone from the next list", async () => {
            await renderBadge();
            mockFetchShops.mockResolvedValue([]);

            await sendFrame(push());

            expect(screen.queryByTestId("keeta-store-badge")).toBeNull();
        });

        it("takes an open sheet away with its shop", async () => {
            await renderBadge();
            await openSheet();
            mockFetchShops.mockResolvedValue([]);

            await sendFrame(push());

            expect(screen.queryByTestId("keeta-store-sheet-101")).toBeNull();
        });

        it("reloads for another branch when the branch changes", async () => {
            const adliya = shop({ shopId: 202, shopName: "IC Pizza Adliya", keetaOpen: false });
            const view = await renderBadge();
            mockFetchShops.mockResolvedValue([adliya]);

            await act(async () => view.rerender(<KeetaStoreBadge branchId="branch-2" role={StaffRoles.OWNER} />));

            expect(mockFetchShops).toHaveBeenLastCalledWith("branch-2");
            expect(screen.queryByTestId("keeta-store-chip-101")).toBeNull();
            expect(chip(202).textContent).toBe("Keeta closed");
            expect(mockSubscribe).toHaveBeenLastCalledWith("/topic/branch-2/keeta-store-state", expect.any(Function));
        });

        it("lets go of the socket on unmount", async () => {
            const view = await renderBadge();

            view.unmount();

            expect(unregister).toHaveBeenCalledTimes(1);
        });
    });
});
