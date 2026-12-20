import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, render, screen } from "@testing-library/react";
import type { IMessage, StompHeaders, StompSubscription } from "@stomp/stompjs";
import { alertClasses } from "@mui/material/Alert";

// Reaches OrderCard, whose order-edit popup imports PizzaLoader; lottie-web obtains a real 2D canvas
// context at import time, which jsdom does not provide.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/socket.ts
jest.mock("../../../../shared/api/socket");

import { connectSocket, socket } from "../../../../shared/api/socket";
import { KeetaOrderNotices } from "./KeetaOrderNotices";

describe("KeetaOrderNotices — working hours reported by Keeta", () => {
    let topic: string;
    let deliver: (body: string) => void;
    const unsubscribe = jest.fn<void, [StompHeaders?]>();
    const unregister = jest.fn<void, []>();

    beforeEach(() => {
        topic = "";
        jest.mocked(connectSocket).mockImplementation((onConnect: () => void) => {
            onConnect();
            return unregister;
        });
        jest.mocked(socket.subscribe).mockImplementation(((destination: string, onFrame: (frame: IMessage) => void): StompSubscription => {
            topic = destination;
            // The hook reads `body` and nothing else of an IMessage.
            deliver = body => act(() => onFrame({ body } as unknown as IMessage));
            return { id: "hours", unsubscribe };
        }) as typeof socket.subscribe);
    });

    it("says that Keeta confirmed the hours, once for each webhook", () => {
        render(<KeetaOrderNotices branchId="branch-1" />);

        deliver(JSON.stringify({ shopId: 1, messageId: "a", matches: true }));
        deliver(JSON.stringify({ shopId: 1, messageId: "a", matches: true }));

        expect(topic).toBe("/topic/branch-1/keeta-hours");
        const notice = screen.getByTestId("keeta-notice");
        expect(notice.textContent).toBe("Keeta confirmed: working hours updated");
        expect(notice.classList.contains(alertClasses.filledSuccess)).toBe(true);
    });

    it("warns when Keeta's hours no longer match ours", () => {
        render(<KeetaOrderNotices branchId="branch-1" />);

        deliver(JSON.stringify({ shopId: 1, messageId: "b", matches: false }));

        expect(screen.getByTestId("keeta-notice").textContent).toBe("Keeta's working hours changed and no longer match ours");
    });

    it("drops a frame it does not know, and stops listening when it goes", () => {
        const { unmount } = render(<KeetaOrderNotices branchId="branch-1" />);

        deliver("not json");
        deliver(JSON.stringify({ shopId: 1 }));
        expect(screen.queryByTestId("keeta-notice")).toBeNull();

        unmount();
        expect(unsubscribe).toHaveBeenCalled();
        expect(unregister).toHaveBeenCalled();
    });

    it("listens to nothing without a branch", () => {
        render(<KeetaOrderNotices />);

        expect(topic).toBe("");
    });
});
