import React from "react";
import type { useReceiptCapture } from "../receiptAi/useReceiptCapture";
import { AddPurchaseChooser } from "./AddPurchaseChooser";
import { CameraDrawer } from "./CameraDrawer";
import { ReceiptReadingSheet } from "./ReceiptReadingSheet";
import { ReceiptFailedPanel } from "./ReceiptFailedPanel";
import { SeveralInvoicesStep } from "./SeveralInvoicesStep";

type Props = { capture: ReturnType<typeof useReceiptCapture>; onManualEntry: () => void };

/** Renders whichever step of the photo flow is current. State lives in useReceiptCapture. */
export function ReceiptCaptureFlow({ capture: c, onManualEntry }: Props) {
    const failed = c.stage === "unreadable" || c.stage === "unavailable";
    return (
        <>
            <AddPurchaseChooser
                open={c.stage === "chooser"}
                message={c.message}
                onClose={c.close}
                onTakePhoto={c.openCamera}
                onFile={c.submitFile}
                onManual={() => { c.close(); onManualEntry(); }}
            />
            <CameraDrawer open={c.stage === "camera"} onClose={c.backToChooser} onCapture={c.submitFile} />
            <ReceiptReadingSheet open={c.stage === "reading"} photoUrl={c.photoUrl} onCancel={c.cancelReading} />
            <ReceiptFailedPanel
                open={failed}
                kind={c.stage === "unreadable" ? "unreadable" : "unavailable"}
                onRetake={c.openCamera}
                onRetry={c.retry}
                onChooseAnother={c.backToChooser}
                onManual={c.enterManually}
            />
            <SeveralInvoicesStep
                open={c.stage === "several"}
                invoices={c.extracted}
                onClose={c.close}
                onSave={(idx) => c.resolveSeveral(idx, false)}
                onMerge={(idx) => c.resolveSeveral(idx, true)}
            />
        </>
    );
}
