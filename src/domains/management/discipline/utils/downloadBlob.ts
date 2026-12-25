import { isCrewShell } from "../../../../shared/platform/crewShell";
import { openFileInCrewShell } from "../../../../shared/platform/saveFile";

/** How long the object URL outlives the click: Safari reads it after click() returns. */
export const DOWNLOAD_URL_LIFETIME_MS = 60_000;

export async function downloadBlob(blob: Blob, filename: string): Promise<void> {
    if (isCrewShell()) {
        await openFileInCrewShell(blob, filename);
        return;
    }
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    link.rel = "noopener";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    // Revoking right after click() cancels the download in Safari, which starts it asynchronously.
    // Still revoked in the end: object URLs are heap that never frees itself, and on an all-day
    // tablet shift these add up.
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), DOWNLOAD_URL_LIFETIME_MS);
}
