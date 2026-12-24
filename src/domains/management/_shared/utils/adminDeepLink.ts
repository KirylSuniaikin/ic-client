/**
 * `?open=` links into the /admin page, sent as `data.path` by IC Crew push notifications (see
 * CREW_PUSH_CONTRACT.md). Management pages open in-state inside the one /admin route, so the page
 * reads the link, opens the matching view and clears the parameters.
 */
export type AdminDeepLink =
    // month (YYYY-MM) names the slip to open; without it the list opens.
    | { kind: "salary-slips"; month: string | undefined }
    // violationId names the violation to open; without it the profile opens.
    | { kind: "discipline"; violationId: number | undefined }
    // staffId is optional: without it there is no way to tell whose record holds the violation.
    | { kind: "discipline-review"; violationId: number | undefined; staffId: number | undefined }
    | { kind: "shift"; branchId: string }
    | { kind: "shifts"; branchId: string; date: string | undefined };

/** Every parameter an `open=` link may carry; all are removed once the link is handled. */
export const ADMIN_DEEP_LINK_PARAMS: readonly string[] = ["open", "branchId", "date", "violationId", "staffId", "month"];

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

// Same rule as the Telegram task link: a malformed or stale link falls back to the normal landing,
// so an absent or invalid id is undefined, never thrown. Blank input is rejected explicitly because
// Number("") is 0, and only a positive integer is a valid database id.
export function parseOptionalId(raw: string | null): number | undefined {
    if (raw === null) return undefined;
    if (raw.trim().length === 0) return undefined;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function nonBlank(raw: string | null): string | undefined {
    return raw !== null && raw.trim().length > 0 ? raw.trim() : undefined;
}

/** null when there is no `open=` link, or it names nothing this app knows. */
export function parseAdminDeepLink(params: URLSearchParams): AdminDeepLink | null {
    const branchId = nonBlank(params.get("branchId"));
    switch (params.get("open")) {
        case "salary-slips": {
            const month = nonBlank(params.get("month"));
            return { kind: "salary-slips", month: month !== undefined && MONTH_PATTERN.test(month) ? month : undefined };
        }
        case "discipline":
            return { kind: "discipline", violationId: parseOptionalId(params.get("violationId")) };
        case "discipline-review":
            return {
                kind: "discipline-review",
                violationId: parseOptionalId(params.get("violationId")),
                staffId: parseOptionalId(params.get("staffId")),
            };
        case "shift":
            return branchId === undefined ? null : { kind: "shift", branchId };
        case "shifts": {
            if (branchId === undefined) return null;
            const date = nonBlank(params.get("date"));
            return { kind: "shifts", branchId, date: date !== undefined && DATE_PATTERN.test(date) ? date : undefined };
        }
        default:
            return null;
    }
}

/** True when the URL carries an `open=` link at all, handled or not. */
export function hasAdminDeepLink(params: URLSearchParams): boolean {
    return params.has("open");
}

export function withoutAdminDeepLink(params: URLSearchParams): URLSearchParams {
    const next = new URLSearchParams(params);
    ADMIN_DEEP_LINK_PARAMS.forEach((name) => next.delete(name));
    return next;
}
