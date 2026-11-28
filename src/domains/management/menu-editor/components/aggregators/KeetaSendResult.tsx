import * as React from "react";
import { useState } from "react";
import { Alert, AlertTitle, Box, Button, Collapse } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import { useTranslation } from "react-i18next";
import type { SendNoteLine, SendProblemLine } from "../../utils/aggregators";

// The same list styling as KeetaIssueList, so a Send's findings read like every other Keeta finding.
const LIST_SX: SxProps<Theme> = { m: 0, mt: 0.5, pl: 2.5, fontSize: "0.85rem" };

/**
 * Why a Send stopped, in sentences that name the product. Keeta's code never shows: it stays in
 * `data-issue-code` (and in the sync history) for whoever has to look it up.
 */
export function KeetaSendProblems({ lines, testId }: { lines: readonly SendProblemLine[]; testId?: string }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const unnamed = t("aggregators.problems.unnamed");

    return (
        <Alert severity="error" data-testid={testId}>
            <AlertTitle>{t("aggregators.problems.title")}</AlertTitle>
            <Box component="ul" sx={LIST_SX}>
                {lines.map((line, index) => (
                    <li
                        key={`${line.code}-${line.menuItemGroupId ?? ""}-${index}`}
                        data-issue-code={line.code}
                        data-menu-item-group-id={line.menuItemGroupId === null ? "" : String(line.menuItemGroupId)}
                    >
                        {t(line.key, { name: line.name ?? unnamed })}
                    </li>
                ))}
            </Box>
        </Alert>
    );
}

/**
 * What Keeta or the photo prep noted on a Send that went through, folded away: they do not stop anything, so
 * they stay out of the way until asked for. The messages are verbatim (they may quote Keeta's code).
 */
export function KeetaSendNotes({
    lines,
    testId,
    toggleTestId,
}: {
    lines: readonly SendNoteLine[];
    /** On the list, which is mounted only while open. */
    testId?: string;
    toggleTestId?: string;
}): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const [expanded, setExpanded] = useState(false);

    return (
        <Box>
            <Button
                size="small"
                onClick={() => setExpanded(open => !open)}
                aria-expanded={expanded}
                sx={{ textTransform: "none", px: 0 }}
                data-testid={toggleTestId}
            >
                {expanded ? t("aggregators.notes.hide") : t("aggregators.notes.show", { total: lines.length })}
            </Button>
            <Collapse in={expanded} unmountOnExit>
                <Box component="ul" sx={LIST_SX} data-testid={testId}>
                    {lines.map((line, index) => (
                        <li key={`${line.name ?? ""}-${index}`}>
                            {line.name !== null && <strong>{line.name}</strong>}
                            {line.name !== null ? ` — ${line.message}` : line.message}
                        </li>
                    ))}
                </Box>
            </Collapse>
        </Box>
    );
}
