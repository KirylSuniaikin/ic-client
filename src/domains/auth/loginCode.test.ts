import { describe, it, expect } from "@jest/globals";
import { LOGIN_CODE_LENGTH, isCompleteLoginCode, sanitizeLoginCode } from "./loginCode";

describe("sanitizeLoginCode", () => {
    it.each([
        ["042195", "042195"],
        ["042 195", "042195"],
        ["04-21-95", "042195"],
        ["abc123", "123"],
        ["1234567890", "123456"],
        ["", ""],
        ["٠٤٢١٩٥", "042195"],
        ["۰۴۲۱۹۵", "042195"],
    ])("turns %p into %p", (raw: string, expected: string) => {
        expect(sanitizeLoginCode(raw)).toBe(expected);
    });

    it("never returns more than the code length", () => {
        expect(sanitizeLoginCode("9".repeat(20))).toHaveLength(LOGIN_CODE_LENGTH);
    });
});

describe("isCompleteLoginCode", () => {
    it.each([
        ["042195", true],
        ["000000", true],
        ["04219", false],
        ["0421955", false],
        ["04219a", false],
        ["", false],
    ])("%p -> %p", (code: string, expected: boolean) => {
        expect(isCompleteLoginCode(code)).toBe(expected);
    });
});
