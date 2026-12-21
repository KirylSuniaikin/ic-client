// task-spec.md §8. The header is unauthenticated and client-supplied — analytics only,
// never a source of authorization (mirrors the backend's ClientApp/OrderSource javadoc).
export const CLIENT_PLATFORM_HEADER = "X-Client-Platform";
export const CLIENT_PLATFORM_WEB = "web";
export const CLIENT_PLATFORM_KIOSK_WEB = "kiosk-web";
// Sent ONLY on GET /api/app-version by the Kitchen shell. Every other request keeps "web" because
// orders.source analytics depend on it. Open question for the owner/backend (task-spec §13.2).
export const CLIENT_PLATFORM_KITCHEN_VERSION_GATE: string = "kitchen";
export const CLIENT_PLATFORM_CREW_VERSION_GATE: string = "crew";

// Every call site already builds `new Headers(init?.headers)`, so this composes at the
// Headers level rather than mutating a plain RequestInit.
export function applyClientPlatform(headers: Headers, value: string = CLIENT_PLATFORM_WEB): void {
    headers.set(CLIENT_PLATFORM_HEADER, value);
}
