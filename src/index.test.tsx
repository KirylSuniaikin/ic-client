import { jest, describe, it, expect } from "@jest/globals";

const mockRender = jest.fn<void, [unknown]>();
jest.mock("react-dom/client", () => ({
    __esModule: true,
    default: { createRoot: () => ({ render: (el: unknown) => mockRender(el) }) },
}));
jest.mock("./app/providers", () => ({ AppProviders: () => null }));
jest.mock("./app/router", () => ({ AppRouter: () => null }));
jest.mock("./shared/utils/globalErrorHandlers", () => ({ installGlobalErrorHandlers: () => undefined }));

let mockResolveInit: () => void = () => undefined;
jest.mock("./shared/auth/authToken", () => ({
    initAuthTokenStorage: () => new Promise<void>((resolve) => { mockResolveInit = resolve; }),
}));

describe("index entry", () => {
    it("renders only after the auth token storage init resolves", async () => {
        const root = document.createElement("div");
        root.id = "root";
        document.body.appendChild(root);

        await import("./index");
        expect(mockRender).not.toHaveBeenCalled();

        mockResolveInit();
        await new Promise<void>((r) => setTimeout(r, 0));
        expect(mockRender).toHaveBeenCalledTimes(1);
    });
});
