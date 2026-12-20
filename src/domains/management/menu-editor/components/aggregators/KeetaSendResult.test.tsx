import { describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaSendNotes } from "./KeetaSendResult";
import { photoNoteLines, photoResultLines } from "../../utils/aggregators";
import { makeIssue, makePhotoResult } from "../../../keeta/keetaFixtures.testutil";

/** The English sentences of spec §5, one per code, as the owner reads them after the product name. */
const PHOTO_SENTENCES: Array<[string, string]> = [
    ["PHOTO_DOWNLOAD_FAILED", "Its photo could not be downloaded, so the photo on Keeta was not changed."],
    ["PHOTO_TOO_LARGE", "Its photo is larger than 15 MB, so the photo on Keeta was not changed."],
    ["PHOTO_UNSUPPORTED_FORMAT", "Its photo is not a JPEG, PNG or WebP, so the photo on Keeta was not changed."],
    ["PHOTO_NOT_PREPARED", "Its photo could not be prepared for Keeta, so the photo on Keeta was not changed."],
    ["PHOTO_UPLOAD_REJECTED", "Keeta refused its photo, so the photo on Keeta was not changed."],
    ["PHOTO_UPLOAD_UNREACHABLE", "Keeta could not be reached to upload its photo, so the photo on Keeta was not changed. Try sending again later."],
    ["PHOTO_SOURCE_SMALL", "Its photo is smaller than Keeta's minimum, so it was enlarged and may look blurry."],
    ["SOMETHING_NEW", "Something went wrong with its photo, so the photo on Keeta may not have changed."],
];

function renderOpenNotes(issues: Parameters<typeof photoNoteLines>[0]): HTMLElement {
    render(<KeetaSendNotes lines={photoNoteLines(issues)} testId="notes" toggleTestId="notes-toggle" />);
    fireEvent.click(screen.getByTestId("notes-toggle"));
    return screen.getByTestId("notes");
}

function lineTexts(notes: HTMLElement): string[] {
    return within(notes).getAllByRole("listitem").map(line => line.textContent ?? "");
}

describe("KeetaSendNotes: photo warnings", () => {
    it.each(PHOTO_SENTENCES)("renders %s as the product name and its sentence, without the code", (code, sentence) => {
        const notes = renderOpenNotes([makeIssue({ code, message: "no separator here", itemName: "Coca Cola", menuItemGroupId: 31 })]);

        expect(lineTexts(notes)).toEqual([`Coca Cola — ${sentence}`]);
        expect(notes.textContent).not.toContain(code);
        expect(within(notes).getByText("Coca Cola").tagName).toBe("STRONG");
    });

    it.each([
        ["a null Keeta message", "Keeta refused the photo (code 5): null"],
        ["a blank Keeta message", "Keeta refused the photo (code 5): "],
        ["no separator", "oops"],
    ])("renders the plain rejected sentence for %s, with no quote and no Keeta code", (_label, message) => {
        const notes = renderOpenNotes([makeIssue({ code: "PHOTO_UPLOAD_REJECTED", message, itemName: "Coca Cola", menuItemGroupId: 31 })]);

        expect(lineTexts(notes)).toEqual(["Coca Cola — Keeta refused its photo, so the photo on Keeta was not changed."]);
        expect(notes.textContent).not.toContain("(code 5)");
    });

    it("quotes Keeta's message verbatim, without escaping its characters twice", () => {
        const message = 'Keeta refused the photo (code 107000711): size < 600 & "ratio" isn\'t 4/3';

        const notes = renderOpenNotes([makeIssue({ code: "PHOTO_UPLOAD_REJECTED", message, itemName: "Coca Cola", menuItemGroupId: 31 })]);

        expect(lineTexts(notes)).toEqual([
            'Coca Cola — Keeta refused its photo: "size < 600 & "ratio" isn\'t 4/3". The photo on Keeta was not changed.',
        ]);
        expect(notes.textContent).not.toContain("&amp;");
        expect(notes.textContent).not.toContain("107000711");
    });

    it("counts every line in the toggle label", () => {
        render(
            <KeetaSendNotes
                lines={photoNoteLines([makeIssue({ code: "PHOTO_TOO_LARGE" }), makeIssue({ code: "PHOTO_SOURCE_SMALL" }), makeIssue({ code: "PHOTO_NOT_PREPARED" })])}
                toggleTestId="notes-toggle"
            />
        );

        expect(screen.getByTestId("notes-toggle").textContent).toBe("Show notes (3)");
    });
});

describe("KeetaSendNotes: photo results", () => {
    function renderResults(results: Parameters<typeof photoResultLines>[0]): HTMLElement {
        render(<KeetaSendNotes lines={photoResultLines(results)} testId="notes" toggleTestId="notes-toggle" />);
        fireEvent.click(screen.getByTestId("notes-toggle"));
        return screen.getByTestId("notes");
    }

    it("prefixes a photo result with its outcome word", () => {
        const notes = renderResults([
            makePhotoResult({ itemName: "Margherita", outcome: "UPLOADED" }),
            makePhotoResult({ itemName: "Coca Cola", outcome: "UNCHANGED", reasonCode: "PHOTO_NONE" }),
            makePhotoResult({ itemName: "7Up", outcome: "FAILED", reasonCode: "PHOTO_TOO_LARGE" }),
        ]);

        expect(lineTexts(notes)).toEqual([
            "7Up — Failed: Its photo is larger than 15 MB, so the photo on Keeta was not changed.",
            "Margherita — Uploaded: The new photo is on Keeta.",
            "Coca Cola — Unchanged: No photo is set on the menu item.",
        ]);
    });

    it("stamps the outcome and the code on the line, never in its text", () => {
        const notes = renderResults([makePhotoResult({ itemName: "Pepsi", outcome: "FAILED", reasonCode: "PHOTO_NOT_AN_IMAGE", reason: "HTML" })]);

        const [line] = within(notes).getAllByRole("listitem");

        expect(line.getAttribute("data-photo-outcome")).toBe("FAILED");
        expect(line.getAttribute("data-issue-code")).toBe("PHOTO_NOT_AN_IMAGE");
        expect(line.textContent).not.toContain("PHOTO_");
    });
});
