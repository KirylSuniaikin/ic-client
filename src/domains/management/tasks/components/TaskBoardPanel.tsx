import React, { useEffect, useRef, useState } from "react";
import { Box, Button, Typography } from "@mui/material";
import UnfoldLessIcon from "@mui/icons-material/UnfoldLess";
import UnfoldMoreIcon from "@mui/icons-material/UnfoldMore";
import { LoadingIndicator } from "../../../../shared/components/LoadingIndicator";
import ErrorSnackbar from "../../../../shared/components/ErrorSnackbar";
import TaskColumn from "./TaskColumn";
import TaskCardDrawer from "./TaskCardDrawer";
import type { TaskCardDrawerMode, TaskCardFormValues } from "./TaskCardDrawer";
import DeleteTaskCardDialog from "./DeleteTaskCardDialog";
import { useTaskBoard } from "../hooks/useTaskBoard";
import { useCardDrag } from "../hooks/useCardDrag";
import { TASK_CARD_STATUSES } from "../types";
import type { TaskCard, TaskCardStatus } from "../types";
import { todayIsoBahrain } from "../../../../shared/utils/timeUtils";
import { composeTaskDescription } from "../descriptionBlocks";

// A board left open on a tablet across midnight must repaint overdue cards without waiting for
// the next mutation-triggered refetch.
const TODAY_REFRESH_INTERVAL_MS = 60_000;

export interface TaskBoardPanelProps {
    ownerId?: number | null; // seam for ST6; omitted/null = caller's own board
    /**
     * Reports how many unfinished cards this board holds, so the sidebar badge tracks edits
     * instead of showing whatever the count was when the page loaded. Derived from cards already
     * in hand — it costs no request, and it cannot disagree with what is on screen.
     */
    onOpenCardCountChange?: (ownerId: number | null, openCardCount: number) => void;
    /**
     * Display name for the board being viewed. Only present on the OWNER-sidebar flow, where the
     * viewer may be looking at someone else's board — a MANAGER's own board stays headerless.
     */
    ownerLabel?: string;
    /**
     * One-shot deep-link target from a Telegram-clicked link (task-spec.md Sub-task D3). Opened
     * the moment a matching card appears in `board.cards`, then never consulted again -- see
     * `hasAutoOpenedRef` below.
     */
    autoOpenCardId?: number;
    /**
     * Fired once the deep-link target has been opened (or the id never resolved), so the caller
     * can strip `taskCardId`/`assigneeId` from the URL. This component has no router access of
     * its own -- callers own clearing the params they handed down.
     */
    onAutoOpenHandled?: () => void;
}

/** "Andrew's Board": the owner's first name only. */
export function boardTitle(ownerLabel: string): string {
    const firstName = ownerLabel.trim().split(/\s+/)[0] ?? "";
    return firstName === "" ? "Board" : `${firstName}'s Board`;
}

function TaskBoardPanel({ ownerId, onOpenCardCountChange, ownerLabel, autoOpenCardId, onAutoOpenHandled }: TaskBoardPanelProps = {}): JSX.Element {
    const board = useTaskBoard(ownerId);

    const openCardCount = board.cards.filter(card => card.status !== "DONE").length;
    useEffect(() => {
        // Not while the board is still loading, and not while `cards` still belongs to a
        // previous owner: on an owner switch this effect can run before the new fetch's
        // setLoading(true)/setCards have landed, with `loading === false` and `cards` left over
        // from the old owner. Gating on `loadedOwnerId` (only advances alongside a successful
        // fetch's setCards) rather than `loading` prevents reporting the old owner's count under
        // the new owner's id and clobbering their correct server-seeded value.
        if (board.loading || board.loadedOwnerId !== (ownerId ?? null)) return;
        onOpenCardCountChange?.(ownerId ?? null, openCardCount);
    }, [board.loading, board.loadedOwnerId, openCardCount, ownerId, onOpenCardCountChange]);

    const [drawerOpen, setDrawerOpen] = useState(false);
    const [drawerMode, setDrawerMode] = useState<TaskCardDrawerMode>("view");
    const [activeCard, setActiveCard] = useState<TaskCard | null>(null);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    // Which column the "+" was pressed in, so the new card lands there rather than always in Backlog.
    const [createStatus, setCreateStatus] = useState<TaskCardStatus>("BACKLOG");
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [today, setToday] = useState<string>(() => todayIsoBahrain());
    const [descriptionsExpanded, setDescriptionsExpanded] = useState(true);

    useEffect(() => {
        const interval = setInterval(() => setToday(todayIsoBahrain()), TODAY_REFRESH_INTERVAL_MS);
        return (): void => clearInterval(interval);
    }, []);

    // Mirror the hook's error into local snackbar state — the hook only clears `error` at the
    // start of the NEXT mutation, so the snackbar's own dismiss must be tracked separately.
    useEffect(() => {
        if (board.error) setErrorMessage(board.error);
    }, [board.error]);

    const handleMoveCard = async (cardId: number, targetStatus: TaskCardStatus, targetIndex: number): Promise<void> => {
        await board.moveCard(cardId, targetStatus, targetIndex);
    };

    const { getDragHandlers, dropTarget } = useCardDrag({
        onDrop: ({ cardId, targetStatus, targetIndex }): void => {
            void handleMoveCard(cardId, targetStatus, targetIndex);
        },
    });

    const handleCardClick = (card: TaskCard): void => {
        setActiveCard(card);
        setDrawerMode("view");
        setDrawerOpen(true);
    };

    // One-shot: guarded by a ref (not just `autoOpenCardId` being defined) so this never re-fires
    // once it has settled on an outcome for the target card, even if `board.cards` updates again
    // later (e.g. after an unrelated edit) or the user has since closed the drawer.
    const hasAutoOpenedRef = useRef(false);
    useEffect(() => {
        if (hasAutoOpenedRef.current) return;
        if (autoOpenCardId === undefined) return;
        if (board.loading) return;
        // Cards can still belong to a previous owner for one commit right after an owner switch:
        // `loading` has already flipped back to false but the fetch for the NEW owner hasn't
        // resolved yet, so `loadedOwnerId` still lags `ownerId` -- the exact same race
        // `onOpenCardCountChange` above guards against. Deciding "unresolved" off a stale board
        // would wrongly fire `onAutoOpenHandled` (and strip the URL params) before the correct
        // owner's board has even loaded.
        if (board.loadedOwnerId !== (ownerId ?? null)) return;
        // The board has now genuinely loaded for the right owner: whether or not the id
        // resolved, this is the one and only outcome -- `onAutoOpenHandled`'s own contract is
        // "opened, OR the id never resolved" (review-feedback-D.md Issue 3), so both branches
        // report it, or an unresolvable id would leave `taskCardId`/`assigneeId` in the URL
        // forever and re-force the board tab on every refresh.
        hasAutoOpenedRef.current = true;
        const card = board.cards.find(c => c.id === autoOpenCardId);
        if (card) handleCardClick(card);
        onAutoOpenHandled?.();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- handleCardClick is a plain
        // closure recreated every render, not a stable dep; the ref above is what makes this safe.
    }, [board.cards, board.loading, board.loadedOwnerId, autoOpenCardId, ownerId, onAutoOpenHandled]);

    if (board.loading) return <LoadingIndicator />;

    const handleAddClick = (status: TaskCardStatus): void => {
        setCreateStatus(status);
        setActiveCard(null);
        setDrawerMode("create");
        setDrawerOpen(true);
    };

    const handleDrawerClose = (): void => {
        setDrawerOpen(false);
    };

    const handleRequestEdit = (): void => {
        setDrawerMode("edit");
    };

    const handleRequestDelete = (): void => {
        setDeleteDialogOpen(true);
    };

    // Delete straight from a card's three-dots menu, without opening the detail popup first.
    const handleRequestDeleteFromCard = (card: TaskCard): void => {
        setActiveCard(card);
        setDeleteDialogOpen(true);
    };

    // Edit straight from a card's three-dots menu, without opening the view-mode popup first —
    // drawerMode/activeCard are independent state, so this is safe (no view-mode prerequisite).
    const handleRequestEditFromCard = (card: TaskCard): void => {
        setActiveCard(card);
        setDrawerMode("edit");
        setDrawerOpen(true);
    };

    const handleCreate = async (values: TaskCardFormValues): Promise<void> => {
        const composedDescription = composeTaskDescription({
            goal: values.goal,
            doneCriteria: values.doneCriteria,
            progressComments: values.progressComments,
            blocker: values.blocker,
        });
        const ok = await board.createCard({
            title: values.title,
            description: composedDescription.length > 0 ? composedDescription : null,
            priority: values.priority,
            status: createStatus,
            assigneeId: ownerId ?? undefined,
            deadline: values.deadline,
        }, values.pendingImage, values.pendingAttachments);
        if (ok) {
            setDrawerOpen(false);
            setActiveCard(null);
        }
    };

    const handleEdit = async (cardId: number, values: TaskCardFormValues): Promise<void> => {
        const composedDescription = composeTaskDescription({
            goal: values.goal,
            doneCriteria: values.doneCriteria,
            progressComments: values.progressComments,
            blocker: values.blocker,
        });
        const ok = await board.editCard(cardId, {
            title: values.title,
            description: composedDescription.length > 0 ? composedDescription : null,
            priority: values.priority,
            // EditTaskCardRequest is a full replace on the backend — a null deadline in the
            // request clears the stored one, so the current value must always be echoed back.
            deadline: values.deadline,
        }, { pendingImage: values.pendingImage, removeImage: values.removeImage });
        if (ok) {
            setDrawerOpen(false);
            setActiveCard(null);
        }
    };

    const handleConfirmDelete = async (): Promise<void> => {
        if (!activeCard) return;
        const ok = await board.deleteCard(activeCard.id);
        if (ok) {
            setDeleteDialogOpen(false);
            setDrawerOpen(false);
            setActiveCard(null);
        }
    };

    const handleCancelDelete = (): void => {
        setDeleteDialogOpen(false);
    };

    return (
        <>
            <Box
                sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: ownerLabel !== undefined ? "space-between" : "flex-end",
                    px: { xs: 1.5, sm: 2 },
                    pt: { xs: 1.5, sm: 2 },
                    backgroundColor: "#fbfaf6",
                }}
            >
                {ownerLabel !== undefined && (
                    <Typography data-testid="task-board-owner-header" variant="subtitle1" sx={{ fontWeight: 700 }}>
                        {boardTitle(ownerLabel)}
                    </Typography>
                )}
                <Button
                    data-testid="task-board-descriptions-toggle"
                    size="small"
                    onClick={(): void => setDescriptionsExpanded(v => !v)}
                    startIcon={descriptionsExpanded ? <UnfoldLessIcon fontSize="small" /> : <UnfoldMoreIcon fontSize="small" />}
                    sx={{ textTransform: "none", fontWeight: 700, color: "text.secondary" }}
                >
                    {descriptionsExpanded ? "Collapse" : "Expand"}
                </Button>
            </Box>
            <Box
                data-board-scroller
                data-testid="task-board-scroller"
                sx={{
                    display: "flex",
                    gap: 1.5,
                    p: { xs: 1.5, sm: 2 },
                    width: "100%",
                    boxSizing: "border-box",
                    alignItems: "flex-start",
                    // Matches the order desk's page treatment so switching tabs doesn't change the canvas.
                    backgroundColor: "#fbfaf6",
                    minHeight: "100vh",
                    // The full column set cannot fit a phone, so the board scrolls sideways and snaps
                    // one column at a time. Vertical scrolling is left to the page — nesting a second
                    // scroll axis here is what made the board feel stuck on touch.
                    overflowX: "auto",
                    overflowY: "visible",
                    scrollSnapType: { xs: "x proximity", sm: "none" },
                    WebkitOverflowScrolling: "touch",
                    scrollbarWidth: "thin",
                    "&::-webkit-scrollbar": { height: 8 },
                    "&::-webkit-scrollbar-thumb": { backgroundColor: "rgba(15,23,42,0.18)", borderRadius: 4 },
                }}
            >
                {TASK_CARD_STATUSES.map(status => (
                    <TaskColumn
                        key={status}
                        status={status}
                        cards={board.cardsByStatus[status]}
                        onCardClick={handleCardClick}
                        onRequestEdit={handleRequestEditFromCard}
                        onRequestDelete={handleRequestDeleteFromCard}
                        onAddClick={(): void => handleAddClick(status)}
                        dropIndicatorIndex={dropTarget?.status === status ? dropTarget.index : null}
                        getDragHandlers={getDragHandlers}
                        today={today}
                        isExpanded={descriptionsExpanded}
                    />
                ))}
                <TaskCardDrawer
                    open={drawerOpen}
                    mode={drawerMode}
                    card={activeCard}
                    submitting={board.mutating}
                    onClose={handleDrawerClose}
                    onRequestEdit={handleRequestEdit}
                    onRequestDelete={handleRequestDelete}
                    onCreate={(values): void => {
                        void handleCreate(values);
                    }}
                    onEdit={(cardId, values): void => {
                        void handleEdit(cardId, values);
                    }}
                />
                <DeleteTaskCardDialog
                    open={deleteDialogOpen}
                    card={activeCard}
                    submitting={board.mutating}
                    onConfirm={(): void => {
                        void handleConfirmDelete();
                    }}
                    onCancel={handleCancelDelete}
                />
                <ErrorSnackbar
                    open={errorMessage !== null}
                    message={errorMessage ?? ""}
                    severity="error"
                    handleClose={(): void => setErrorMessage(null)}
                />
            </Box>
        </>
    );
}

// Memoised because the screen around it re-renders for things the board does not show (the
// sidebar opening and closing): without this every card on the board was rendered again on each
// toggle, which froze a phone for the length of the tap.
export default React.memo(TaskBoardPanel);
