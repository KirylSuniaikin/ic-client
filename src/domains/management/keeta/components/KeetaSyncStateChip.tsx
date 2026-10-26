import * as React from "react";
import { Chip } from "@mui/material";
import { useTranslation } from "react-i18next";
import type { KeetaSyncState } from "../types";

type StateColor = "default" | "info" | "success" | "warning";

const STATE_COLORS: Record<KeetaSyncState, StateColor> = {
    PENDING: "info",
    COMPLETED: "success",
    COMPLETED_WITH_ERRORS: "warning",
    UNSOLICITED: "default",
};

interface KeetaSyncStateChipProps {
    state: KeetaSyncState;
    testId?: string;
}

/** Where a sync stands, in one chip: the sync history and the Aggregators section show it the same way. */
export function KeetaSyncStateChip({ state, testId }: KeetaSyncStateChipProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    return <Chip size="small" color={STATE_COLORS[state]} label={t(`sync.history.states.${state}`)} data-testid={testId} />;
}
