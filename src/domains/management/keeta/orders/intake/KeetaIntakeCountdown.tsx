import { useMemo } from "react";
import { Typography } from "@mui/material";
import { usePreciseCountdown } from "../../../../../shared/hooks/usePreciseCountdown";
import { BRAND_RED } from "../../../../../shared/utils/theme";
import { toEpochMsBahrain } from "../../../../../shared/utils/timeUtils";
import { KEETA_TEXT_MUTED } from "../../components/keetaStyles";
import { formatCountdown } from "./intakeText";

interface KeetaIntakeCountdownProps {
    /** A server LocalDateTime (Bahrain time, no zone). */
    endsAt: string;
    /** Worded before the time is up, followed by the time left: "Auto-accept in" 3:41. */
    counting: string;
    /** Worded from zero on. */
    over: string;
    testId: string;
}

/**
 * One line of the card that counts down to a moment the server named. It ticks by itself each second, so
 * the rest of the card does not render with it.
 */
export function KeetaIntakeCountdown({ endsAt, counting, over, testId }: KeetaIntakeCountdownProps): JSX.Element | null {
    const endsAtMs = useMemo(() => toEpochMsBahrain(endsAt), [endsAt]);
    const msLeft = usePreciseCountdown(endsAtMs);

    // A time that cannot be read says nothing, rather than claiming that the moment has passed.
    if (!Number.isFinite(msLeft)) return null;

    const isOver = msLeft <= 0;
    return (
        <Typography
            variant="body2"
            data-testid={testId}
            sx={{ color: isOver ? BRAND_RED : KEETA_TEXT_MUTED, fontWeight: isOver ? 700 : 500 }}
        >
            {isOver ? over : `${counting} ${formatCountdown(msLeft)}`}
        </Typography>
    );
}
