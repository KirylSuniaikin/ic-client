import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { CameraDrawer } from "./CameraDrawer";
import { setPhone } from "./testMedia";

const originalMedia = (navigator as any).mediaDevices;

function fakeStream() {
    const track = { stop: jest.fn(), getCapabilities: () => ({ torch: true }), applyConstraints: jest.fn(async () => undefined) };
    const stream = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream;
    return { stream, track };
}

function setMediaDevices(value: unknown) {
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value });
}

describe("CameraDrawer", () => {
    beforeEach(() => {
        setPhone(true);
        HTMLMediaElement.prototype.play = jest.fn(async () => undefined) as any;
    });
    afterEach(() => setMediaDevices(originalMedia));

    it("asks for the rear camera and stops every track on unmount", async () => {
        const { stream, track } = fakeStream();
        const getUserMedia = jest.fn(async () => stream);
        setMediaDevices({ getUserMedia });
        const { unmount } = render(<CameraDrawer open onClose={jest.fn()} onCapture={jest.fn()} />);

        await waitFor(() => expect((screen.getByTestId("camera-shutter") as HTMLButtonElement).disabled).toBe(false));
        expect(getUserMedia).toHaveBeenCalledWith({ video: { facingMode: { ideal: "environment" } }, audio: false });
        expect(screen.getByText("Fit the whole receipt in the frame")).toBeTruthy();

        unmount();
        expect(track.stop).toHaveBeenCalled();
    });

    it("closes from the back button and exposes labelled controls", async () => {
        setMediaDevices({ getUserMedia: jest.fn(async () => fakeStream().stream) });
        const onClose = jest.fn();
        render(<CameraDrawer open onClose={onClose} onCapture={jest.fn()} />);
        await waitFor(() => expect((screen.getByTestId("camera-shutter") as HTMLButtonElement).disabled).toBe(false));
        fireEvent.click(screen.getByLabelText("Close camera"));
        expect(onClose).toHaveBeenCalled();
        expect(screen.getByLabelText("Take photo")).toBeTruthy();
        expect(screen.getByLabelText("More camera options")).toBeTruthy();
    });

    it("captures a frame from the shutter", async () => {
        const { stream, track } = fakeStream();
        setMediaDevices({ getUserMedia: jest.fn(async () => stream) });
        const blob = new Blob(["jpg"], { type: "image/jpeg" });
        jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: jest.fn() } as any);
        jest.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(((cb: BlobCallback) => cb(blob)) as any);
        const onCapture = jest.fn();
        render(<CameraDrawer open onClose={jest.fn()} onCapture={onCapture} />);
        const video = screen.getByTestId("camera-video") as HTMLVideoElement;
        Object.defineProperty(video, "videoWidth", { value: 640 });
        Object.defineProperty(video, "videoHeight", { value: 480 });

        await waitFor(() => expect((screen.getByTestId("camera-shutter") as HTMLButtonElement).disabled).toBe(false));
        fireEvent.click(screen.getByTestId("camera-shutter"));
        expect(onCapture).toHaveBeenCalledWith(blob);
        expect(track.stop).toHaveBeenCalled();
    });

    it("offers gallery and flash (when supported) in the menu", async () => {
        setMediaDevices({ getUserMedia: jest.fn(async () => fakeStream().stream) });
        const onCapture = jest.fn();
        render(<CameraDrawer open onClose={jest.fn()} onCapture={onCapture} />);
        await waitFor(() => expect((screen.getByTestId("camera-shutter") as HTMLButtonElement).disabled).toBe(false));
        fireEvent.click(screen.getByLabelText("More camera options"));
        expect(await screen.findByText("Choose from gallery")).toBeTruthy();
        expect(screen.getByText("Turn flash on")).toBeTruthy();

        const file = new File(["x"], "g.jpg", { type: "image/jpeg" });
        fireEvent.change(screen.getByTestId("camera-gallery-input"), { target: { files: [file] } });
        expect(onCapture).toHaveBeenCalledWith(file);
    });

    it("falls back to the system camera input with a friendly message when there is no getUserMedia", async () => {
        setMediaDevices(undefined);
        const onCapture = jest.fn();
        render(<CameraDrawer open onClose={jest.fn()} onCapture={onCapture} />);
        expect(await screen.findByText("We can't open the camera here")).toBeTruthy();
        const input = screen.getByTestId("camera-fallback-input") as HTMLInputElement;
        expect(input.getAttribute("capture")).toBe("environment");
        expect(input.accept).toBe("image/*");
        const file = new File(["x"], "c.jpg", { type: "image/jpeg" });
        fireEvent.change(input, { target: { files: [file] } });
        expect(onCapture).toHaveBeenCalledWith(file);
    });

    it("falls back when permission is denied", async () => {
        setMediaDevices({ getUserMedia: jest.fn(async () => { throw new Error("NotAllowedError"); }) });
        render(<CameraDrawer open onClose={jest.fn()} onCapture={jest.fn()} />);
        expect(await screen.findByText("We can't open the camera here")).toBeTruthy();
    });
});
