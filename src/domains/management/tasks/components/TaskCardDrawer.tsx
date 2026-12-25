// Assumed: neither the "Photo" caption above TaskCardImageField nor the exact placement of the
// read-only deadline line / photo thumbnail in view mode is pixel-specified in task-spec.md §7 —
// the caption mirrors the existing "Priority" caption, and the view-mode block is placed directly
// under the title header, ahead of the description, matching the create/edit field order.
import React, { useEffect, useState } from "react";
import { Box, Button, Dialog, Drawer, IconButton, TextField, ToggleButton, ToggleButtonGroup, Typography, useMediaQuery } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { DatePicker, LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import dayjs from "dayjs";
import CloseIcon from "@mui/icons-material/Close";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import type { TaskCard, TaskCardPriority } from "../types";
import { TASK_CARD_PRIORITY_COLORS, TASK_DESCRIPTION_MAX_LENGTH, TASK_TITLE_MAX_LENGTH } from "../types";
import { composeTaskDescription, hasDescriptionContent, parseTaskDescription } from "../descriptionBlocks";
import TaskDescriptionBlocks from "./TaskDescriptionBlocks";
import { TaskCardImageField } from "./TaskCardImageField";
import { TaskCardAttachmentsField } from "./TaskCardAttachmentsField";
import type { PhotoPatch } from "../../../../shared/components/EntityPhotoField";
import { EntityPhotoViewer } from "../../../../shared/components/EntityPhotoViewer";
import { useAuthImageUrl } from "../../../../shared/hooks/useAuthImageUrl";
import { fetchTaskCardImage } from "../../../../shared/api/management";

export type TaskCardDrawerMode = "view" | "create" | "edit";

export interface TaskCardFormValues {
    title: string;
    goal: string;
    doneCriteria: string;
    progressComments: string;
    blocker: string;
    priority: TaskCardPriority;
    deadline: string | null; // ISO YYYY-MM-DD
    pendingImage: Blob | null;
    removeImage: boolean;
    /** Files picked before the card has a server id; uploaded by the parent after a successful create. */
    pendingAttachments: File[];
}

export interface TaskCardDrawerProps {
    open: boolean;
    mode: TaskCardDrawerMode;
    card: TaskCard | null; // null when mode === 'create'
    submitting: boolean;
    onClose: () => void;
    onRequestEdit: () => void; // 'view' -> 'edit' within the same drawer instance
    onRequestDelete: () => void; // opens DeleteTaskCardDialog
    onCreate: (values: TaskCardFormValues) => void;
    onEdit: (cardId: number, values: TaskCardFormValues) => void;
    /** View mode without Edit/Delete: a notification link shows a card to a role that has no board. */
    readOnly?: boolean;
}

const EMPTY_FORM_VALUES: TaskCardFormValues = {
    title: "",
    goal: "",
    doneCriteria: "",
    progressComments: "",
    blocker: "",
    priority: "GREEN",
    deadline: null,
    pendingImage: null,
    removeImage: false,
    pendingAttachments: [],
};

const PRIORITY_OPTIONS: { value: TaskCardPriority; label: string }[] = [
    { value: "GREEN", label: "Green" },
    { value: "YELLOW", label: "Yellow" },
    { value: "RED", label: "Red" },
];

const ACCENT = "#E44B4C";

const ROUNDED_FIELD = {
    // Two root selectors, not one: from v7 the pickers render their own accessible field DOM, so a
    // DatePicker's shell is .MuiPickersOutlinedInput-root and a TextField's is
    // .MuiOutlinedInput-root. Styling only the latter leaves the deadline field square and
    // transparent next to the rounded cream ones — silently, since neither selector errors when it
    // matches nothing. Both outlines are still <fieldset> elements, so the nested rules are shared.
    "& .MuiOutlinedInput-root, & .MuiPickersOutlinedInput-root": {
        borderRadius: "12px",
        backgroundColor: "#fbfaf6",
        // The corner is drawn by the outline <fieldset>, which only inherits the root's radius.
        // The picker's own root rule sets 4px, so state it on the fieldset too rather than let the
        // rounding hang on which of two competing declarations wins the cascade.
        "& fieldset": { borderRadius: "12px", borderColor: "rgba(15,23,42,0.12)" },
        "&:hover fieldset": { borderColor: "rgba(15,23,42,0.24)" },
        "&.Mui-focused fieldset": { borderColor: ACCENT, borderWidth: 1 },
    },
    "& .MuiInputLabel-root.Mui-focused": { color: ACCENT },
} as const;

function seedValues(mode: TaskCardDrawerMode, card: TaskCard | null): TaskCardFormValues {
    if (mode === "create" || !card) return EMPTY_FORM_VALUES;
    const parsed = parseTaskDescription(card.description);
    return {
        title: card.title,
        goal: parsed.goal,
        doneCriteria: parsed.doneCriteria,
        progressComments: parsed.progressComments,
        blocker: parsed.blocker,
        priority: card.priority,
        deadline: card.deadline,
        // Always reset on (re)open — a brand-new blob/removal flag never survives a re-seed.
        pendingImage: null,
        removeImage: false,
        pendingAttachments: [],
    };
}

/**
 * Read-only photo shown in view mode. Fetches once (via the shared authenticated-image hook) and
 * opens the existing full-size viewer on click — no capture/remove affordance here, those only
 * exist in the create/edit form via TaskCardImageField.
 */
function ViewModePhoto({ taskCardId }: { taskCardId: number }): JSX.Element | null {
    const [viewerOpen, setViewerOpen] = useState(false);
    const { url } = useAuthImageUrl(true, null, taskCardId, fetchTaskCardImage);

    if (!url) return null;

    return (
        <>
            <Box
                component="img"
                src={url}
                alt="Task photo"
                data-testid={`task-image-view-${taskCardId}`}
                onClick={(): void => setViewerOpen(true)}
                sx={{ width: "100%", height: 160, objectFit: "cover", borderRadius: "12px", mb: 2, cursor: "pointer" }}
            />
            <EntityPhotoViewer
                open={viewerOpen}
                onClose={(): void => setViewerOpen(false)}
                blob={null}
                serverId={taskCardId}
                fetchImage={fetchTaskCardImage}
                title="Task photo"
                testIdPrefix="task-image"
            />
        </>
    );
}

export default function TaskCardDrawer({
    open,
    mode,
    card,
    submitting,
    onClose,
    onRequestEdit,
    onRequestDelete,
    onCreate,
    onEdit,
    readOnly = false,
}: TaskCardDrawerProps): JSX.Element {
    const theme = useTheme();
    // A bottom sheet is right on a phone and wrong on a laptop, where it strands the content at the
    // bottom edge of a wide screen. Phones keep the project's sheet convention; from `sm` up this
    // becomes a centred dialog.
    const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

    const [values, setValues] = useState<TaskCardFormValues>(() => seedValues(mode, card));

    // Re-seed the local form whenever the drawer is (re)opened for a different mode/card —
    // the drawer itself owns no server state (§6.4).
    useEffect(() => {
        setValues(seedValues(mode, card));
    }, [mode, card, open]);

    const trimmedTitle = values.title.trim();
    const composedLength = composeTaskDescription({
        goal: values.goal,
        doneCriteria: values.doneCriteria,
        progressComments: values.progressComments,
        blocker: values.blocker,
    }).length;
    const withinDescriptionBudget = composedLength <= TASK_DESCRIPTION_MAX_LENGTH;
    const saveEnabled =
        trimmedTitle.length > 0 &&
        trimmedTitle.length <= TASK_TITLE_MAX_LENGTH &&
        withinDescriptionBudget &&
        !submitting;

    const handleSave = (): void => {
        if (!saveEnabled) return;
        const submitValues: TaskCardFormValues = {
            title: trimmedTitle,
            goal: values.goal.trim(),
            doneCriteria: values.doneCriteria.trim(),
            progressComments: values.progressComments.trim(),
            blocker: values.blocker.trim(),
            priority: values.priority,
            deadline: values.deadline,
            pendingImage: values.pendingImage,
            removeImage: values.removeImage,
            pendingAttachments: values.pendingAttachments,
        };
        if (mode === "create") {
            onCreate(submitValues);
        } else if (mode === "edit" && card) {
            onEdit(card.id, submitValues);
        }
    };

    const content = (
        <Box data-testid="task-card-drawer" sx={{ px: 3, pt: isMobile ? 1.5 : 2.5, pb: isMobile ? 4 : 3 }}>
            {isMobile && (
                <Box sx={{ width: 40, height: 4, bgcolor: "grey.300", borderRadius: 2, mx: "auto", mb: 2 }} />
            )}

            {mode === "view" && card && (
                <Box>
                    <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1, mb: 1.5 }}>
                        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                            <Box
                                sx={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 0.75,
                                    px: 1,
                                    py: 0.25,
                                    mb: 1,
                                    borderRadius: "999px",
                                    backgroundColor: `${TASK_CARD_PRIORITY_COLORS[card.priority]}1A`,
                                }}
                            >
                                <Box
                                    sx={{
                                        width: 8,
                                        height: 8,
                                        borderRadius: "50%",
                                        backgroundColor: TASK_CARD_PRIORITY_COLORS[card.priority],
                                    }}
                                />
                                <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                                    {PRIORITY_OPTIONS.find(option => option.value === card.priority)?.label}
                                </Typography>
                            </Box>
                            <Typography variant="h6" fontWeight={700} sx={{ lineHeight: 1.3, wordBreak: "break-word" }}>
                                {card.title}
                            </Typography>
                        </Box>
                        <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ mt: -0.5, mr: -1 }}>
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </Box>

                    {card.deadline && (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 1.5, color: "text.secondary" }}>
                            <AccessTimeIcon fontSize="small" />
                            <Typography variant="body2">{dayjs(card.deadline).format("DD.MM.YYYY")}</Typography>
                        </Box>
                    )}

                    {card.hasImage && <ViewModePhoto taskCardId={card.id} />}

                    <Typography
                        variant="caption"
                        sx={{ display: "block", mb: 1, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "text.secondary" }}
                    >
                        Attachments
                    </Typography>
                    <Box sx={{ mb: 2.5 }}>
                        <TaskCardAttachmentsField
                            cardId={card.id}
                            pendingFiles={[]}
                            onPendingFilesChange={(): void => {}}
                            readOnly
                        />
                    </Box>

                    <Box
                        sx={{
                            p: 1.75,
                            mb: 2.5,
                            borderRadius: "12px",
                            backgroundColor: "#fbfaf6",
                            border: "1px solid rgba(15,23,42,0.06)",
                            maxHeight: 320,
                            overflowY: "auto",
                        }}
                    >
                        {hasDescriptionContent(card.description) ? (
                            <TaskDescriptionBlocks description={card.description} size="drawer" />
                        ) : (
                            <Typography variant="body2" color="text.secondary" sx={{ fontStyle: "italic" }}>
                                No description
                            </Typography>
                        )}
                    </Box>

                    {!readOnly && (
                    <Box sx={{ display: "flex", gap: 1.5 }}>
                        <Button
                            fullWidth
                            variant="contained"
                            disableElevation
                            startIcon={<EditOutlinedIcon />}
                            onClick={onRequestEdit}
                            disabled={submitting}
                            sx={{
                                borderRadius: "12px",
                                py: 1.15,
                                textTransform: "none",
                                fontWeight: 700,
                                backgroundColor: ACCENT,
                                "&:hover": { backgroundColor: "#d23c3d" },
                            }}
                        >
                            Edit
                        </Button>
                        <Button
                            variant="outlined"
                            color="error"
                            startIcon={<DeleteOutlineIcon />}
                            onClick={onRequestDelete}
                            disabled={submitting}
                            sx={{ borderRadius: "12px", py: 1.15, px: 2.5, textTransform: "none", fontWeight: 700, flexShrink: 0 }}
                        >
                            Delete
                        </Button>
                    </Box>
                    )}
                </Box>
            )}

            {(mode === "create" || mode === "edit") && (
                <Box>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2.5 }}>
                        <Typography variant="h6" fontWeight={700} sx={{ flexGrow: 1 }}>
                            {mode === "create" ? "New Task" : "Edit Task"}
                        </Typography>
                        <IconButton size="small" onClick={onClose} aria-label="Close" sx={{ mr: -1 }}>
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </Box>
                    <TextField
                        autoFocus
                        label="Title"
                        fullWidth
                        variant="outlined"
                        value={values.title}
                        onChange={(e): void => setValues(prev => ({ ...prev, title: e.target.value }))}
                        inputProps={{ maxLength: TASK_TITLE_MAX_LENGTH }}
                        sx={{ mb: 2, ...ROUNDED_FIELD }}
                    />
                    <TextField
                        label="Goal & Description"
                        fullWidth
                        multiline
                        minRows={2}
                        maxRows={6}
                        variant="outlined"
                        value={values.goal}
                        onChange={(e): void => setValues(prev => ({ ...prev, goal: e.target.value }))}
                        sx={{ mb: 1.5, ...ROUNDED_FIELD }}
                    />
                    <TextField
                        label="Done Criteria"
                        fullWidth
                        multiline
                        minRows={2}
                        maxRows={6}
                        variant="outlined"
                        value={values.doneCriteria}
                        onChange={(e): void => setValues(prev => ({ ...prev, doneCriteria: e.target.value }))}
                        sx={{ mb: 1.5, ...ROUNDED_FIELD }}
                    />
                    <TextField
                        label="Progress Comments"
                        fullWidth
                        multiline
                        minRows={2}
                        maxRows={6}
                        variant="outlined"
                        value={values.progressComments}
                        onChange={(e): void => setValues(prev => ({ ...prev, progressComments: e.target.value }))}
                        sx={{ mb: 1.5, ...ROUNDED_FIELD }}
                    />
                    <TextField
                        label="Blocker"
                        fullWidth
                        multiline
                        minRows={2}
                        maxRows={6}
                        variant="outlined"
                        value={values.blocker}
                        onChange={(e): void => setValues(prev => ({ ...prev, blocker: e.target.value }))}
                        sx={{ mb: 0.5, ...ROUNDED_FIELD }}
                    />
                    <Typography
                        variant="caption"
                        sx={{
                            display: "block",
                            mb: 2,
                            textAlign: "right",
                            color: withinDescriptionBudget ? "text.secondary" : "error.main",
                            fontWeight: withinDescriptionBudget ? 400 : 700,
                        }}
                    >
                        {composedLength} / {TASK_DESCRIPTION_MAX_LENGTH}
                    </Typography>
                    {/* No global LocalizationProvider exists in app/providers.tsx — the field wraps
                        its own, copying purchases/components/PurchaseInvoiceGroup.tsx:160-173. */}
                    <LocalizationProvider dateAdapter={AdapterDayjs}>
                        <DatePicker
                            reduceAnimations
                            format="DD.MM.YYYY"
                            value={values.deadline ? dayjs(values.deadline) : null}
                            onChange={(val): void => setValues(prev => ({
                                ...prev,
                                deadline: val ? val.startOf("day").format("YYYY-MM-DD") : null,
                            }))}
                            slotProps={{
                                textField: { label: "Deadline", fullWidth: true, sx: { mb: 2, ...ROUNDED_FIELD } },
                                field: { clearable: true },
                            }}
                        />
                    </LocalizationProvider>
                    <Typography
                        variant="caption"
                        sx={{ display: "block", mb: 1, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "text.secondary" }}
                    >
                        Photo
                    </Typography>
                    <Box sx={{ mb: 2.5 }}>
                        <TaskCardImageField
                            rowKey={card ? String(card.id) : "new"}
                            serverId={card?.id ?? null}
                            hasImage={card?.hasImage ?? false}
                            pendingImage={values.pendingImage}
                            removeImage={values.removeImage}
                            onChange={(patch: PhotoPatch): void => setValues(prev => ({ ...prev, ...patch }))}
                        />
                    </Box>
                    <Typography
                        variant="caption"
                        sx={{ display: "block", mb: 1, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "text.secondary" }}
                    >
                        Attachments
                    </Typography>
                    <Box sx={{ mb: 2.5 }}>
                        <TaskCardAttachmentsField
                            cardId={card?.id ?? null}
                            pendingFiles={values.pendingAttachments}
                            onPendingFilesChange={(files): void => setValues(prev => ({ ...prev, pendingAttachments: files }))}
                        />
                    </Box>
                    <Typography
                        variant="caption"
                        sx={{ display: "block", mb: 1, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "text.secondary" }}
                    >
                        Priority
                    </Typography>
                    <ToggleButtonGroup
                        exclusive
                        value={values.priority}
                        onChange={(_, v: TaskCardPriority | null): void => {
                            if (v) setValues(prev => ({ ...prev, priority: v }));
                        }}
                        size="small"
                        sx={{
                            mb: 3,
                            columnGap: 1,
                            "& .MuiToggleButtonGroup-grouped": {
                                border: "1px solid rgba(15,23,42,0.12)",
                                borderRadius: "999px !important",
                                marginLeft: 0,
                            },
                        }}
                    >
                        {PRIORITY_OPTIONS.map(option => (
                            <ToggleButton
                                key={option.value}
                                value={option.value}
                                data-testid={`task-card-priority-${option.value}`}
                                sx={{
                                    textTransform: "none",
                                    px: 2,
                                    fontWeight: 600,
                                    "&.Mui-selected": {
                                        backgroundColor: TASK_CARD_PRIORITY_COLORS[option.value],
                                        color: "#fff",
                                        borderColor: TASK_CARD_PRIORITY_COLORS[option.value],
                                        "&:hover": { backgroundColor: TASK_CARD_PRIORITY_COLORS[option.value] },
                                    },
                                }}
                            >
                                <Box
                                    sx={{
                                        width: 8,
                                        height: 8,
                                        mr: 1,
                                        borderRadius: "50%",
                                        backgroundColor: values.priority === option.value ? "#fff" : TASK_CARD_PRIORITY_COLORS[option.value],
                                    }}
                                />
                                {option.label}
                            </ToggleButton>
                        ))}
                    </ToggleButtonGroup>
                    <Box sx={{ display: "flex", gap: 1.5 }}>
                        <Button
                            variant="text"
                            onClick={onClose}
                            disabled={submitting}
                            sx={{ borderRadius: "12px", py: 1.25, px: 3, textTransform: "none", fontWeight: 700, color: "text.secondary" }}
                        >
                            Cancel
                        </Button>
                        <Button
                            fullWidth
                            variant="contained"
                            disableElevation
                            onClick={handleSave}
                            disabled={!saveEnabled}
                            sx={{
                                borderRadius: "12px",
                                py: 1.25,
                                textTransform: "none",
                                fontWeight: 700,
                                backgroundColor: ACCENT,
                                "&:hover": { backgroundColor: "#d23c3d" },
                            }}
                        >
                            Save
                        </Button>
                    </Box>
                </Box>
            )}
        </Box>
    );

    if (isMobile) {
        return (
            <Drawer
                anchor="bottom"
                open={open}
                onClose={onClose}
                PaperProps={{
                    sx: {
                        borderTopLeftRadius: 20,
                        borderTopRightRadius: 20,
                        maxHeight: "92vh",
                        overflowY: "auto",
                    },
                }}
            >
                {content}
            </Drawer>
        );
    }

    return (
        <Dialog
            open={open}
            onClose={onClose}
            fullWidth
            maxWidth="sm"
            slotProps={{
                paper: {
                    elevation: 0,
                    sx: {
                        borderRadius: "18px",
                        maxWidth: 520,
                        boxShadow: "0 24px 60px rgba(15,23,42,0.22)",
                    },
                },
                backdrop: { sx: { backgroundColor: "rgba(15,23,42,0.35)" } },
            }}
        >
            {content}
        </Dialog>
    );
}
