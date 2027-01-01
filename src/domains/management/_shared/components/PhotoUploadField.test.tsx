import { jest, describe, it, expect, afterEach } from "@jest/globals";
import React, { useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";

import { PhotoUploadField } from "./PhotoUploadField";
import type { PhotoUploadFieldLabels, PhotoUploadFieldProps, PhotoUploadResult } from "./PhotoUploadField";
import { ADMIN_HAIRLINE, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "./adminStyles";

// Wording no screen uses, so a test can tell the field took every string from its props.
const LABELS: PhotoUploadFieldLabels = {
    upload: "Add a photo",
    replace: "Swap the photo",
    remove: "Drop the photo",
    useOriginal: "Keep it as it was",
    alt: "The item as customers see it",
    hint: "JPEG, PNG or WebP",
    requestFailed: "Could not reach the server",
};

const BUNDLED_PREVIEW = "/menuImages/Margherita-Pizza.webp";
const UPLOADED_PREVIEW = "https://img.example/menu-photos/7.webp";
const FILE = new File(["bytes"], "pizza.jpg", { type: "image/jpeg" });

// A throw that carries no readable message: an API error always has one, anything else may not.
const FAILURES_WITHOUT_A_MESSAGE: Array<[string, unknown]> = [
    ["a string", "boom"],
    ["undefined", undefined],
    ["a plain object that is not an Error", { message: "not an Error" }],
    ["an Error with an empty message", new Error("")],
];

// The two ways a remove can fail: by rejecting, and by throwing before it returns anything.
const FAILING_REMOVES: Array<[string, () => Promise<void> | void]> = [
    ["rejects", () => Promise.reject(new Error("Item 11 not found"))],
    [
        "throws at once",
        () => {
            throw new Error("Item 11 not found");
        },
    ],
];

interface Deferred<T> {
    promise: Promise<T>;
    resolve: (value: T) => void;
    reject: (reason: unknown) => void;
}

function deferred<T>(): Deferred<T> {
    let resolve: (value: T) => void = () => undefined;
    let reject: (reason: unknown) => void = () => undefined;
    const promise = new Promise<T>((onResolve, onReject) => {
        resolve = onResolve;
        reject = onReject;
    });
    return { promise, resolve, reject };
}

function fieldProps(overrides: Partial<PhotoUploadFieldProps> = {}): PhotoUploadFieldProps {
    return {
        previewUrl: null,
        sourceCaption: "No photo yet",
        labels: LABELS,
        onUpload: jest.fn<Promise<PhotoUploadResult>, [File, boolean]>(async () => ({ warnings: [] })),
        testId: "photo",
        ...overrides,
    };
}

function fieldElement(overrides: Partial<PhotoUploadFieldProps> = {}): React.JSX.Element {
    return <PhotoUploadField {...fieldProps(overrides)} />;
}

function renderField(overrides: Partial<PhotoUploadFieldProps> = {}): RenderResult {
    return render(fieldElement(overrides));
}

const accepting = (warnings: readonly string[] = []) => jest.fn<Promise<PhotoUploadResult>, [File, boolean]>(async () => ({ warnings }));

// Rejects with whatever it is given, so a test can throw what an API client would not.
const failingWith = (reason: unknown) => jest.fn<Promise<PhotoUploadResult>, [File, boolean]>(() => Promise.reject(reason));

function pendingUpload() {
    const pending = deferred<PhotoUploadResult>();
    return { pending, onUpload: jest.fn<Promise<PhotoUploadResult>, [File, boolean]>(() => pending.promise) };
}

function pendingRemove() {
    const pending = deferred<void>();
    return { pending, onRemove: jest.fn<Promise<void>, []>(() => pending.promise) };
}

/** A caller that adopts what happened, as the menu editor will: it passes the new preview and caption back down. */
function AdoptingParent({ initialPreview }: { initialPreview: string | null }): React.JSX.Element {
    const [previewUrl, setPreviewUrl] = useState<string | null>(initialPreview);
    const [caption, setCaption] = useState<string>(initialPreview === null ? "No photo yet" : "On our menu");
    return (
        <PhotoUploadField
            previewUrl={previewUrl}
            sourceCaption={caption}
            labels={LABELS}
            onUpload={async () => {
                setPreviewUrl(UPLOADED_PREVIEW);
                setCaption("Uploaded just now");
                return { warnings: [] };
            }}
            onRemove={() => {
                setPreviewUrl(null);
                setCaption("No photo yet");
            }}
            testId="photo"
        />
    );
}

function buttonByTestId(testId: string): HTMLButtonElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`${testId} is not a button`);
    return element;
}

const uploadButton = (): HTMLButtonElement => buttonByTestId("photo-upload");
const removeButton = (): HTMLButtonElement => buttonByTestId("photo-remove");

function inputElement(): HTMLInputElement {
    const element = screen.getByTestId("photo-input");
    if (!(element instanceof HTMLInputElement)) throw new Error("photo-input is not an input");
    return element;
}

function thumbElement(): HTMLImageElement {
    const element = screen.getByTestId("photo-thumb");
    if (!(element instanceof HTMLImageElement)) throw new Error("photo-thumb is not an image");
    return element;
}

function choose(file: File): void {
    fireEvent.change(inputElement(), { target: { files: [file] } });
}

/** Waits until neither button is held by a call in flight. */
async function untilIdle(): Promise<void> {
    await waitFor(() => expect(uploadButton().disabled).toBe(false));
}

/** Records what the field assigns to the input's `value`, because jsdom would swallow the reset of a file input. */
function recordValueAssignments(input: HTMLInputElement): string[] {
    const assigned: string[] = [];
    Object.defineProperty(input, "value", {
        configurable: true,
        get: () => "",
        set: (next: string) => {
            assigned.push(next);
        },
    });
    return assigned;
}

function isStyleRule(rule: CSSRule): rule is CSSStyleRule {
    return "selectorText" in rule;
}

/** The declarations emotion generated for an element; jsdom's computed style does not resolve all of them. */
function generatedRule(element: Element): CSSStyleDeclaration {
    const generatedClass = Array.from(element.classList).find(name => name.startsWith("css-"));
    if (generatedClass === undefined) throw new Error("the element has no generated style class");
    const selector = `.${generatedClass}`;
    for (const sheet of Array.from(document.styleSheets)) {
        for (const rule of Array.from(sheet.cssRules)) {
            if (isStyleRule(rule) && rule.selectorText === selector) return rule.style;
        }
    }
    throw new Error(`no style rule was generated for ${selector}`);
}

afterEach(() => {
    jest.restoreAllMocks();
});

describe("PhotoUploadField: what it shows", () => {
    it("offers only JPEG, PNG and WebP, through a hidden file input", () => {
        renderField();

        expect(inputElement().type).toBe("file");
        expect(inputElement().getAttribute("accept")).toBe("image/jpeg,image/png,image/webp");
        expect(inputElement().hidden).toBe(true);
    });

    it("shows the placeholder, the caption and the upload label, and no remove button, when there is no preview", () => {
        renderField({ onRemove: jest.fn<void, []>() });

        expect(screen.getByTestId("photo-placeholder")).toBeTruthy();
        expect(screen.queryByTestId("photo-thumb")).toBeNull();
        expect(screen.getByTestId("photo-source").textContent).toBe("No photo yet");
        expect(uploadButton().textContent).toBe("Add a photo");
        expect(screen.queryByTestId("photo-remove")).toBeNull();
    });

    it("puts the image icon in the placeholder, and shows no icon beside a thumbnail", () => {
        const { rerender } = renderField();

        expect(within(screen.getByTestId("photo-placeholder")).getByTestId("ImageRoundedIcon")).toBeTruthy();

        rerender(fieldElement({ previewUrl: UPLOADED_PREVIEW }));

        expect(screen.queryByTestId("ImageRoundedIcon")).toBeNull();
    });

    it("shows the thumbnail with the given source and alt text, and the replace label, when there is a preview", () => {
        renderField({ previewUrl: UPLOADED_PREVIEW, sourceCaption: "On our menu" });

        expect(thumbElement().getAttribute("src")).toBe(UPLOADED_PREVIEW);
        expect(thumbElement().getAttribute("alt")).toBe("The item as customers see it");
        expect(screen.queryByTestId("photo-placeholder")).toBeNull();
        expect(screen.getByTestId("photo-source").textContent).toBe("On our menu");
        expect(uploadButton().textContent).toBe("Swap the photo");
    });

    it.each([
        ["a relative path", BUNDLED_PREVIEW],
        ["an absolute link", UPLOADED_PREVIEW],
    ])("renders %s as the thumbnail", (_kind, previewUrl) => {
        renderField({ previewUrl });

        expect(thumbElement().getAttribute("src")).toBe(previewUrl);
    });

    it("shows the remove button, worded from the labels, only when onRemove is given", () => {
        const { rerender } = renderField({ previewUrl: UPLOADED_PREVIEW });

        expect(screen.queryByTestId("photo-remove")).toBeNull();

        rerender(fieldElement({ previewUrl: UPLOADED_PREVIEW, onRemove: jest.fn<void, []>() }));

        expect(removeButton().textContent).toBe("Drop the photo");
    });

    it("keeps the hint behind an info icon after the caption", async () => {
        renderField();

        const hint = screen.getByTestId("photo-hint");
        expect(screen.queryByText("JPEG, PNG or WebP")).toBeNull();
        fireEvent.mouseOver(within(hint).getByRole("img"));
        expect((await screen.findByRole("tooltip")).textContent).toBe("JPEG, PNG or WebP");
        expect(screen.getByTestId("photo-source").compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it("shows no hint when the labels have none", () => {
        renderField({ labels: { ...LABELS, hint: undefined } });

        expect(screen.queryByTestId("photo-hint")).toBeNull();
        expect(screen.getByTestId("photo-source")).toBeTruthy();
    });

    it("derives every test id from testId", () => {
        renderField({ testId: "item-photo", previewUrl: UPLOADED_PREVIEW, onRemove: jest.fn<void, []>() });

        for (const suffix of ["", "-thumb", "-source", "-hint", "-input", "-upload", "-remove"]) {
            expect(screen.getByTestId(`item-photo${suffix}`)).toBeTruthy();
        }
        expect(screen.queryByTestId("photo")).toBeNull();
        expect(screen.queryByTestId("photo-thumb")).toBeNull();
    });

    it("derives the placeholder test id from testId too", () => {
        renderField({ testId: "item-photo" });

        expect(screen.getByTestId("item-photo-placeholder")).toBeTruthy();
        expect(screen.queryByTestId("photo-placeholder")).toBeNull();
    });

    it("derives the test ids of its alerts from testId as well", async () => {
        const { rerender } = renderField({ testId: "item-photo", onUpload: accepting(["Not 4:3"]) });

        fireEvent.change(screen.getByTestId("item-photo-input"), { target: { files: [FILE] } });
        expect(await screen.findByTestId("item-photo-warnings")).toBeTruthy();

        rerender(fieldElement({ testId: "item-photo", onUpload: failingWith(new Error("Refused")) }));
        fireEvent.change(screen.getByTestId("item-photo-input"), { target: { files: [FILE] } });
        expect(await screen.findByTestId("item-photo-error")).toBeTruthy();
    });

    it("shows no alert and no spinner before anything has happened", () => {
        renderField({ previewUrl: UPLOADED_PREVIEW, onRemove: jest.fn<void, []>() });

        expect(screen.queryByRole("alert")).toBeNull();
        expect(screen.queryByRole("progressbar")).toBeNull();
        expect(uploadButton().disabled).toBe(false);
        expect(removeButton().disabled).toBe(false);
    });

    it("keeps the browser's broken image when a preview fails to load, with no fallback of its own", () => {
        renderField({ previewUrl: UPLOADED_PREVIEW });

        fireEvent.error(thumbElement());

        expect(thumbElement().getAttribute("src")).toBe(UPLOADED_PREVIEW);
        expect(window.getComputedStyle(thumbElement()).display).not.toBe("none");
        expect(screen.queryByTestId("photo-placeholder")).toBeNull();
        expect(screen.queryByRole("alert")).toBeNull();
    });
});

describe("PhotoUploadField: look", () => {
    it("draws the whole picture in a 112 px square, inside a hairline border", () => {
        renderField({ previewUrl: UPLOADED_PREVIEW });

        const rule = generatedRule(thumbElement());
        expect(rule.getPropertyValue("width")).toBe("112px");
        expect(rule.getPropertyValue("height")).toBe("112px");
        expect(rule.getPropertyValue("object-fit")).toBe("contain");
        expect(rule.getPropertyValue("border")).toBe(`1px solid ${ADMIN_HAIRLINE}`);
    });

    it("draws the placeholder in the same box, with a dashed hairline border and a muted icon", () => {
        renderField();

        const rule = generatedRule(screen.getByTestId("photo-placeholder"));
        expect(rule.getPropertyValue("width")).toBe("112px");
        expect(rule.getPropertyValue("height")).toBe("112px");
        expect(rule.getPropertyValue("border")).toBe(`1px dashed ${ADMIN_HAIRLINE}`);
        expect(rule.getPropertyValue("color")).toBe(ADMIN_TEXT_MUTED);
    });

    it("draws the caption in the admin text colour", () => {
        renderField();

        expect(generatedRule(screen.getByTestId("photo-source")).getPropertyValue("color")).toBe(ADMIN_TEXT);
    });

    it("draws both buttons as pills, Upload outlined and Remove in the error colour", () => {
        renderField({ previewUrl: UPLOADED_PREVIEW, onRemove: jest.fn<void, []>() });

        expect(generatedRule(uploadButton()).getPropertyValue("border-radius")).toBe("999px");
        expect(generatedRule(removeButton()).getPropertyValue("border-radius")).toBe("999px");
        expect(uploadButton().className).toContain("MuiButton-outlined");
        expect(removeButton().className).toContain("MuiButton-colorError");
    });

    it("shows a delete icon on the remove button", () => {
        renderField({ previewUrl: UPLOADED_PREVIEW, onRemove: jest.fn<void, []>() });

        expect(removeButton().querySelector("svg[data-testid='DeleteOutlineRoundedIcon']")).not.toBeNull();
        expect(within(removeButton()).queryByRole("progressbar")).toBeNull();
        expect(removeButton().textContent).toBe("Drop the photo");
    });
});

describe("PhotoUploadField: upload", () => {
    it("opens the file chooser when the upload button is pressed", () => {
        renderField();
        const opened = jest.fn<void, []>();
        inputElement().addEventListener("click", opened);

        fireEvent.click(uploadButton());

        expect(opened).toHaveBeenCalledTimes(1);
    });

    it("sends the chosen file to onUpload, once", async () => {
        const onUpload = accepting();
        renderField({ onUpload });

        choose(FILE);
        await untilIdle();

        expect(onUpload.mock.calls).toHaveLength(1);
        expect(onUpload.mock.calls[0]).toEqual([FILE, false]);
        expect(onUpload.mock.calls[0][0]).toBe(FILE);
    });

    it("takes the photo endpoint's whole answer as its upload result and reads only the warnings", async () => {
        // The shape POST /photos returns. Assigning it to onUpload is the check: it fails to compile if the
        // result type ever asks for more than the endpoint sends.
        const answer = { id: 7, url: UPLOADED_PREVIEW, contentType: "image/webp", sizeBytes: 48213, width: 800, height: 600, warnings: ["Not 4:3"] };
        const onUpload: PhotoUploadFieldProps["onUpload"] = async () => answer;
        renderField({ onUpload });

        choose(FILE);

        const alert = await screen.findByTestId("photo-warnings");
        expect(within(alert).getByText("Not 4:3")).toBeTruthy();
    });

    it("clears the file input as soon as a file is chosen, without waiting for the upload", () => {
        const { onUpload } = pendingUpload();
        renderField({ onUpload });
        const assigned = recordValueAssignments(inputElement());

        choose(FILE);

        expect(onUpload).toHaveBeenCalledTimes(1);
        expect(assigned).toEqual([""]);
    });

    it("calls onUpload again when the same file is chosen a second time", async () => {
        const onUpload = accepting();
        renderField({ onUpload });

        choose(FILE);
        await untilIdle();
        choose(FILE);
        await untilIdle();

        expect(onUpload).toHaveBeenCalledTimes(2);
        expect(onUpload.mock.calls[0][0]).toBe(FILE);
        expect(onUpload.mock.calls[1][0]).toBe(FILE);
    });

    it("does nothing when the chooser closes without a file", () => {
        const onUpload = accepting();
        renderField({ onUpload });

        fireEvent.change(inputElement(), { target: { files: [] } });

        expect(onUpload).not.toHaveBeenCalled();
        expect(uploadButton().disabled).toBe(false);
        expect(screen.queryByRole("progressbar")).toBeNull();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("sends a large file to onUpload anyway and shows the server's verdict, because the browser makes no size check", async () => {
        const large = new File([new Uint8Array(6 * 1024 * 1024)], "large.jpg", { type: "image/jpeg" });
        const onUpload = failingWith(new Error("The photo is larger than 2 MB"));
        renderField({ onUpload });

        choose(large);

        const alert = await screen.findByTestId("photo-error");
        expect(within(alert).getByText("The photo is larger than 2 MB")).toBeTruthy();
        expect(onUpload.mock.calls).toHaveLength(1);
        expect(onUpload.mock.calls[0][0]).toBe(large);
    });

    it("sends an empty file to onUpload too, and shows no alert of its own", async () => {
        const empty = new File([], "empty.jpg", { type: "image/jpeg" });
        const onUpload = accepting();
        renderField({ onUpload });

        choose(empty);
        await untilIdle();

        expect(onUpload.mock.calls).toHaveLength(1);
        expect(onUpload.mock.calls[0][0]).toBe(empty);
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("shows the warnings of an accepted photo one per line, in a single warning alert", async () => {
        renderField({ onUpload: accepting(["Smaller than 600×450", "Not 4:3"]) });

        choose(FILE);

        const alert = await screen.findByTestId("photo-warnings");
        expect(screen.getAllByRole("alert")).toHaveLength(1);
        expect(alert.className).toContain("MuiAlert-colorWarning");
        // Each remark is matched on its own, so each sits in an element of its own.
        expect(within(alert).getByText("Smaller than 600×450")).not.toBe(within(alert).getByText("Not 4:3"));
        expect(screen.queryByTestId("photo-error")).toBeNull();
    });

    it("shows a warning the server repeats as often as it was sent, without a key clash", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
        renderField({ onUpload: accepting(["Too small", "Too small"]) });

        choose(FILE);

        const alert = await screen.findByTestId("photo-warnings");
        expect(within(alert).getAllByText("Too small")).toHaveLength(2);
        expect(consoleError).not.toHaveBeenCalled();
    });

    it("shows no alert for an empty warnings list", async () => {
        renderField({ onUpload: accepting([]) });

        choose(FILE);
        await untilIdle();

        expect(screen.queryByTestId("photo-warnings")).toBeNull();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("keeps the thumbnail and caption it was given when the caller does not change them", async () => {
        renderField({ previewUrl: BUNDLED_PREVIEW, sourceCaption: "Bundled with the app" });

        choose(FILE);
        await untilIdle();

        expect(thumbElement().getAttribute("src")).toBe(BUNDLED_PREVIEW);
        expect(screen.getByTestId("photo-source").textContent).toBe("Bundled with the app");
        expect(uploadButton().textContent).toBe("Swap the photo");
    });

    it("shows the new thumbnail and caption when the caller passes them back from onUpload", async () => {
        render(<AdoptingParent initialPreview={null} />);
        expect(screen.getByTestId("photo-placeholder")).toBeTruthy();

        choose(FILE);

        await waitFor(() => expect(thumbElement().getAttribute("src")).toBe(UPLOADED_PREVIEW));
        expect(screen.getByTestId("photo-source").textContent).toBe("Uploaded just now");
        expect(screen.queryByTestId("photo-placeholder")).toBeNull();
        expect(uploadButton().textContent).toBe("Swap the photo");
    });

    it("follows a previewUrl the caller changes while the upload is pending", async () => {
        const { pending, onUpload } = pendingUpload();
        const { rerender } = renderField({ previewUrl: BUNDLED_PREVIEW, onUpload });

        choose(FILE);
        rerender(fieldElement({ previewUrl: UPLOADED_PREVIEW, sourceCaption: "On our menu", onUpload }));

        expect(thumbElement().getAttribute("src")).toBe(UPLOADED_PREVIEW);
        expect(screen.getByTestId("photo-source").textContent).toBe("On our menu");
        expect(uploadButton().disabled).toBe(true);

        await act(async () => {
            pending.resolve({ warnings: [] });
        });

        expect(uploadButton().disabled).toBe(false);
        expect(thumbElement().getAttribute("src")).toBe(UPLOADED_PREVIEW);
    });

    it("shows the message of a rejection in an error alert", async () => {
        renderField({ onUpload: failingWith(new Error("The photo is larger than 2 MB")) });

        choose(FILE);

        const alert = await screen.findByTestId("photo-error");
        expect(alert.className).toContain("MuiAlert-colorError");
        expect(within(alert).getByText("The photo is larger than 2 MB")).toBeTruthy();
        expect(screen.queryByTestId("photo-warnings")).toBeNull();
        expect(uploadButton().disabled).toBe(false);
    });

    it.each(FAILURES_WITHOUT_A_MESSAGE)("falls back to the requestFailed label when the rejection is %s", async (_kind, reason) => {
        renderField({ onUpload: failingWith(reason) });

        choose(FILE);

        const alert = await screen.findByTestId("photo-error");
        expect(within(alert).getByText("Could not reach the server")).toBeTruthy();
    });

    it("clears the error when the next upload starts, and keeps it clear after that upload succeeds", async () => {
        const second = pendingUpload();
        const onUpload = jest
            .fn<Promise<PhotoUploadResult>, [File, boolean]>()
            .mockRejectedValueOnce(new Error("Refused"))
            .mockImplementationOnce(() => second.pending.promise);
        renderField({ onUpload });
        choose(FILE);
        await screen.findByTestId("photo-error");

        choose(FILE);

        expect(screen.queryByTestId("photo-error")).toBeNull();
        expect(uploadButton().disabled).toBe(true);

        await act(async () => {
            second.pending.resolve({ warnings: [] });
        });

        expect(screen.queryByTestId("photo-error")).toBeNull();
        expect(uploadButton().disabled).toBe(false);
    });

    it("clears the warnings when the next upload starts, and shows only the new ones", async () => {
        const second = pendingUpload();
        const onUpload = jest
            .fn<Promise<PhotoUploadResult>, [File, boolean]>()
            .mockResolvedValueOnce({ warnings: ["Smaller than 600×450"] })
            .mockImplementationOnce(() => second.pending.promise);
        renderField({ onUpload });
        choose(FILE);
        await screen.findByTestId("photo-warnings");

        choose(FILE);

        expect(screen.queryByTestId("photo-warnings")).toBeNull();

        await act(async () => {
            second.pending.resolve({ warnings: ["Not 4:3"] });
        });

        const alert = screen.getByTestId("photo-warnings");
        expect(within(alert).getByText("Not 4:3")).toBeTruthy();
        expect(within(alert).queryByText("Smaller than 600×450")).toBeNull();
    });

    it("replaces the warnings of one upload with the error of the next", async () => {
        const onUpload = jest
            .fn<Promise<PhotoUploadResult>, [File, boolean]>()
            .mockResolvedValueOnce({ warnings: ["Not 4:3"] })
            .mockRejectedValueOnce(new Error("Refused"));
        renderField({ onUpload });
        choose(FILE);
        await screen.findByTestId("photo-warnings");

        choose(FILE);

        expect(await screen.findByTestId("photo-error")).toBeTruthy();
        expect(screen.queryByTestId("photo-warnings")).toBeNull();
    });

    it("disables both buttons and spins in Upload while an upload is pending, and frees them after", async () => {
        const { pending, onUpload } = pendingUpload();
        renderField({ previewUrl: UPLOADED_PREVIEW, onRemove: jest.fn<void, []>(), onUpload });

        choose(FILE);

        expect(uploadButton().disabled).toBe(true);
        expect(removeButton().disabled).toBe(true);
        const spinner = within(uploadButton()).getByRole("progressbar");
        expect(spinner.style.width).toBe("16px");
        expect(spinner.style.height).toBe("16px");
        expect(within(removeButton()).queryByRole("progressbar")).toBeNull();
        expect(uploadButton().textContent).toBe("Swap the photo");

        await act(async () => {
            pending.resolve({ warnings: [] });
        });

        expect(uploadButton().disabled).toBe(false);
        expect(removeButton().disabled).toBe(false);
        expect(screen.queryByRole("progressbar")).toBeNull();
    });

    it("frees both buttons again after an upload fails", async () => {
        renderField({ previewUrl: UPLOADED_PREVIEW, onRemove: jest.fn<void, []>(), onUpload: failingWith(new Error("Refused")) });

        choose(FILE);
        await screen.findByTestId("photo-error");

        expect(uploadButton().disabled).toBe(false);
        expect(removeButton().disabled).toBe(false);
        expect(screen.queryByRole("progressbar")).toBeNull();
    });
});

describe("PhotoUploadField: a photo whose background was cut away", () => {
    const CUT = { warnings: [], url: UPLOADED_PREVIEW, backgroundRemoved: true };
    const originalButton = () => screen.queryByTestId("photo-original");
    const answering = (...answers: PhotoUploadResult[]) => {
        const left = [...answers];
        return jest.fn<Promise<PhotoUploadResult>, [File, boolean]>(async () => left.shift() ?? { warnings: [] });
    };

    it("offers the original, and sends the same file again with its background kept", async () => {
        const onUpload = answering(CUT, { warnings: [], url: UPLOADED_PREVIEW, backgroundRemoved: false });
        renderField({ onUpload, previewUrl: UPLOADED_PREVIEW });
        expect(originalButton()).toBeNull();

        choose(FILE);
        const button = await screen.findByTestId("photo-original");
        await untilIdle();
        expect(button.textContent).toBe("Keep it as it was");
        fireEvent.click(button);
        await untilIdle();

        expect(onUpload.mock.calls).toEqual([[FILE, false], [FILE, true]]);
        expect(onUpload.mock.calls[1][0]).toBe(FILE);
        expect(originalButton()).toBeNull();
    });

    it("does not offer it when the background was kept", async () => {
        renderField({ onUpload: answering({ warnings: [], url: UPLOADED_PREVIEW, backgroundRemoved: false }), previewUrl: UPLOADED_PREVIEW });

        choose(FILE);
        await untilIdle();

        expect(originalButton()).toBeNull();
    });

    it("withdraws it once another photo is shown", async () => {
        const onUpload = answering(CUT);
        const { rerender } = renderField({ onUpload, previewUrl: UPLOADED_PREVIEW });
        choose(FILE);
        await screen.findByTestId("photo-original");

        rerender(fieldElement({ onUpload, previewUrl: BUNDLED_PREVIEW }));

        expect(originalButton()).toBeNull();
    });
});

describe("PhotoUploadField: remove", () => {
    it("calls a synchronous onRemove once, with no arguments", async () => {
        const onRemove = jest.fn<void, []>();
        renderField({ previewUrl: UPLOADED_PREVIEW, onRemove });

        fireEvent.click(removeButton());
        await untilIdle();

        expect(onRemove).toHaveBeenCalledTimes(1);
        expect(onRemove.mock.calls[0]).toHaveLength(0);
    });

    it("disables both buttons and spins in Remove while an asynchronous onRemove is pending, and frees them after", async () => {
        const { pending, onRemove } = pendingRemove();
        renderField({ previewUrl: UPLOADED_PREVIEW, onRemove });

        fireEvent.click(removeButton());

        expect(uploadButton().disabled).toBe(true);
        expect(removeButton().disabled).toBe(true);
        const spinner = within(removeButton()).getByRole("progressbar");
        expect(spinner.style.width).toBe("16px");
        expect(spinner.style.height).toBe("16px");
        expect(within(uploadButton()).queryByRole("progressbar")).toBeNull();
        expect(removeButton().textContent).toBe("Drop the photo");

        await act(async () => {
            pending.resolve();
        });

        expect(uploadButton().disabled).toBe(false);
        expect(removeButton().disabled).toBe(false);
        expect(screen.queryByRole("progressbar")).toBeNull();
    });

    it.each(FAILING_REMOVES)("shows the message of a remove that %s, and frees both buttons", async (_how, onRemove) => {
        renderField({ previewUrl: UPLOADED_PREVIEW, onRemove });

        fireEvent.click(removeButton());

        const alert = await screen.findByTestId("photo-error");
        expect(within(alert).getByText("Item 11 not found")).toBeTruthy();
        expect(uploadButton().disabled).toBe(false);
        expect(removeButton().disabled).toBe(false);
        expect(thumbElement().getAttribute("src")).toBe(UPLOADED_PREVIEW);
    });

    it.each(FAILURES_WITHOUT_A_MESSAGE)("falls back to the requestFailed label when the remove fails with %s", async (_kind, reason) => {
        renderField({ previewUrl: UPLOADED_PREVIEW, onRemove: () => Promise.reject(reason) });

        fireEvent.click(removeButton());

        const alert = await screen.findByTestId("photo-error");
        expect(within(alert).getByText("Could not reach the server")).toBeTruthy();
    });

    it("clears an earlier warning as soon as a remove starts", async () => {
        const { pending, onRemove } = pendingRemove();
        renderField({ previewUrl: UPLOADED_PREVIEW, onUpload: accepting(["Not 4:3"]), onRemove });
        choose(FILE);
        await screen.findByTestId("photo-warnings");

        fireEvent.click(removeButton());

        expect(screen.queryByTestId("photo-warnings")).toBeNull();

        await act(async () => {
            pending.resolve();
        });

        expect(screen.queryByTestId("photo-warnings")).toBeNull();
    });

    it("clears an earlier error as soon as a remove starts", async () => {
        const { pending, onRemove } = pendingRemove();
        renderField({ previewUrl: UPLOADED_PREVIEW, onUpload: failingWith(new Error("Refused")), onRemove });
        choose(FILE);
        await screen.findByTestId("photo-error");

        fireEvent.click(removeButton());

        expect(screen.queryByTestId("photo-error")).toBeNull();

        await act(async () => {
            pending.resolve();
        });

        expect(screen.queryByTestId("photo-error")).toBeNull();
    });

    it("keeps showing the photo until the caller passes a new previewUrl", async () => {
        const onRemove = jest.fn<void, []>();
        renderField({ previewUrl: UPLOADED_PREVIEW, sourceCaption: "On our menu", onRemove });

        fireEvent.click(removeButton());
        await untilIdle();

        expect(onRemove).toHaveBeenCalledTimes(1);
        expect(thumbElement().getAttribute("src")).toBe(UPLOADED_PREVIEW);
        expect(screen.getByTestId("photo-source").textContent).toBe("On our menu");
        expect(removeButton()).toBeTruthy();
    });

    it("shows the placeholder, and no remove button, when the caller clears the preview after a remove", async () => {
        render(<AdoptingParent initialPreview={BUNDLED_PREVIEW} />);

        fireEvent.click(removeButton());

        expect(await screen.findByTestId("photo-placeholder")).toBeTruthy();
        expect(screen.queryByTestId("photo-thumb")).toBeNull();
        expect(screen.queryByTestId("photo-remove")).toBeNull();
        expect(screen.getByTestId("photo-source").textContent).toBe("No photo yet");
        expect(uploadButton().textContent).toBe("Add a photo");
    });
});

describe("PhotoUploadField: disabled", () => {
    it("disables both buttons, with no spinner", () => {
        renderField({ previewUrl: UPLOADED_PREVIEW, onRemove: jest.fn<void, []>(), disabled: true });

        expect(uploadButton().disabled).toBe(true);
        expect(removeButton().disabled).toBe(true);
        expect(screen.queryByRole("progressbar")).toBeNull();
    });

    it("answers neither button", () => {
        const onRemove = jest.fn<void, []>();
        renderField({ previewUrl: UPLOADED_PREVIEW, onRemove, disabled: true });
        const opened = jest.fn<void, []>();
        inputElement().addEventListener("click", opened);

        fireEvent.click(uploadButton());
        fireEvent.click(removeButton());

        expect(opened).not.toHaveBeenCalled();
        expect(onRemove).not.toHaveBeenCalled();
    });

    it("frees both buttons when disabled turns off again", () => {
        const onRemove = jest.fn<void, []>();
        const { rerender } = renderField({ previewUrl: UPLOADED_PREVIEW, onRemove, disabled: true });

        rerender(fieldElement({ previewUrl: UPLOADED_PREVIEW, onRemove, disabled: false }));

        expect(uploadButton().disabled).toBe(false);
        expect(removeButton().disabled).toBe(false);
    });
});
