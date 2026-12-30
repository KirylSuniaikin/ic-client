import { BASE_URL } from "./client";
import {
    applyClientPlatform,
    CLIENT_PLATFORM_CREW_VERSION_GATE,
    CLIENT_PLATFORM_KITCHEN_VERSION_GATE,
} from "./clientPlatform";
import { getStaffShell, STAFF_SHELL_VERSION } from "../platform/staffShell";

export type VersionStatus = "OK" | "UPDATE_AVAILABLE" | "UPDATE_REQUIRED";

export interface AppVersionStatusResponse {
    status: VersionStatus;
    latestVersion: string | null;
    minSupportedVersion: string | null;
    storeUrl: string | null;
    /** App Store page for the iPhone build. Servers older than IC Crew 1.1.1 do not send it. */
    iosStoreUrl: string | null;
    /** What the latest version brings, one line each; empty when the server sent none. */
    whatsNew: string[];
}

export class AppVersionCheckError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "AppVersionCheckError";
    }
}

export const APP_VERSION_HEADER: string = "X-App-Version";

function isVersionStatus(value: unknown): value is VersionStatus {
    return value === "OK" || value === "UPDATE_AVAILABLE" || value === "UPDATE_REQUIRED";
}

function nullableString(value: unknown, field: string): string | null {
    if (value === null || value === undefined) return null;
    if (typeof value === "string") return value;
    throw new AppVersionCheckError(`Malformed app-version response: ${field} is not a string`);
}

// Only decoration for the popup, so a malformed value is dropped instead of failing the version check.
function stringList(value: unknown): string[] {
    return Array.isArray(value) ? value.filter((line): line is string => typeof line === "string") : [];
}

function parseResponse(body: unknown): AppVersionStatusResponse {
    if (typeof body !== "object" || body === null) {
        throw new AppVersionCheckError("Malformed app-version response: not an object");
    }
    const record: Record<string, unknown> = { ...body };
    const status = record.status;
    if (!isVersionStatus(status)) {
        throw new AppVersionCheckError("Malformed app-version response: unknown status");
    }
    return {
        status,
        latestVersion: nullableString(record.latestVersion, "latestVersion"),
        minSupportedVersion: nullableString(record.minSupportedVersion, "minSupportedVersion"),
        storeUrl: nullableString(record.storeUrl, "storeUrl"),
        iosStoreUrl: nullableString(record.iosStoreUrl, "iosStoreUrl"),
        whatsNew: stringList(record.whatsNew),
    };
}

// Plain fetch, not authFetch: the endpoint is public, and authFetch retries and redirects on 401.
export async function fetchAppVersionStatus(signal?: AbortSignal): Promise<AppVersionStatusResponse> {
    const headers = new Headers();
    const shell = getStaffShell() ?? "kitchen";
    applyClientPlatform(headers, shell === "crew" ? CLIENT_PLATFORM_CREW_VERSION_GATE : CLIENT_PLATFORM_KITCHEN_VERSION_GATE);
    headers.set(APP_VERSION_HEADER, STAFF_SHELL_VERSION[shell]);
    const response = await fetch(`${BASE_URL}/app-version`, { method: "GET", headers, signal });
    if (!response.ok) {
        throw new AppVersionCheckError(`app-version check failed with HTTP ${response.status}`);
    }
    let body: unknown;
    try {
        body = await response.json();
    } catch (error) {
        throw new AppVersionCheckError(`Malformed app-version response: ${String(error)}`);
    }
    return parseResponse(body);
}
