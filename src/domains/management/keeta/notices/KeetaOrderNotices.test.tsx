import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { alertClasses } from "@mui/material/Alert";
import { KeetaOrderFeedContext } from "../orders/KeetaOrderFeedContext";
import {
    makeKeetaOrderFeed,
    makeKeetaOrderPush,
    makeKeetaOrderState,
    makeKeetaPushEmitter,
} from "../orders/keetaOrderFixtures.testutil";
import type { KeetaLatestRefundTO, KeetaOrderPushEvent, KeetaOrderPushListener, KeetaOrderPushTO } from "../orders/types";
import { publishIntakeBottom } from "../orders/intake/intakeFootprint";
import { KeetaOrderNotices } from "./KeetaOrderNotices";

// Reaches OrderCard, whose order-edit popup imports PizzaLoader; lottie-web obtains a real 2D canvas
// context at import time, which jsdom does not provide.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));

const ORDER_VIEW_ID = "756823555550101";
const CANCEL_FAILED_TEXT = "Keeta did not take the cancel of order #101: Keeta is busy (code 5001)";
const REFUND_REQUESTED_TEXT = "Refund requested for #0101: decide in Keeta's portal within 15 minutes";

function push(
    event: KeetaOrderPushEvent,
    message: string | null,
    options: { orderViewId?: string; latestRefund?: KeetaLatestRefundTO | null } = {}
): KeetaOrderPushTO {
    return makeKeetaOrderPush({
        event,
        message,
        state: makeKeetaOrderState({
            orderViewId: options.orderViewId ?? ORDER_VIEW_ID,
            latestRefund: options.latestRefund ?? null,
        }),
    });
}

function refund(status: number, afterSaleOrderId = "AS-1"): KeetaLatestRefundTO {
    return { afterSaleOrderId, status, amount: "3.200", currency: "BHD", reason: "Cold pizza" };
}

function renderNotices() {
    const emitter = makeKeetaPushEmitter();
    const feed = makeKeetaOrderFeed({ onPush: emitter.onPush });
    const view = render(
        <KeetaOrderFeedContext.Provider value={feed}>
            <KeetaOrderNotices />
        </KeetaOrderFeedContext.Provider>
    );
    return { ...view, emit: (next: KeetaOrderPushTO) => act(() => emitter.emit(next)) };
}

function shown(): string[] {
    return screen.queryAllByTestId("keeta-notice").map(alert => alert.textContent ?? "");
}

describe("KeetaOrderNotices", () => {
    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    describe("with nothing to say", () => {
        it("renders nothing", () => {
            const { container } = renderNotices();

            expect(container.firstChild).toBeNull();
        });

        it("renders nothing for pushes that earn no notice", () => {
            const { container, emit } = renderNotices();

            emit(push("INGESTED", "New Keeta order #101"));
            emit(push("ACCEPTED", "Accepted"));
            emit(push("REFUND", "refunded", { latestRefund: refund(1005) }));

            expect(container.firstChild).toBeNull();
        });

        it("renders nothing without a feed provider, where there is no push to hear", () => {
            const { container } = render(<KeetaOrderNotices />);

            expect(container.firstChild).toBeNull();
        });
    });

    describe("a notice", () => {
        it("shows the push's message in an alert", () => {
            const { emit } = renderNotices();

            emit(push("CANCELLED_BY_KEETA", "Keeta order #101 was cancelled by the customer"));

            expect(screen.getByRole("alert").textContent).toBe("Keeta order #101 was cancelled by the customer");
        });

        it("falls back to the order's number and the event when the push has no message", () => {
            const { emit } = renderNotices();

            emit(push("RIDER_CANCELLED", null));

            expect(shown()).toEqual(["Keeta order #0101: rider cancelled"]);
        });

        it.each([
            ["CANCELLED_BY_KEETA", alertClasses.filledWarning],
            ["CANCEL_IGNORED", alertClasses.filledWarning],
            ["RIDER_CANCELLED", alertClasses.filledWarning],
            ["CANCEL_FAILED", alertClasses.filledError],
            ["PREPARE_FAILED", alertClasses.filledError],
        ] as const)("shows %s with the severity of its kind", (event, severityClass) => {
            const { emit } = renderNotices();

            emit(push(event, "Something to read"));

            expect(screen.getByTestId("keeta-notice").classList.contains(severityClass)).toBe(true);
        });

        it("shows a refund request as a warning with the portal text", () => {
            const { emit } = renderNotices();

            emit(push("REFUND", "Keeta order #101: refund requested", { latestRefund: refund(1001) }));

            expect(shown()).toEqual([REFUND_REQUESTED_TEXT]);
            expect(screen.getByTestId("keeta-notice").classList.contains(alertClasses.filledWarning)).toBe(true);
        });

        it("shows a refund appeal with its own text", () => {
            const { emit } = renderNotices();

            emit(push("REFUND", null, { latestRefund: refund(1003) }));

            expect(shown()).toEqual(["Refund appeal for #0101: decide in Keeta's portal within 15 minutes"]);
        });

        it("shows a notice for an order the board has no card for, as the notice is about the order and not its card", () => {
            const { emit } = renderNotices();

            emit(push("CANCELLED_BY_KEETA", "Keeta order #101 was cancelled by the customer"));

            expect(shown()).toHaveLength(1);
        });
    });

    describe("how long a notice stays", () => {
        it.each(["CANCELLED_BY_KEETA", "CANCEL_IGNORED", "RIDER_CANCELLED"] as const)(
            "closes %s by itself after ten seconds",
            event => {
                const { emit } = renderNotices();
                emit(push(event, "Something to read"));

                act(() => {
                    jest.advanceTimersByTime(9_999);
                });
                expect(shown()).toHaveLength(1);

                act(() => {
                    jest.advanceTimersByTime(1);
                });
                expect(shown()).toHaveLength(0);
            }
        );

        it.each(["CANCEL_FAILED", "PREPARE_FAILED"] as const)("keeps %s until it is closed", event => {
            const { emit } = renderNotices();
            emit(push(event, "Something to read"));

            act(() => {
                jest.advanceTimersByTime(10 * 60_000);
            });

            expect(shown()).toHaveLength(1);
        });

        it("keeps a refund request until it is closed", () => {
            const { emit } = renderNotices();
            emit(push("REFUND", null, { latestRefund: refund(1001) }));

            act(() => {
                jest.advanceTimersByTime(10 * 60_000);
            });

            expect(shown()).toEqual([REFUND_REQUESTED_TEXT]);
        });

        it("takes only the notices that do not stay when the ten seconds are up", () => {
            const { emit } = renderNotices();
            emit(push("CANCEL_FAILED", "stays", { orderViewId: "756823555550101" }));
            emit(push("CANCELLED_BY_KEETA", "goes", { orderViewId: "756823555550202" }));

            act(() => {
                jest.advanceTimersByTime(10_000);
            });

            expect(shown()).toEqual(["stays"]);
        });

        it("shows the same news again once its notice has timed out", () => {
            const { emit } = renderNotices();
            emit(push("CANCELLED_BY_KEETA", "gone"));
            act(() => {
                jest.advanceTimersByTime(10_000);
            });
            expect(shown()).toEqual([]);

            emit(push("CANCELLED_BY_KEETA", "gone"));

            expect(shown()).toEqual(["gone"]);
        });

        it("times each notice from its own arrival", () => {
            const { emit } = renderNotices();
            emit(push("CANCELLED_BY_KEETA", "first", { orderViewId: "756823555550101" }));
            act(() => {
                jest.advanceTimersByTime(6_000);
            });
            emit(push("CANCELLED_BY_KEETA", "second", { orderViewId: "756823555550202" }));

            act(() => {
                jest.advanceTimersByTime(4_000);
            });
            expect(shown()).toEqual(["second"]);

            act(() => {
                jest.advanceTimersByTime(6_000);
            });
            expect(shown()).toEqual([]);
        });
    });

    describe("closing", () => {
        it("closes a notice with its close button, and only that one", () => {
            const { emit } = renderNotices();
            emit(push("CANCEL_FAILED", "first", { orderViewId: "756823555550101" }));
            emit(push("PREPARE_FAILED", "second", { orderViewId: "756823555550202" }));

            const [newest] = screen.getAllByTestId("keeta-notice");
            fireEvent.click(within(newest).getByRole("button", { name: /close/i }));

            expect(shown()).toEqual(["first"]);
        });

        it("lets the same news show again once it has been closed", () => {
            const { emit } = renderNotices();
            emit(push("CANCEL_FAILED", CANCEL_FAILED_TEXT));
            fireEvent.click(screen.getByRole("button", { name: /close/i }));
            expect(shown()).toEqual([]);

            emit(push("CANCEL_FAILED", CANCEL_FAILED_TEXT));

            expect(shown()).toEqual([CANCEL_FAILED_TEXT]);
        });
    });

    describe("the order they stand in", () => {
        it("puts the newest on top", () => {
            const { emit } = renderNotices();

            emit(push("CANCEL_FAILED", "first", { orderViewId: "756823555550101" }));
            emit(push("CANCEL_FAILED", "second", { orderViewId: "756823555550202" }));
            emit(push("PREPARE_FAILED", "third", { orderViewId: "756823555550202" }));

            expect(shown()).toEqual(["third", "second", "first"]);
        });
    });

    describe("a push that says what a notice still shown already says", () => {
        it("adds nothing for the same event on the same order", () => {
            const { emit } = renderNotices();

            emit(push("CANCEL_FAILED", CANCEL_FAILED_TEXT));
            emit(push("CANCEL_FAILED", "Keeta did not take the cancel of order #101: Keeta is busy (code 5002)"));

            expect(shown()).toEqual([CANCEL_FAILED_TEXT]);
        });

        it("adds nothing for a repeat, and does not restart the time of the notice already shown", () => {
            const { emit } = renderNotices();
            emit(push("CANCELLED_BY_KEETA", "gone"));
            act(() => {
                jest.advanceTimersByTime(6_000);
            });

            emit(push("CANCELLED_BY_KEETA", "gone"));
            act(() => {
                jest.advanceTimersByTime(4_000);
            });

            expect(shown()).toEqual([]);
        });

        it("adds nothing for the same refund (request and status) on the same order", () => {
            const { emit } = renderNotices();

            emit(push("REFUND", null, { latestRefund: refund(1001, "AS-1") }));
            emit(push("REFUND", null, { latestRefund: refund(1001, "AS-1") }));

            expect(shown()).toHaveLength(1);
        });

        it("adds a notice for the same event on another order", () => {
            const { emit } = renderNotices();

            emit(push("CANCEL_FAILED", "first", { orderViewId: "756823555550101" }));
            emit(push("CANCEL_FAILED", "second", { orderViewId: "756823555550202" }));

            expect(shown()).toEqual(["second", "first"]);
        });

        it("adds a notice for another event on the same order", () => {
            const { emit } = renderNotices();

            emit(push("CANCEL_FAILED", "cancel"));
            emit(push("PREPARE_FAILED", "prepare"));

            expect(shown()).toEqual(["prepare", "cancel"]);
        });

        it("adds a notice for another refund request of the same order", () => {
            const { emit } = renderNotices();

            emit(push("REFUND", null, { latestRefund: refund(1001, "AS-1") }));
            emit(push("REFUND", null, { latestRefund: refund(1001, "AS-2") }));

            expect(shown()).toHaveLength(2);
        });

        it("adds a notice for the appeal of a refund already requested", () => {
            const { emit } = renderNotices();

            emit(push("REFUND", null, { latestRefund: refund(1001, "AS-1") }));
            emit(push("REFUND", null, { latestRefund: refund(1003, "AS-1") }));

            expect(shown()).toEqual([
                "Refund appeal for #0101: decide in Keeta's portal within 15 minutes",
                REFUND_REQUESTED_TEXT,
            ]);
        });
    });

    describe("listening to the feed", () => {
        // A feed that keeps the listeners registered, so a test can see how many are left and how many came.
        function listeningFeed() {
            const listeners = new Set<KeetaOrderPushListener>();
            const registrations = { count: 0 };
            const feed = makeKeetaOrderFeed({
                onPush: listener => {
                    registrations.count += 1;
                    listeners.add(listener);
                    return () => {
                        listeners.delete(listener);
                    };
                },
            });
            return { feed, listeners, registrations };
        }

        it("registers one listener, and takes it away when it unmounts", () => {
            const { feed, listeners } = listeningFeed();

            const { unmount } = render(
                <KeetaOrderFeedContext.Provider value={feed}>
                    <KeetaOrderNotices />
                </KeetaOrderFeedContext.Provider>
            );
            expect(listeners.size).toBe(1);

            unmount();

            expect(listeners.size).toBe(0);
        });

        it("registers once, however often it renders", () => {
            const { feed, listeners, registrations } = listeningFeed();
            const view = render(
                <KeetaOrderFeedContext.Provider value={feed}>
                    <KeetaOrderNotices />
                </KeetaOrderFeedContext.Provider>
            );

            view.rerender(
                <KeetaOrderFeedContext.Provider value={feed}>
                    <KeetaOrderNotices />
                </KeetaOrderFeedContext.Provider>
            );

            expect(registrations.count).toBe(1);
            expect(listeners.size).toBe(1);
        });
    });

    describe("where the column sits", () => {
        function column(): CSSStyleDeclaration {
            return window.getComputedStyle(screen.getByTestId("keeta-notices"));
        }

        it("is fixed at the top centre, as the new-order panel is, 80 px down so the top bar stays clear", () => {
            const { emit } = renderNotices();

            emit(push("CANCEL_FAILED", CANCEL_FAILED_TEXT));

            expect(column().position).toBe("fixed");
            expect(column().left).toBe("50%");
            expect(column().transform).toBe("translateX(-50%)");
            expect(column().width).toBe("85vw");
            expect(column().maxWidth).toBe("600px");
            expect(column().top).toBe("80px");
            expect(column().bottom).toBe("");
        });

        it("is above the page and the full-screen dialogs and below the sheets", () => {
            const { emit } = renderNotices();

            emit(push("CANCEL_FAILED", CANCEL_FAILED_TEXT));

            expect(Number(column().zIndex)).toBeGreaterThan(1300);
            expect(Number(column().zIndex)).toBeLessThan(1350);
        });

        it("has no gutter of its own", () => {
            const { emit } = renderNotices();

            emit(push("CANCEL_FAILED", CANCEL_FAILED_TEXT));

            expect(column().paddingLeft).toBe("");
            expect(column().paddingTop).toBe("");
        });

        it("scrolls instead of leaving the screen", () => {
            const { emit } = renderNotices();

            emit(push("CANCEL_FAILED", CANCEL_FAILED_TEXT));

            expect(column().overflowY).toBe("auto");
            expect(column().maxHeight).toBe("calc(100dvh - 80px - 16px)");
        });

        it("keeps the pointer for the page around the alerts and gives it to the alerts", () => {
            const { emit } = renderNotices();

            emit(push("CANCEL_FAILED", CANCEL_FAILED_TEXT));

            expect(column().pointerEvents).toBe("none");
            expect(window.getComputedStyle(screen.getByTestId("keeta-notice")).pointerEvents).toBe("auto");
        });
    });

    describe("stacking below the new-order panel", () => {
        afterEach(() => {
            act(() => publishIntakeBottom(0));
        });

        function top(): string {
            return window.getComputedStyle(screen.getByTestId("keeta-notices")).top;
        }

        it("sits 12 px below the panel's bottom edge", () => {
            const { emit } = renderNotices();
            emit(push("CANCEL_FAILED", CANCEL_FAILED_TEXT));

            act(() => publishIntakeBottom(300));

            expect(top()).toBe("312px");
            expect(window.getComputedStyle(screen.getByTestId("keeta-notices")).maxHeight).toBe("calc(100dvh - 312px - 16px)");
        });

        it("returns to 80 px when the panel goes away", () => {
            const { emit } = renderNotices();
            emit(push("CANCEL_FAILED", CANCEL_FAILED_TEXT));
            act(() => publishIntakeBottom(300));

            act(() => publishIntakeBottom(0));

            expect(top()).toBe("80px");
        });

        it("stays at 80 px for a panel that ends above it", () => {
            const { emit } = renderNotices();
            emit(push("CANCEL_FAILED", CANCEL_FAILED_TEXT));

            act(() => publishIntakeBottom(20));

            expect(top()).toBe("80px");
        });
    });
});
