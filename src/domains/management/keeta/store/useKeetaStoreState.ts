// Assumed: a list that fails, the first or a later one, leaves no shops (the spec's "failed: renders nothing"); the next push or reconnect lists again.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { StompSubscription } from "@stomp/stompjs";
import { connectSocket, socket } from "../../../../shared/api/socket";
import { fetchKeetaShops } from "../../../../shared/api/keetaStore";
import { logger } from "../../../../shared/utils/logger";
import type { KeetaStoreStatePushTO, KeetaStoreStateTO } from "../types";

/** The shops last read, and the branch they were read for: a shop list never outlives a branch switch. */
interface ShopsView {
    branchId: string | null;
    shops: readonly KeetaStoreStateTO[];
}

export interface UseKeetaStoreStateResult {
    /** The branch's Keeta shops, by shop id. Empty while loading, with no shop, with the integration off, or when the list failed. */
    shops: readonly KeetaStoreStateTO[];
    /** Puts the state an action answered with in place of that shop's row; a shop that is not listed is not added. */
    replaceShop: (state: KeetaStoreStateTO) => void;
}

const NO_SHOPS: readonly KeetaStoreStateTO[] = [];

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * A guard for a frame of the keeta-store-state topic: the shop is a number, the two flags are booleans, and
 * Keeta's open state is a boolean or null. The frame is only the news that something changed (it carries no
 * `pausedAt`), so nothing else of it is read.
 */
export function isKeetaStoreStatePush(value: unknown): value is KeetaStoreStatePushTO {
    if (!isRecord(value)) return false;
    const { shopId, pausedByUs, platformOverride, keetaOpen } = value;
    return (
        typeof shopId === "number" &&
        typeof pausedByUs === "boolean" &&
        typeof platformOverride === "boolean" &&
        (keetaOpen === null || typeof keetaOpen === "boolean")
    );
}

function parsePush(body: string): KeetaStoreStatePushTO | null {
    try {
        const parsed: unknown = JSON.parse(body);
        return isKeetaStoreStatePush(parsed) ? parsed : null;
    } catch {
        // Not JSON: the caller drops the frame with a warning, the same as one that is JSON but not a push.
        return null;
    }
}

/**
 * The Keeta shops of one branch, for the store banner above the orders: listed on mount and on a branch change, listed again
 * after every reconnect (topics are not durable), and listed again on every push of
 * `/topic/{branchId}/keeta-store-state`, because the push carries no `pausedAt`.
 *
 * Nothing here is an error state. A list that is empty (no shop, or the integration is off) or that failed
 * (logged) leaves no shops, and the banner renders nothing.
 *
 * @param branchId the branch to follow; null (no branch, or a role that may not read the list) does nothing at all
 */
export function useKeetaStoreState(branchId: string | null): UseKeetaStoreStateResult {
    const [view, setView] = useState<ShopsView>({ branchId: null, shops: NO_SHOPS });

    const replaceShop = useCallback((state: KeetaStoreStateTO): void => {
        setView(held => {
            if (!held.shops.some(shop => shop.shopId === state.shopId)) return held;
            return { ...held, shops: held.shops.map(shop => (shop.shopId === state.shopId ? state : shop)) };
        });
    }, []);

    useEffect(() => {
        if (branchId === null) return undefined;

        let cancelled = false;
        // A push and a reconnect can each start a list while another is in flight; only the last one asked for
        // may answer, or an older read could overwrite a newer one.
        let lastRequest = 0;

        const load = (): void => {
            lastRequest += 1;
            const request = lastRequest;
            fetchKeetaShops(branchId)
                .then(shops => {
                    if (cancelled || request !== lastRequest) return;
                    setView({ branchId, shops });
                })
                .catch((failure: unknown) => {
                    if (cancelled || request !== lastRequest) return;
                    logger.warn("[KEETA] The Keeta shops of the branch could not be read", failure);
                    setView({ branchId, shops: NO_SHOPS });
                });
        };

        const handleFrame = (body: string): void => {
            if (cancelled) return;
            if (parsePush(body) === null) {
                logger.warn("[KEETA] A keeta-store-state message was dropped: it is not a push the POS knows");
                return;
            }
            load();
        };

        const subscriptions: StompSubscription[] = [];
        let isFirstConnect = true;

        // Runs on every (re)connection, and at once when the socket is already up.
        const unregister = connectSocket(() => {
            if (cancelled) return;
            subscriptions.forEach(subscription => subscription.unsubscribe());
            subscriptions.length = 0;
            subscriptions.push(socket.subscribe(`/topic/${branchId}/keeta-store-state`, frame => handleFrame(frame.body)));
            if (isFirstConnect) {
                isFirstConnect = false;
            } else {
                load();
            }
        });

        // After the subscription when the socket was up: nothing published from here on is missed.
        load();

        return () => {
            cancelled = true;
            unregister();
            subscriptions.forEach(subscription => subscription.unsubscribe());
        };
    }, [branchId]);

    const shops = branchId !== null && view.branchId === branchId ? view.shops : NO_SHOPS;

    return useMemo(() => ({ shops, replaceShop }), [shops, replaceShop]);
}
