import { describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaSendNotes } from "./KeetaSendResult";
import { photoNoteLines } from "../../utils/aggregators";
import { makeIssue } from "../../../keeta/keetaFixtures.testutil";

/** The English sentences of spec §5, one per code, as the owner reads them after the product name. */
const PHOTO_SENTENCES: Array<[string, string]> = [
    ["PHOTO_DOWNLOAD_FAILED", "Its photo could not be downloaded, so the photo on Keeta was not changed."],
    ["PHOTO_TOO_LARGE", "Its photo is larger than 15 MB, so the photo on Keeta was not changed."],
    ["PHOTO_UNSUPPORTED_FORMAT", "Its photo is not a JPEG or PNG, so the photo on Keeta was not changed."],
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
