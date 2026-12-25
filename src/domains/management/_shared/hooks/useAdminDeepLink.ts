import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { hasAdminDeepLink, parseAdminDeepLink, withoutAdminDeepLink, type AdminDeepLink } from "../utils/adminDeepLink";

export type UseAdminDeepLinkResult = {
    /** The `open=` link in the URL, or null. */
    link: AdminDeepLink | null;
    /** An `open=` parameter is present, even one this app does not understand (it is then just cleared). */
    pending: boolean;
    /** Drops the link's parameters with a replace, so Back and reload do not open it again. */
    clear: () => void;
};

export function useAdminDeepLink(): UseAdminDeepLinkResult {
    const [searchParams, setSearchParams] = useSearchParams();
    const search = searchParams.toString();
    // Keyed on the string: useSearchParams hands out a new object on every render.
    const link = useMemo((): AdminDeepLink | null => parseAdminDeepLink(new URLSearchParams(search)), [search]);
    const pending = hasAdminDeepLink(searchParams);
    const clear = useCallback((): void => {
        setSearchParams((prev) => withoutAdminDeepLink(prev), { replace: true });
    }, [setSearchParams]);
    return { link, pending, clear };
}
