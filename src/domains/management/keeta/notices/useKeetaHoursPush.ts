import { useEffect } from "react";
import type { StompSubscription } from "@stomp/stompjs";
import { connectSocket, socket } from "../../../../shared/api/socket";
import { logger } from "../../../../shared/utils/logger";
import type { KeetaNotice } from "./keetaNotices";

/** A frame of `/topic/{branchId}/keeta-hours`: Keeta's webhook reported a shop's weekly hours. */
interface KeetaHoursPushTO {
    shopId: number;
    messageId: string;
    /** Whether Keeta's hours are now the ones saved in our system. */
    matches: boolean;
}

function parsePush(body: string): KeetaHoursPushTO | null {
    try {
        const parsed: unknown = JSON.parse(body);
        if (typeof parsed !== "object" || parsed === null) return null;
        const { shopId, messageId, matches } = parsed as Partial<Record<keyof KeetaHoursPushTO, unknown>>;
        return typeof shopId === "number" && typeof messageId === "string" && typeof matches === "boolean"
            ? { shopId, messageId, matches }
            : null;
    } catch {
        // Not JSON: the caller drops the frame with a warning, the same as one that is JSON but not a push.
        return null;
    }
}

function hoursNotice(push: KeetaHoursPushTO): KeetaNotice {
    return {
        key: ["HOURS", push.shopId, push.messageId].join("|"),
        text: push.matches
            ? "Keeta confirmed: working hours updated"
            : "Keeta's working hours changed and no longer match ours",
        severity: push.matches ? "success" : "warning",
        sticky: false,
    };
}

/** Calls `onNotice` for every change of the branch's hours that Keeta reports; a null branch listens to nothing. */
export function useKeetaHoursPush(branchId: string | null, onNotice: (notice: KeetaNotice) => void): void {
    useEffect(() => {
        if (branchId === null) return undefined;
        let subscription: StompSubscription | undefined;

        // Runs on every (re)connection, and at once when the socket is already up.
        const unregister = connectSocket(() => {
            subscription?.unsubscribe();
            subscription = socket.subscribe(`/topic/${branchId}/keeta-hours`, frame => {
                const push = parsePush(frame.body);
                if (push === null) {
                    logger.warn("[KEETA] A keeta-hours message was dropped: it is not a push the POS knows");
                    return;
                }
                onNotice(hoursNotice(push));
            });
        });

        return () => {
            unregister();
            subscription?.unsubscribe();
        };
    }, [branchId, onNotice]);
}
