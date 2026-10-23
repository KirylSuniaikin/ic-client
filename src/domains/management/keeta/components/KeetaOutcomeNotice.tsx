import * as React from "react";
import { Alert, AlertTitle, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { outcomeLabelKey, outcomeSeverity } from "../utils/keetaFormat";
import { KeetaIssueList } from "./KeetaIssueList";
import type { KeetaIssueLine } from "./KeetaIssueList";

interface KeetaOutcomeNoticeProps {
    outcome: string;
    keetaCode?: number | null;
    keetaMessage?: string | null;
    issues?: KeetaIssueLine[];
    /** Extra plain-language detail under the outcome's label (a task id, a shop name). */
    detail?: string;
    testId?: string;
}

/**
 * The backend's answer to a Keeta action, in words: one label per outcome value, Keeta's own code and
 * message when Keeta was the one that answered, and the findings behind a refusal.
 */
export function KeetaOutcomeNotice({
    outcome,
    keetaCode,
    keetaMessage,
    issues = [],
    detail,
    testId,
}: KeetaOutcomeNoticeProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const hasKeetaCode = keetaCode !== undefined && keetaCode !== null;
    return (
        <Alert severity={outcomeSeverity(outcome)} data-testid={testId}>
            <AlertTitle>{t(outcomeLabelKey(outcome), { outcome })}</AlertTitle>
            {detail && <Typography variant="body2">{detail}</Typography>}
            {keetaMessage && (
                <Typography variant="body2">
                    {hasKeetaCode
                        ? t("keetaAnswer", { code: keetaCode, message: keetaMessage })
                        : t("keetaAnswerNoCode", { message: keetaMessage })}
                </Typography>
            )}
            <KeetaIssueList issues={issues} />
        </Alert>
    );
}
