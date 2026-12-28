import { describe, it, expect } from "@jest/globals";
import { localizedName } from "./localizedName";

describe("localizedName", () => {
    it("uses Arabic only on an Arabic screen that has an Arabic text", () => {
        expect(localizedName("Dough", "عجين", "ar")).toBe("عجين");
        expect(localizedName("Dough", "عجين", "ar-BH")).toBe("عجين");
        expect(localizedName("Dough", "عجين", "en")).toBe("Dough");
        expect(localizedName("Dough", null, "ar")).toBe("Dough");
        expect(localizedName("Dough", "  ", "ar")).toBe("Dough");
    });
});
