import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";

// Uses the manual mock at __mocks__/client.ts.
jest.mock("./client");

import { authFetch } from "./client";
import { deleteReport } from "./management";

const mockAuthFetch = jest.mocked(authFetch);

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

beforeEach(() => {
    mockAuthFetch.mockReset();
});

describe("deleteReport", () => {
    it("DELETEs the report by id, with no body and no retry", async () => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));

        await expect(deleteReport(41)).resolves.toBeUndefined();

        expect(mockAuthFetch).toHaveBeenCalledTimes(1);
        const [url, init, retry] = mockAuthFetch.mock.calls[0];
        expect(url).toBe("http://test-api.com/api/reports/41");
        expect(init?.method).toBe("DELETE");
        expect(init?.body).toBeUndefined();
        expect(retry).toBeUndefined();
    });

    it.each([
        [403, "you don't have permission to change this"],
        [404, "it no longer exists — reload the page"],
        [500, "the server had a problem — try again in a minute"],
    ])("words a %i for the person who pressed Delete", async (status, message) => {
        mockAuthFetch.mockResolvedValueOnce(new Response(null, { status }));

        await expect(deleteReport(41)).rejects.toThrow(message);
    });
});
