/** Thrown when the caller aborts the upload; not a failure to show. */
export class UploadAbortedError extends Error {
    constructor() {
        super("The upload was cancelled");
        this.name = "UploadAbortedError";
    }
}

/**
 * The only browser-to-storage upload: one PUT of the file to a presigned URL, with progress. It must NOT carry the staff
 * Authorization header (the signature is in the URL), so it does not use authFetch. `headers` are exactly the signed ones.
 */
export function putToPresignedUrl(
    url: string,
    headers: Record<string, string>,
    file: Blob,
    onProgress: (fraction: number) => void,
    signal: AbortSignal,
): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        if (signal.aborted) {
            reject(new UploadAbortedError());
            return;
        }
        const request = new XMLHttpRequest();
        request.open("PUT", url);
        Object.entries(headers).forEach(([name, value]) => request.setRequestHeader(name, value));
        request.upload.onprogress = (event: ProgressEvent) => {
            if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
        };
        request.onload = () => {
            if (request.status >= 200 && request.status < 300) {
                onProgress(1);
                resolve();
            } else {
                reject(new Error(`The upload was refused (HTTP ${request.status})`));
            }
        };
        request.onerror = () => reject(new Error("The upload failed. Check the connection and try again."));
        request.onabort = () => reject(new UploadAbortedError());
        signal.addEventListener("abort", () => request.abort(), { once: true });
        request.send(file);
    });
}
