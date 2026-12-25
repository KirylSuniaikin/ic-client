export type BranchBalanceResponse = {
    branchBalance: number
}

export type CashUpdateRequest = {
    branchId: string,
    cashUpdateType: CashUpdateType,
    amount: number,
    note: string,
    idempotency_key?: string,
}

export enum CashUpdateType{
    CASH_IN = 'CASH_IN',
    CASH_OUT = 'CASH_OUT',
    OPEN_SHIFT_CASH_CHECK = 'OPEN_SHIFT_CASH_CHECK',
    CLOSE_SHIFT_CASH_CHECK = 'CLOSE_SHIFT_CASH_CHECK'
}

export type SubmitterTO = {
    id: number;
    username: string;
    fullName: string | null;
}

export interface CashRegisterEventTO {
    id: string;
    notes: string;
    branchId: string;
    amount: number;
    type: CashUpdateType;
    date: string;
    submittedBy?: SubmitterTO | null;
}

export type GetBranchEventsParams = {
    branchId: string;
    page: number;
    size?: number;
}

export type GetBranchEventsResponse = {
    events: CashRegisterEventTO[];
    hasMore: boolean;
}
