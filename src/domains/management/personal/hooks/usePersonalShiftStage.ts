import { useCallback, useEffect, useRef, useState } from "react";
import type { StompSubscription } from "@stomp/stompjs";
import { connectSocket, socket } from "../../../../shared/api/socket";
import { getBaseAdminInfo } from "../../../../shared/api/public";
import { logger } from "../../../../shared/utils/logger";
import type { ShiftEventType } from "../../../order/types";
import { parseShiftStatePush, toShiftStages } from "../../shift/utils/shiftStage";

export type PersonalShiftStage = {
    // undefined until the server has answered: the page never guesses a stage.
    cashStage: ShiftEventType | undefined;
    eventStage: ShiftEventType | undefined;
    refresh: () => void;
};

/**
 * The COOK's open/close-shift stage. Read once by REST, then kept live by exactly ONE
 * subscription, to the dedicated shift-state topic. It must never grow a second topic: the cook
 * takes no order pushes (see PersonalAccountPage.test.tsx, which pins this).
 */
export function usePersonalShiftStage(branchId: string | null): PersonalShiftStage {
    const [cashStage, setCashStage] = useState<ShiftEventType | undefined>(undefined);
    const [eventStage, setEventStage] = useState<ShiftEventType | undefined>(undefined);
    const aliveBranchRef = useRef<string | null>(null);

    const applyStages = useCallback((stages: ReturnType<typeof toShiftStages>): void => {
        if (stages.cashStage) setCashStage(stages.cashStage);
        if (stages.eventStage) setEventStage(stages.eventStage);
    }, []);

    const readStage = useCallback(async (forBranch: string): Promise<void> => {
        try {
            const info = await getBaseAdminInfo(forBranch);
            // A late answer for a branch that is no longer current must not overwrite the stage.
            if (!info || aliveBranchRef.current !== forBranch) return;
            applyStages(toShiftStages({ cashStage: info["cashStage"], checklistStage: info["checklistStage"] }));
        } catch (err) {
            logger.error("Failed to read shift stage:", err);
        }
    }, [applyStages]);

    useEffect(() => {
        if (!branchId) return;
        aliveBranchRef.current = branchId;
        void readStage(branchId);

        const subscriptions: StompSubscription[] = [];
        let isFirstConnect = true;
        const topic = `/topic/${branchId}/shift-state`;

        const unregister = connectSocket(() => {
            // Subscriptions die with the old session: drop stale handles, then re-subscribe.
            subscriptions.forEach(sub => sub.unsubscribe());
            subscriptions.length = 0;
            subscriptions.push(
                socket.subscribe(topic, frame => {
                    const push = parseShiftStatePush(frame.body);
                    if (!push || push.branchId !== branchId) return;
                    applyStages(toShiftStages(push));
                })
            );
            // Frames sent while the socket was down are gone for good: re-read after a RECONNECT
            // (the mount read already covers the first connect), and only after re-subscribing.
            if (!isFirstConnect) void readStage(branchId);
            isFirstConnect = false;
        });

        return () => {
            aliveBranchRef.current = null;
            subscriptions.forEach(sub => sub.unsubscribe());
            subscriptions.length = 0;
            unregister();
        };
    }, [branchId, readStage, applyStages]);

    const refresh = useCallback((): void => {
        if (branchId) void readStage(branchId);
    }, [branchId, readStage]);

    return { cashStage, eventStage, refresh };
}
