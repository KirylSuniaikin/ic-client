import * as React from "react";
import { createContext, useContext } from "react";
import { useKeetaStatuses } from "../hooks/useKeetaStatuses";
import type { UseKeetaStatusesResult } from "../hooks/useKeetaStatuses";

// Null without a provider: the group and product sheets also render standalone (their tests), and their rows then
// show no status UI.
const KeetaStatusContext = createContext<UseKeetaStatusesResult | null>(null);

/** Holds the one statuses store of the Modifiers tab, so the product and option lists share it. */
export function KeetaStatusProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
    const store = useKeetaStatuses();
    return <KeetaStatusContext.Provider value={store}>{children}</KeetaStatusContext.Provider>;
}

export function useKeetaStatusStore(): UseKeetaStatusesResult | null {
    return useContext(KeetaStatusContext);
}
