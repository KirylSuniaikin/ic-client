import React, { useEffect, useMemo } from "react";
import { fetchTaskBoard } from "../../../../shared/api/management";
import { logger } from "../../../../shared/utils/logger";
import { useAsyncResource } from "../../discipline/hooks/useAsyncResource";
import type { TaskCard } from "../types";
import TaskCardDrawer from "./TaskCardDrawer";

export type TaskCardLinkProps = {
    cardId: number;
    onClose: () => void;
};

const noop = (): void => {};

/**
 * A task notification for a role without the task board (MANAGER): shows the one card it names,
 * read-only, in the board's own card popup. The caller's own board is read because the backend
 * only lets a non-OWNER reach cards they are the assignee of. Closes itself when the card is gone.
 */
export default function TaskCardLink({ cardId, onClose }: TaskCardLinkProps): React.JSX.Element | null {
    const { data, loading, error } = useAsyncResource<TaskCard[]>(`task-card-link-${cardId}`, () => fetchTaskBoard());
    const card = useMemo((): TaskCard | null => data?.find((c) => c.id === cardId) ?? null, [data, cardId]);
    const notFound = !loading && (error !== null || (data !== null && card === null));

    useEffect(() => {
        if (!notFound) return;
        if (error !== null) logger.error("Could not load the task card from a notification:", error);
        onClose();
    }, [notFound, error, onClose]);

    if (card === null) return null;
    return (
        <TaskCardDrawer
            open
            mode="view"
            card={card}
            submitting={false}
            readOnly
            onClose={onClose}
            onRequestEdit={noop}
            onRequestDelete={noop}
            onCreate={noop}
            onEdit={noop}
        />
    );
}
