import { useCallback, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { hasAdminDeepLink, parseOptionalId, withoutAdminDeepLink } from "../../_shared/utils/adminDeepLink";

export type UseOwnBoardDeepLinkResult = {
    /** The card a task link names, for TaskBoardScreen to open once the board has loaded. */
    autoOpenCardId: number | undefined;
    /** Drops every link parameter with a replace, so Back and reload do not open it again. */
    clearLink: () => void;
};

const TASK_LINK_PARAMS: readonly string[] = ["taskCardId", "assigneeId"];

/**
 * Notification links for an account whose only screen is its own task board. A task link opens
 * the card it names; `assigneeId` is ignored because the backend serves this account no board
 * but its own. Any other target (`open=` links, a malformed card id) just lands on the board.
 */
export function useOwnBoardDeepLink(): UseOwnBoardDeepLinkResult {
    const [searchParams, setSearchParams] = useSearchParams();
    const autoOpenCardId = parseOptionalId(searchParams.get("taskCardId"));
    const hasLink = hasAdminDeepLink(searchParams) || TASK_LINK_PARAMS.some((name) => searchParams.has(name));

    // One update for both link families: two separate replaces in the same tick would each start
    // from the URL as rendered and the second would put the first one's parameters back.
    const clearLink = useCallback((): void => {
        setSearchParams((prev) => {
            const next = withoutAdminDeepLink(prev);
            TASK_LINK_PARAMS.forEach((name) => next.delete(name));
            return next;
        }, { replace: true });
    }, [setSearchParams]);

    // With a valid card id the board clears the link itself, once it knows whether the card exists.
    useEffect(() => {
        if (!hasLink || autoOpenCardId !== undefined) return;
        clearLink();
    }, [hasLink, autoOpenCardId, clearLink]);

    return { autoOpenCardId, clearLink };
}
