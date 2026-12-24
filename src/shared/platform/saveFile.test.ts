import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { canSaveFiles, openFileInCrewShell } from "./saveFile";

let mockNative = false;
let mockCrew = false;
const mockOpen = jest.fn<Promise<void>, [{ data: string; filename: string; mimeType: string }]>();

jest.mock("@capacitor/core", () => ({
    Capacitor: { isNativePlatform: () => mockNative },
    registerPlugin: () => ({ open: (o: { data: string; filename: string; mimeType: string }) => mockOpen(o) }),
}));
jest.mock("./crewShell", () => ({ isCrewShell: () => mockCrew }));

beforeEach(() => {
    mockNative = false;
    mockCrew = false;
    mockOpen.mockReset().mockResolvedValue(undefined);
});

describe("canSaveFiles", () => {
    it("is true in a browser and in IC Crew, false in any other Android shell", () => {
        expect(canSaveFiles()).toBe(true);
        mockNative = true;
        expect(canSaveFiles()).toBe(false);
        mockCrew = true;
        expect(canSaveFiles()).toBe(true);
    });
});

describe("openFileInCrewShell", () => {
    it("passes the bytes as base64 with the name and type", async () => {
        await openFileInCrewShell(new Blob(["slip"], { type: "application/pdf" }), "slip.pdf");

        expect(mockOpen).toHaveBeenCalledWith({ data: btoa("slip"), filename: "slip.pdf", mimeType: "application/pdf" });
    });

    it("rejects when the phone cannot open the file, so the caller shows its error", async () => {
        mockOpen.mockRejectedValue(new Error("no viewer"));

        await expect(openFileInCrewShell(new Blob(["x"]), "x.bin")).rejects.toThrow("no viewer");
    });
});
