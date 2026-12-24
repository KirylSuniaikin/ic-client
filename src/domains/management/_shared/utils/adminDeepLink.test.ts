import { describe, it, expect } from "@jest/globals";
import { parseAdminDeepLink, parseOptionalId, withoutAdminDeepLink } from "./adminDeepLink";

const parse = (query: string): ReturnType<typeof parseAdminDeepLink> => parseAdminDeepLink(new URLSearchParams(query));

describe("parseAdminDeepLink", () => {
    it("reads every link the backend sends", () => {
        expect(parse("open=salary-slips")).toEqual({ kind: "salary-slips", month: undefined });
        expect(parse("open=discipline")).toEqual({ kind: "discipline", violationId: undefined });
        expect(parse("open=discipline-review&violationId=12&staffId=7"))
            .toEqual({ kind: "discipline-review", violationId: 12, staffId: 7 });
        expect(parse("open=shift&branchId=2e8c35f7-d75e-4442-b496-cbb929842c10"))
            .toEqual({ kind: "shift", branchId: "2e8c35f7-d75e-4442-b496-cbb929842c10" });
        expect(parse("open=shifts&branchId=b1&date=2026-12-21"))
            .toEqual({ kind: "shifts", branchId: "b1", date: "2026-12-21" });
    });

    it("keeps a review link without ids, and drops a bad id", () => {
        expect(parse("open=discipline-review&violationId=abc"))
            .toEqual({ kind: "discipline-review", violationId: undefined, staffId: undefined });
    });

    it("ignores a malformed date but keeps the branch", () => {
        expect(parse("open=shifts&branchId=b1&date=21.12.2026")).toEqual({ kind: "shifts", branchId: "b1", date: undefined });
    });

    it.each(["", "open=nonsense", "open=shift", "open=shifts&branchId=%20"])("returns null for %p", (query) => {
        expect(parse(query)).toBeNull();
    });
});

describe("parseOptionalId", () => {
    it.each([[null, undefined], ["", undefined], ["  ", undefined], ["0", undefined], ["-3", undefined], ["1.5", undefined], ["42", 42]])(
        "%p -> %p", (raw, expected) => {
            expect(parseOptionalId(raw)).toBe(expected);
        });
});

describe("parseAdminDeepLink — the item a personal link names", () => {
    it("reads the salary slip month", () => {
        expect(parse("open=salary-slips&month=2026-11")).toEqual({ kind: "salary-slips", month: "2026-11" });
    });

    it.each(["2026-13", "2026-00", "2026-1", "11-2026", "2026-11-01", "", "x"])(
        "drops an invalid month %p and keeps the list", (month) => {
            expect(parse(`open=salary-slips&month=${month}`)).toEqual({ kind: "salary-slips", month: undefined });
        });

    it("reads the discipline violation id", () => {
        expect(parse("open=discipline&violationId=31")).toEqual({ kind: "discipline", violationId: 31 });
    });

    it.each(["0", "-3", "1.5", "abc", ""])("drops an invalid violation id %p and keeps the profile", (id) => {
        expect(parse(`open=discipline&violationId=${id}`)).toEqual({ kind: "discipline", violationId: undefined });
    });
});

describe("withoutAdminDeepLink", () => {
    it("drops only the link's parameters", () => {
        const next = withoutAdminDeepLink(new URLSearchParams("open=shifts&branchId=b&date=2026-12-21&violationId=1&staffId=2&month=2026-11&keep=1"));
        expect(next.toString()).toBe("keep=1");
    });
});
