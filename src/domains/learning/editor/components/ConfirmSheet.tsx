import * as React from "react";
import { ConfirmSheet as AdminConfirmSheet } from "../../../management/_shared/components/ConfirmSheet";

interface ConfirmSheetProps {
    open: boolean;
    title: string;
    body?: string;
    confirmLabel: string;
    cancelLabel: string;
    busy?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
    testId?: string;
}

/** One confirm for every destructive or leaving step of the editor, in the admin's confirm sheet. */
export function ConfirmSheet({
    open,
    title,
    body = "",
    confirmLabel,
    cancelLabel,
    busy = false,
    onConfirm,
    onCancel,
    testId = "editor-confirm",
}: ConfirmSheetProps): React.JSX.Element {
    return (
        <AdminConfirmSheet
            open={open}
            title={title}
            message={body}
            confirmLabel={confirmLabel}
            cancelLabel={cancelLabel}
            busy={busy}
            error={null}
            onConfirm={onConfirm}
            onCancel={onCancel}
            testId={testId}
        />
    );
}
