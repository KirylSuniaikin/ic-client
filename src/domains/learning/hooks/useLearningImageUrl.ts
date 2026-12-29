import { useEffect, useState } from "react";
import { useAuthImageUrl } from "../../../shared/hooks/useAuthImageUrl";

/** Stored lesson media come back as full addresses on the media CDN; anything else is an API path that needs the session. */
export function isDirectMediaUrl(path: string): boolean {
    return /^https?:\/\//i.test(path);
}

export interface LearningImageUrl {
    /** What an `<img src>` or a video `poster` can show, or null while loading, when missing or when it failed. */
    url: string | null;
    /** For the `<img>` showing `url`: a CDN address that does not load falls back like a failed fetch. */
    onError: () => void;
}

/**
 * A lesson picture's address. A CDN address is used as it is; an API path is fetched with the session and shown from an
 * object URL (revoked on cleanup), never `<img src="/api/...">`.
 */
export function useLearningImageUrl(path: string | null, fetchImage: (path: string) => Promise<Blob>): LearningImageUrl {
    const direct = path !== null && isDirectMediaUrl(path);
    const { url: fetched } = useAuthImageUrl<string>(path !== null && !direct, null, direct ? null : path, fetchImage);
    const [failedPath, setFailedPath] = useState<string | null>(null);
    useEffect(() => setFailedPath(null), [path]);
    const url = direct ? (failedPath === path ? null : path) : fetched;
    return { url, onError: () => setFailedPath(path) };
}
