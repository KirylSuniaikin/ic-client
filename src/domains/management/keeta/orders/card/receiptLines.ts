const ESC = "\x1B";
const GS = "\x1D";
/** ESC ! n: the double-height and double-width bits. */
const DOUBLE_SIZE_BITS = 0x30;
const BOLD_BIT = 0x08;

export interface ReceiptSegment {
    text: string;
    /** White on black, as the printer's reverse-video mode prints it. */
    inverted: boolean;
}

export interface ReceiptLine {
    segments: ReceiptSegment[];
    large: boolean;
    bold: boolean;
}

function isBlank(line: ReceiptLine): boolean {
    return line.segments.every(segment => segment.text.trim() === "");
}

/**
 * Reads the ticket text the printer gets into lines to show on screen. Runs of blank lines, which only feed the
 * paper, become one, and none is left at either end.
 */
export function parseReceipt(ticket: string): ReceiptLine[] {
    const lines: ReceiptLine[] = [];
    let segments: ReceiptSegment[] = [];
    let text = "";
    let inverted = false;
    let mode = 0;

    const endSegment = (): void => {
        if (text !== "") segments.push({ text, inverted });
        text = "";
    };

    for (let i = 0; i < ticket.length; i++) {
        const char = ticket[i];
        if (char === ESC) {
            const command = ticket[i + 1];
            if (command === "!") mode = ticket.charCodeAt(i + 2);
            // ESC @ (reset) has no argument; ESC ! and ESC a have one.
            i += command === "@" ? 1 : 2;
        } else if (char === GS) {
            // GS B n, the only GS command on the ticket.
            endSegment();
            inverted = ticket.charCodeAt(i + 2) === 1;
            i += 2;
        } else if (char === "\n") {
            endSegment();
            lines.push({ segments, large: (mode & DOUBLE_SIZE_BITS) !== 0, bold: (mode & BOLD_BIT) !== 0 });
            segments = [];
        } else {
            text += char;
        }
    }

    const spaced = lines.filter((line, index) => !isBlank(line) || (index > 0 && !isBlank(lines[index - 1])));
    if (spaced.length > 0 && isBlank(spaced[0])) spaced.shift();
    if (spaced.length > 0 && isBlank(spaced[spaced.length - 1])) spaced.pop();
    return spaced;
}
