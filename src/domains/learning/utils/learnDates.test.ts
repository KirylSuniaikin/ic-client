import { describe, it, expect } from "@jest/globals";
import { formatLearnDate, formatLearnDateTime } from "./learnDates";

describe("learnDates", () => {
    it("shows an instant in the restaurant's zone, 24 h", () => {
        // 21:30 UTC is 00:30 the next day in Bahrain (UTC+3).
        expect(formatLearnDateTime("2026-12-19T21:30:00Z")).toBe("20/12/2026 00:30");
        expect(formatLearnDate("2026-12-19T21:30:00Z")).toBe("20/12/2026");
    });

    it("returns an unparsable value unchanged", () => {
        expect(formatLearnDateTime("soon")).toBe("soon");
        expect(formatLearnDate("soon")).toBe("soon");
    });
});
