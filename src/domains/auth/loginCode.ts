// A workstation (shared kitchen tablet) signs in with the 6-digit code the server generated for it.
export const LOGIN_CODE_LENGTH = 6;

// Arabic-Indic (U+0660-0669) and Extended Arabic-Indic (U+06F0-06F9) digits, which an Arabic
// keyboard types, are folded to ASCII so the code still matches what the server stored.
const EASTERN_DIGIT_RANGES: ReadonlyArray<readonly [number, number]> = [
    [0x0660, 0x0669],
    [0x06f0, 0x06f9],
];

function toAsciiDigit(char: string): string {
    const code = char.charCodeAt(0);
    const range = EASTERN_DIGIT_RANGES.find(([start, end]) => code >= start && code <= end);
    return range ? String(code - range[0]) : char;
}

// Keeps digits only, at most six: pasted "042 195" or "042-195" becomes "042195".
export function sanitizeLoginCode(raw: string): string {
    return Array.from(raw, toAsciiDigit).join("").replace(/[^0-9]/g, "").slice(0, LOGIN_CODE_LENGTH);
}

export function isCompleteLoginCode(code: string): boolean {
    return code.length === LOGIN_CODE_LENGTH && /^[0-9]+$/.test(code);
}
