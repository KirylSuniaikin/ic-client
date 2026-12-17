import * as React from "react";
import { IBranch } from "../../inventory/types";
import { FormControl, InputLabel, MenuItem, Select } from "@mui/material";
import { ADMIN_TOPBAR_CONTROL_FONT_WEIGHT, ADMIN_TOPBAR_CONTROL_RADIUS } from "./adminStyles";

type Props = {
    branches: IBranch[];
    selectedBranch: IBranch;
    onBranchChange: (selectedBranch: IBranch) => void;
};

const colorRed = "#E44B4C";

export function BranchSelectorComponent({ branches, selectedBranch, onBranchChange }: Props): React.JSX.Element {
    return (
        <FormControl size="small" sx={{ minWidth: 100, borderColor: colorRed }}>
            <InputLabel>Branch</InputLabel>
            <Select
                value={selectedBranch?.id || ""}
                onChange={(e) => {
                    const newBranch = branches.find(b => b.id === e.target.value);
                    onBranchChange(newBranch as IBranch);
                }}
                label="Branch"
                sx={{
                    borderRadius: ADMIN_TOPBAR_CONTROL_RADIUS,
                    fontWeight: ADMIN_TOPBAR_CONTROL_FONT_WEIGHT,
                }}
            >
                {branches.map((b) => (
                    <MenuItem key={b.id} value={b.id}>
                        {b.branchName}
                    </MenuItem>
                ))}
            </Select>
        </FormControl>
    );
}
