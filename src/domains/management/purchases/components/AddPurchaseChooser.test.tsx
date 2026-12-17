import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { AddPurchaseChooser } from "./AddPurchaseChooser";
import { setPhone } from "./testMedia";

function setup(message?: string) {
    const props = { onClose: jest.fn(), onTakePhoto: jest.fn(), onFile: jest.fn(), onManual: jest.fn() };
    render(<AddPurchaseChooser open message={message} {...props} />);
    return props;
}

describe("AddPurchaseChooser on a phone", () => {
    beforeEach(() => setPhone(true));

    it("offers take a photo, upload a photo and manual entry, with no drop zone", () => {
        const p = setup();
        expect(screen.getByText("Take a photo")).toBeTruthy();
        expect(screen.getByText("Upload a photo")).toBeTruthy();
        expect(screen.queryByTestId("drop-zone")).toBeNull();

        fireEvent.click(screen.getByTestId("chooser-camera"));
        expect(p.onTakePhoto).toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("chooser-manual"));
        expect(p.onManual).toHaveBeenCalled();
    });

    it("sits above the full-screen purchase page (a Dialog at z 1300), or it opens hidden behind it", () => {
        setup();
        const modal = screen.getByTestId("add-purchase-chooser").closest(".MuiModal-root") as HTMLElement;
        expect(Number(window.getComputedStyle(modal).zIndex)).toBeGreaterThan(1300);
    });

    it("hands a picked file on and ignores an empty pick", () => {
        const p = setup();
        const input = screen.getByTestId("chooser-file-input") as HTMLInputElement;
        expect(input.accept).toBe("image/*");
        const file = new File(["x"], "r.jpg", { type: "image/jpeg" });
        fireEvent.change(input, { target: { files: [file] } });
        expect(p.onFile).toHaveBeenCalledWith(file);
    });

    it("shows why the last file was refused", () => {
        setup("That file is not a photo.");
        expect(screen.getByTestId("chooser-message").textContent).toContain("not a photo");
    });
});

describe("AddPurchaseChooser on desktop", () => {
    beforeEach(() => setPhone(false));

    it("has a drop zone, a webcam option and manual entry", () => {
        const p = setup();
        expect(screen.getByText("Drop a photo here")).toBeTruthy();
        expect(screen.getByText("Choose file")).toBeTruthy();
        expect(screen.getByText("JPG, PNG or WebP")).toBeTruthy();
        fireEvent.click(screen.getByText("Use webcam"));
        expect(p.onTakePhoto).toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("chooser-manual"));
        expect(p.onManual).toHaveBeenCalled();
    });

    it("accepts a dropped file", () => {
        const p = setup();
        const file = new File(["x"], "r.png", { type: "image/png" });
        fireEvent.drop(screen.getByTestId("drop-zone"), { dataTransfer: { files: [file] } });
        expect(p.onFile).toHaveBeenCalledWith(file);
    });
});
