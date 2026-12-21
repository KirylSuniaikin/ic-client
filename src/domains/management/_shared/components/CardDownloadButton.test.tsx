import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import CardDownloadButton from "./CardDownloadButton";
import type { CardDownload } from "./CardDownloadButton";
import { downloadBlob } from "../../discipline/utils/downloadBlob";

jest.mock("../../discipline/utils/downloadBlob");

let mockIsNativePlatform = false;
jest.mock("@capacitor/core", () => ({
    Capacitor: { isNativePlatform: () => mockIsNativePlatform },
}));

const mBlob = jest.mocked(downloadBlob);
const file: CardDownload = { blob: new Blob(["PK"]), filename: "Nov-26-pnl.xlsx" };

beforeEach(() => {
    jest.clearAllMocks();
    mockIsNativePlatform = false;
});

describe("CardDownloadButton", () => {
    it("is labelled with the card name", () => {
        render(<CardDownloadButton cardName="Key metrics" onDownload={jest.fn<Promise<CardDownload>, []>()}/>);

        expect(screen.getByRole("button", { name: "Download Key metrics" })).toBeTruthy();
    });

    it("saves the blob under exactly the filename the loader returned", async () => {
        const onDownload = jest.fn<Promise<CardDownload>, []>().mockResolvedValue(file);
        render(<CardDownloadButton cardName="P&L" onDownload={onDownload}/>);

        fireEvent.click(screen.getByRole("button", { name: "Download P&L" }));

        await waitFor(() => expect(mBlob).toHaveBeenCalledWith(file.blob, "Nov-26-pnl.xlsx"));
        expect(onDownload).toHaveBeenCalledTimes(1);
    });

    it("does not let the click reach a clickable parent", async () => {
        const onParentClick = jest.fn();
        const onDownload = jest.fn<Promise<CardDownload>, []>().mockResolvedValue(file);
        render(
            <div onClick={onParentClick}>
                <CardDownloadButton cardName="P&L" onDownload={onDownload}/>
            </div>,
        );

        fireEvent.click(screen.getByRole("button", { name: "Download P&L" }));
        await waitFor(() => expect(mBlob).toHaveBeenCalled());

        expect(onParentClick).not.toHaveBeenCalled();
    });

    it("shows a spinner and ignores clicks while the download runs", async () => {
        let resolve: (value: CardDownload) => void = () => undefined;
        const onDownload = jest.fn<Promise<CardDownload>, []>()
            .mockReturnValue(new Promise<CardDownload>((r) => { resolve = r; }));
        render(<CardDownloadButton cardName="P&L" onDownload={onDownload}/>);
        const button = screen.getByRole("button", { name: "Download P&L" });

        fireEvent.click(button);
        await waitFor(() => expect(screen.getByRole("progressbar")).toBeTruthy());
        fireEvent.click(button);

        expect(onDownload).toHaveBeenCalledTimes(1);
        resolve(file);
        await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull());
    });

    it("shows the failure in an error snackbar and saves nothing", async () => {
        const onDownload = jest.fn<Promise<CardDownload>, []>().mockRejectedValue(new Error("Business stats are owner-only"));
        render(<CardDownloadButton cardName="P&L" onDownload={onDownload}/>);

        fireEvent.click(screen.getByRole("button", { name: "Download P&L" }));

        expect(await screen.findByText("Business stats are owner-only")).toBeTruthy();
        expect(mBlob).not.toHaveBeenCalled();
        // The button is usable again for a retry.
        expect((screen.getByRole("button", { name: "Download P&L" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("renders nothing in the native shell, which cannot save a blob", () => {
        mockIsNativePlatform = true;
        render(<CardDownloadButton cardName="P&L" onDownload={jest.fn<Promise<CardDownload>, []>()}/>);

        expect(screen.queryByRole("button")).toBeNull();
    });
});
