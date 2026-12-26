import * as React from "react";
import { useTranslation } from "react-i18next";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";

/** Asks before a sheet closes over changes that are not saved. */
export function DiscardSheet({ open, onDiscard, onKeep, testId }: { open: boolean; onDiscard: () => void; onKeep: () => void; testId: string }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    return (
        <ConfirmSheet
            open={open}
            title={t("item.discardTitle")}
            message={t("modifierGroups.discardMessage")}
            confirmLabel={t("common.discard")}
            cancelLabel={t("common.keepEditing")}
            busy={false}
            error={null}
            onConfirm={onDiscard}
            onCancel={onKeep}
            testId={testId}
        />
    );
}
