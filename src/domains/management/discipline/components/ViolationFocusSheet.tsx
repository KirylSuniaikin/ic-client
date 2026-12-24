import React from "react";
import ResponsiveSheet from "../../_shared/components/ResponsiveSheet";
import type { ViolationTO } from "../types";
import ViolationList from "./ViolationList";
import { renderMyViolationAction } from "./MyViolationSections";

export type ViolationFocusSheetProps = {
    open: boolean;
    violation: ViolationTO;
    onClose: () => void;
    onChanged: () => void;
};

/** The one violation a discipline notification is about, with the same explain/dispute actions as the profile. */
export default function ViolationFocusSheet({ open, violation, onClose, onChanged }: ViolationFocusSheetProps): React.JSX.Element {
    return (
        <ResponsiveSheet open={open} onClose={onClose} title="Violation" testId="violation-focus-sheet">
            <ViolationList
                violations={[violation]}
                emptyText=""
                testIdPrefix="my-linked-violation"
                renderActions={(v) => renderMyViolationAction(v, onChanged)}
            />
        </ResponsiveSheet>
    );
}
