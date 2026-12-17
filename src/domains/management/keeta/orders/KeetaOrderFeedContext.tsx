import { createContext, useContext } from "react";
import type { KeetaOrderFeed } from "./types";

/**
 * What a consumer sees when there is no feed: the integration is not known to be on, nothing is New, no
 * order is Keeta's, and nothing can be applied or listened to. Components render and behave as they did before
 * the Open API existed, so a card built outside AdminHomePage (history, a test) needs no provider.
 */
export const INERT_KEETA_ORDER_FEED: KeetaOrderFeed = {
    enabled: null,
    newOrders: [],
    stateForOrder: () => undefined,
    isOpenApiOrder: () => false,
    applyState: () => undefined,
    onPush: () => () => undefined,
};

/** The value may be undefined: a provider handed a hook that has not answered yet must not break its consumers. */
export const KeetaOrderFeedContext = createContext<KeetaOrderFeed | undefined>(INERT_KEETA_ORDER_FEED);

export function useKeetaOrderFeedContext(): KeetaOrderFeed {
    return useContext(KeetaOrderFeedContext) ?? INERT_KEETA_ORDER_FEED;
}
