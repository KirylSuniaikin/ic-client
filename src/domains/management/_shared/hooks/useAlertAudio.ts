import { useEffect, useRef } from 'react';
import alertSound from '../../../../assets/audio/alert2.mp3';
import { logger } from '../../../../shared/utils/logger';
import { useOrderSoundMuted } from '../utils/orderSound';

export type UseAlertAudioResult = {
    stopSound: () => void;
};

// A WebSocket frame can set alertOrder/editedOrder the instant the socket (re)connects — including
// right after page load, before the staff member has clicked anything on /admin. Browsers reject
// unsolicited audio.play() in that case (autoplay policy); that's expected, not a bug, so it's
// caught and logged rather than left as an unhandled rejection (which would otherwise reach the
// app's global error reporter and alert on a known, non-actionable browser restriction).
function playSafely(audio: HTMLAudioElement): void {
    audio.play().catch(err => {
        logger.debug('Alert sound blocked by the browser (likely no user interaction yet):', err);
    });
}

// The triggers are any object: the sound plays again each time a different one arrives. The board passes the
// order of its alert; the Keeta intake passes the newest order waiting for Accept.
// A device whose order sound is switched off in Config stays silent for both.
export function useAlertAudio(alertTrigger: object | null, editedTrigger: object | null): UseAlertAudioResult {
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const muted = useOrderSoundMuted();
    const mutedRef = useRef(muted);
    mutedRef.current = muted;

    useEffect(() => { audioRef.current = new Audio(alertSound); audioRef.current.loop = true; }, []);
    useEffect(() => {
        if (!alertTrigger || !audioRef.current || mutedRef.current) return;
        audioRef.current.currentTime = 0;
        playSafely(audioRef.current);
    }, [alertTrigger]);
    useEffect(() => {
        if (!editedTrigger || !audioRef.current || mutedRef.current) return;
        audioRef.current.currentTime = 0;
        playSafely(audioRef.current);
    }, [editedTrigger]);
    // Muting while it rings stops it at once; switching back on waits for the next order.
    useEffect(() => {
        if (!muted || !audioRef.current) return;
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
    }, [muted]);

    const stopSound = (): void => {
        if (!audioRef.current) return;
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
    };

    return { stopSound };
}
