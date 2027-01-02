import { logger } from "../../../../shared/utils/logger";
import {useEffect, useRef, useState} from "react";
import alertSound from "../../../../assets/audio/close-shift-alert-blr.mp3";
import dayjs from "dayjs";
import {getClosingTime} from "../utils/getClosingTime";
import {closingReminderSound} from "../../_shared/utils/deviceSounds";


export default function useClosingAlarm(audioAllowed: boolean): void {
    const playedRef = useRef(false);
    const [audioRef] = useState(() => new Audio(alertSound));

    useEffect(() => {
        if (!audioAllowed) return;

        const interval = setInterval(() => {
            const now = dayjs().tz("Asia/Bahrain");
            const closingTime = getClosingTime(now);
            if (!closingTime) return;

            const alarmTime = closingTime.subtract(2, "hour");

            const diff = Math.abs(now.diff(alarmTime, "minute"));

            // Read when it is due: a device muted in Config skips it, and unmuting needs no reload.
            if (diff < 1 && !playedRef.current && !closingReminderSound.isMuted()) {
                audioRef.loop = false;
                audioRef.play().then(() => {
                    playedRef.current = true;
                    logger.debug("⏰ Alarm triggered");
                }).catch(logger.error);
            }

            if (now.hour() === 6 && now.minute() === 0) {
                playedRef.current = false;
            }

        }, 30 * 1000);

        return () => clearInterval(interval);
    }, [audioAllowed, audioRef]);
}
