import { Capacitor, registerPlugin } from "@capacitor/core";
import { isCrewShell } from "./crewShell";

interface FileOpenerPlugin {
    open(options: { data: string; filename: string; mimeType: string }): Promise<void>;
}

let fileOpener: FileOpenerPlugin | null = null;

// Implemented by android-crew's FileOpenerPlugin.java. Registered on first use: no other shell has it.
function getFileOpener(): FileOpenerPlugin {
    fileOpener = fileOpener ?? registerPlugin<FileOpenerPlugin>("FileOpener");
    return fileOpener;
}

/** A browser can save a blob and IC Crew can open one; any other Android WebView can do neither. */
export function canSaveFiles(): boolean {
    return !Capacitor.isNativePlatform() || isCrewShell();
}

function toBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = reader.result;
            if (typeof result !== "string") {
                reject(new Error("Could not read the file"));
                return;
            }
            resolve(result.slice(result.indexOf(",") + 1));
        };
        reader.onerror = () => reject(reader.error ?? new Error("Could not read the file"));
        reader.readAsDataURL(blob);
    });
}

/** IC Crew only: hands the file to the phone's viewer, where it can also be saved or shared. */
export async function openFileInCrewShell(blob: Blob, filename: string): Promise<void> {
    await getFileOpener().open({
        data: await toBase64(blob),
        filename,
        mimeType: blob.type || "application/octet-stream",
    });
}
