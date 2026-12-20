import { describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
import "../../../../../shared/i18n";
import { KeetaStatusNote, KeetaStatusPill } from "./KeetaStatusPill";
import { makeProductStatus } from "../../keetaCatalogFixtures.testutil";
import type { KeetaProductStatusTO } from "../../types";

type Row = [string, Partial<KeetaProductStatusTO>, string, string];

const ROWS: Row[] = [
    ["ON_SALE", { keetaStatus: "ON_SALE" }, "On sale", "MuiChip-colorSuccess"],
    ["SOLD_OUT / SWITCHED_OFF", { keetaStatus: "SOLD_OUT", soldOutReason: "SWITCHED_OFF" }, "Sold out", "MuiChip-colorWarning"],
    [
        "SOLD_OUT / NOT_AVAILABLE_AT_BRANCH",
        { keetaStatus: "SOLD_OUT", soldOutReason: "NOT_AVAILABLE_AT_BRANCH" },
        "Sold out (not available at the branch)",
        "MuiChip-colorWarning",
    ],
    [
        "SOLD_OUT / REQUIRED_GROUP",
        { keetaStatus: "SOLD_OUT", soldOutReason: "REQUIRED_GROUP" },
        "Sold out (a required choice has nothing on sale)",
        "MuiChip-colorWarning",
    ],
    ["SOLD_OUT / null", { keetaStatus: "SOLD_OUT", soldOutReason: null }, "Sold out", "MuiChip-colorWarning"],
    ["NOT_ON_KEETA", { keetaStatus: "NOT_ON_KEETA" }, "Not on Keeta", "MuiChip-outlined"],
];

describe("KeetaStatusPill", () => {
    it.each(ROWS)("labels %s", (_name, overrides, label, className) => {
        render(<KeetaStatusPill status={makeProductStatus(overrides)} testId="pill" />);

        const pill = screen.getByTestId("pill");
        expect(pill.textContent).toBe(label);
        expect(pill.className).toContain(className);
        expect(pill.getAttribute("data-keeta-status")).toBe(overrides.keetaStatus);
        expect(pill.getAttribute("data-sold-out-reason")).toBe(overrides.soldOutReason ?? "");
    });
});

describe("KeetaStatusNote", () => {
    it("names the branches and the POS switch in the not-available note", () => {
        const status = makeProductStatus({
            keetaStatus: "SOLD_OUT",
            soldOutReason: "NOT_AVAILABLE_AT_BRANCH",
            unavailableAt: [{ branchId: "branch-b", branchName: "Seef" }, { branchId: "branch-c", branchName: null }],
        });

        render(<KeetaStatusNote status={status} testId="note" />);

        expect(screen.getByTestId("note").textContent).toBe(
            "Not available at Seef, branch-c. The POS availability switch controls it; this switch can only keep it sold out."
        );
    });

    it("explains a required group that has nothing on sale", () => {
        render(<KeetaStatusNote status={makeProductStatus({ keetaStatus: "SOLD_OUT", soldOutReason: "REQUIRED_GROUP" })} testId="note" />);

        expect(screen.getByTestId("note").textContent).toBe("A required choice group has no option on sale, so Keeta cannot sell it.");
    });

    it("renders nothing for a plain switched-off or on-sale row", () => {
        render(
            <>
                <KeetaStatusNote status={makeProductStatus({ keetaStatus: "SOLD_OUT", soldOutReason: "SWITCHED_OFF" })} testId="off" />
                <KeetaStatusNote status={makeProductStatus()} testId="on" />
            </>
        );

        expect(screen.queryByTestId("off")).toBeNull();
        expect(screen.queryByTestId("on")).toBeNull();
    });
});
