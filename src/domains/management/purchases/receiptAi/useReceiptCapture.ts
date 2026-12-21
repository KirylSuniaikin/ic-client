import { useCallback, useEffect, useRef, useState } from "react";
import { logger } from "../../../../shared/utils/logger";
import { extractPurchaseInvoices } from "../../../../shared/api/management";
import {
    ExtractedInvoiceTO,
    PrefilledPurchase,
    ReceiptAiUnavailableError,
    ReceiptUnreadableError,
} from "../types";
import { compressReceiptImage } from "./imageCompress";
import { mergeExtractedInvoices } from "./prefill";

export type CaptureStage =
    | "closed"
    | "chooser"
    | "camera"
    | "reading"
    | "unreadable"
    | "unavailable"
    | "several";

type Options = {
    /** The extracted invoices are ready: open the review editor with them. */
    onPrefill: (prefill: PrefilledPurchase) => void;
    /** Skip the AI: open the normal editor, the photo already pinned to its first invoice. */
    onManual: (photo: Blob | null) => void;
};

/**
 * Orchestrates "add a purchase from a photo": chooser -> (camera) -> compress -> extract -> either
 * straight to review, or a failure / several-invoices step. The compressed blob is kept for the
 * whole flow so "Try again" and "Enter manually" never need the user to pick the photo again.
 */
export function useReceiptCapture({ onPrefill, onManual }: Options) {
    const [stage, setStage] = useState<CaptureStage>("closed");
    const [message, setMessage] = useState<string | null>(null);
    const [photo, setPhoto] = useState<Blob | null>(null);
    const [photoUrl, setPhotoUrl] = useState<string | null>(null);
    const [extracted, setExtracted] = useState<ExtractedInvoiceTO[]>([]);
    const abortRef = useRef<AbortController | null>(null);
    const runRef = useRef(0);

    useEffect(() => {
        if (!photo) { setPhotoUrl(null); return; }
        const url = URL.createObjectURL(photo);
        setPhotoUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [photo]);

    useEffect(() => () => abortRef.current?.abort(), []);

    const reset = useCallback(() => {
        abortRef.current?.abort();
        runRef.current += 1;
        setPhoto(null);
        setExtracted([]);
        setMessage(null);
    }, []);

    const open = useCallback(() => { reset(); setStage("chooser"); }, [reset]);
    const close = useCallback(() => { reset(); setStage("closed"); }, [reset]);
    const openCamera = useCallback(() => { setMessage(null); setStage("camera"); }, []);
    const backToChooser = useCallback(() => { reset(); setStage("chooser"); }, [reset]);

    const extract = useCallback(async (blob: Blob) => {
        abortRef.current?.abort();
        const ctrl = new AbortController();
        abortRef.current = ctrl;
        const run = ++runRef.current;
        setStage("reading");
        try {
            const res = await extractPurchaseInvoices(blob, ctrl.signal);
            if (run !== runRef.current) return;
            const invoices = res?.invoices ?? [];
            if (invoices.length === 0) { setStage("unreadable"); return; }
            if (invoices.length === 1) {
                setStage("closed");
                onPrefill({ invoices, photo: blob });
                return;
            }
            setExtracted(invoices);
            setStage("several");
        } catch (e) {
            if (run !== runRef.current || ctrl.signal.aborted) return;
            if (e instanceof ReceiptUnreadableError) { setStage("unreadable"); return; }
            if (!(e instanceof ReceiptAiUnavailableError)) logger.error(e, "receipt extraction failed");
            setStage("unavailable");
        }
    }, [onPrefill]);

    /** A captured or picked file: validate + compress, then ask the AI. */
    const submitFile = useCallback(async (file: Blob) => {
        setMessage(null);
        try {
            const run = ++runRef.current;
            setStage("reading");
            const compressed = await compressReceiptImage(file);
            if (run !== runRef.current) return;
            setPhoto(compressed);
            await extract(compressed);
        } catch (e) {
            // Not an image / undecodable: nothing to send, so back to the chooser with the reason.
            setMessage(e instanceof Error ? e.message : "We couldn't use that file.");
            setStage("chooser");
        }
    }, [extract]);

    /** Re-sends the SAME blob; the user does not re-pick anything. */
    const retry = useCallback(() => { if (photo) void extract(photo); }, [photo, extract]);

    const cancelReading = useCallback(() => {
        abortRef.current?.abort();
        runRef.current += 1;
        setStage("chooser");
    }, []);

    const enterManually = useCallback(() => {
        const blob = photo;
        reset();
        setStage("closed");
        onManual(blob);
    }, [photo, reset, onManual]);

    /** `indexes` of the found invoices to keep; merged into one invoice when `merge`. */
    const resolveSeveral = useCallback((indexes: number[], merge: boolean) => {
        if (!photo) return;
        const picked = indexes.map(i => extracted[i]).filter(Boolean);
        if (picked.length === 0) return;
        const invoices = merge ? [mergeExtractedInvoices(picked)] : picked;
        setStage("closed");
        onPrefill({ invoices, photo });
    }, [photo, extracted, onPrefill]);

    return {
        stage, message, photo, photoUrl, extracted,
        open, close, openCamera, backToChooser, submitFile, retry, cancelReading, enterManually, resolveSeveral,
    };
}
