import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen, within } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import i18n from "../../../shared/i18n";
import { BranchDetailsContent } from "./BranchDetailsContent";
import { fetchBaseAppInfo } from "../../../shared/api/public";
import type { BaseAppInfoResponse } from "../../order/types";
import type { IBranch } from "../../management/inventory/types";

jest.mock("../../../shared/api/public");

// Unlike BranchDetailsContent.test.tsx this file does NOT mock the showcase: it proves the sheet shows
// the photos the backend sent with the branch, end to end.
const mockFetch = jest.mocked(fetchBaseAppInfo);

const CDN = "https://media.test/ic-pizza/branches/1";

const BRANCH: IBranch = {
    id: "b1", externalId: "ext-1", branchNo: 1, branchName: "Karlin",
    locale: "en", latitude: 50.0925, longitude: 14.4483, address: "Sokolovska 100",
};

function baseInfo(): BaseAppInfoResponse {
    return {
        // The sheet reads only working hours and availability; an empty menu needs no item fixtures.
        menu: [] as unknown as BaseAppInfoResponse["menu"],
        extraIngr: [], toppings: [], isSDoughAvailable: true, userInfo: null, workingHours: null,
    };
}

function renderContent(branch: IBranch): void {
    render(
        <I18nextProvider i18n={i18n}>
            <BranchDetailsContent branch={branch} cartItems={[]} layout="sheet" onConfirm={jest.fn<void, [IBranch]>()} />
        </I18nextProvider>
    );
}

describe("BranchDetailsContent, photos from the backend", () => {
    beforeEach(() => {
        mockFetch.mockReset();
        mockFetch.mockResolvedValue(baseInfo());
    });

    it("shows the branch's photos from their media addresses, in order", () => {
        renderContent({ ...BRANCH, photos: [`${CDN}/01-storefront.webp`, `${CDN}/02-oven.webp`] });

        const strip = screen.getByRole("region", { name: "Photos of Karlin" });
        expect(within(strip).getAllByRole("img").map((image) => image.getAttribute("src"))).toEqual([
            `${CDN}/01-storefront.webp`, `${CDN}/02-oven.webp`,
        ]);
        expect(screen.queryByTestId("branch-details-hero")).toBeNull();
    });

    it("shows the storefront roundel for a branch whose photo list is empty", () => {
        renderContent({ ...BRANCH, photos: [] });

        expect(screen.getByTestId("branch-details-hero")).toBeTruthy();
        expect(screen.queryAllByRole("img")).toHaveLength(0);
    });

    it("shows the storefront roundel for a branch from a backend that sends no photos field", () => {
        renderContent(BRANCH);

        expect(screen.getByTestId("branch-details-hero")).toBeTruthy();
        expect(screen.queryAllByRole("img")).toHaveLength(0);
    });
});
