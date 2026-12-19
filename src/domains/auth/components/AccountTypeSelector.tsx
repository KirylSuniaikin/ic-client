import { ToggleButton, ToggleButtonGroup } from "@mui/material";
import { BRAND_RED } from "../../../shared/utils/theme";

export type AccountType = "WORKSTATION" | "PERSONAL";

export type AccountTypeSelectorProps = {
    value: AccountType;
    onChange: (next: AccountType) => void;
    disabled?: boolean;
    hidden?: boolean;
};

export const ACCOUNT_TYPE_STORAGE_KEY = "login_account_type";

// Single place to change the choice shown when nothing valid is stored.
export const DEFAULT_ACCOUNT_TYPE: AccountType = "PERSONAL";

function isAccountType(value: unknown): value is AccountType {
    return value === "WORKSTATION" || value === "PERSONAL";
}

export function readStoredAccountType(): AccountType {
    try {
        const stored = localStorage.getItem(ACCOUNT_TYPE_STORAGE_KEY);
        return isAccountType(stored) ? stored : DEFAULT_ACCOUNT_TYPE;
    } catch {
        // Storage blocked (private mode): the selector still works in memory.
        return DEFAULT_ACCOUNT_TYPE;
    }
}

export function storeAccountType(value: AccountType): void {
    try {
        localStorage.setItem(ACCOUNT_TYPE_STORAGE_KEY, value);
    } catch {
        // Persistence is a convenience only; losing it must not block login.
    }
}

export function AccountTypeSelector({ value, onChange, disabled, hidden }: AccountTypeSelectorProps): JSX.Element | null {
    if (hidden) return null;

    return (
        <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            value={value}
            disabled={disabled}
            aria-label="Account type"
            // MUI emits null when the active option is re-clicked; ignore it so one option always stays selected.
            onChange={(_, next: AccountType | null) => {
                if (next) onChange(next);
            }}
            sx={{
                mb: 3,
                "& .MuiToggleButton-root": {
                    textTransform: "none",
                    fontWeight: 600,
                    py: 1,
                    px: 1,
                    borderRadius: "10px",
                },
                "& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover": {
                    backgroundColor: BRAND_RED,
                    color: "#fff",
                },
            }}
        >
            <ToggleButton value="WORKSTATION">Workstation</ToggleButton>
            <ToggleButton value="PERSONAL">Personal account</ToggleButton>
        </ToggleButtonGroup>
    );
}
