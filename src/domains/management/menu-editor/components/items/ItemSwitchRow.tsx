import * as React from "react";
import { AdminSwitchRow } from "../../../_shared/components/AdminSwitch";

interface ItemSwitchRowProps {
    label: string;
    /** The switch's accessible name, when it says more than the visible label. */
    ariaLabel?: string;
    checked: boolean;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
    /** On the switch's own `<input>`. */
    testId: string;
    /** Sits between the label and the switch (a branch's status chip). */
    children?: React.ReactNode;
}

/** A bordered row of the item editor: a label, optionally something about it, and a switch. */
export function ItemSwitchRow({ label, ariaLabel, checked, disabled, onChange, testId, children }: ItemSwitchRowProps): React.JSX.Element {
    return (
        <AdminSwitchRow label={label} ariaLabel={ariaLabel} checked={checked} disabled={disabled} onChange={onChange} testId={testId}>
            {children}
        </AdminSwitchRow>
    );
}
