import * as React from "react";
import ErrorSnackbar from "../../../../../shared/components/ErrorSnackbar";
import { KeetaReasonSheet } from "../components/KeetaReasonSheet";
import type { KeetaCancel } from "./useKeetaCancel";

const MANAGER_ONLY_MESSAGE = "Only a manager can cancel a Keeta order";

interface KeetaCancelDialogsProps {
    cancel: KeetaCancel;
    /** The number the card shows as its header ("1234"), for the sheet's title. */
    orderNumber: string;
}

/** What the card's trash opens on an Open-API order: Keeta's reason picker for a manager, a notice for anyone else. */
export function KeetaCancelDialogs({ cancel, orderNumber }: KeetaCancelDialogsProps): React.JSX.Element {
    return (
        <>
            <KeetaReasonSheet
                open={cancel.sheetOpen}
                title={`Cancel Keeta order #${orderNumber}`}
                confirmLabel="Cancel order"
                busy={cancel.busy}
                error={cancel.error}
                onConfirm={cancel.confirm}
                onClose={cancel.closeSheet}
                testId="keeta-cancel-sheet"
            />
            <ErrorSnackbar
                open={cancel.managerOnlyShown}
                message={MANAGER_ONLY_MESSAGE}
                severity="error"
                handleClose={cancel.dismissManagerOnly}
            />
        </>
    );
}
