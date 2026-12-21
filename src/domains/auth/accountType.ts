export type AccountType = "WORKSTATION" | "PERSONAL";

export const ACCOUNT_TYPE_STORAGE_KEY = "login_account_type";

function isAccountType(value: unknown): value is AccountType {
    return value === "WORKSTATION" || value === "PERSONAL";
}

// null = nothing valid stored, so the login page shows the chooser step.
export function readStoredAccountType(): AccountType | null {
    try {
        const stored = localStorage.getItem(ACCOUNT_TYPE_STORAGE_KEY);
        return isAccountType(stored) ? stored : null;
    } catch {
        // Storage blocked (private mode): the chooser still works in memory.
        return null;
    }
}

export function storeAccountType(value: AccountType): void {
    try {
        localStorage.setItem(ACCOUNT_TYPE_STORAGE_KEY, value);
    } catch {
        // Persistence is a convenience only; losing it must not block login.
    }
}
