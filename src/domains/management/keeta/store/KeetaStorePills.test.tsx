import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
// The pill and KeetaConfirmSheet word themselves from the keetaAdmin namespace.
import "../../../../shared/i18n";

jest.mock("./useKeetaStoreState");
jest.mock("../../../../shared/api/keetaStore");

import { ThemeProvider } from "@mui/material/styles";
import { pauseKeetaShop, resumeKeetaShop } from "../../../../shared/api/keetaStore";
import baseTheme from "../../../../shared/utils/theme";
import { emotionRulesFor } from "../../couriers/components/emotionRules.testutil";
import { StaffRoles } from "../../../auth/types";
import { makeStore } from "../keetaFixtures.testutil";
import type { KeetaStoreStateTO } from "../types";
import { KeetaStorePills, canSeeKeetaStorePill } from "./KeetaStorePills";
import { useKeetaStoreState } from "./useKeetaStoreState";

const mockUseStoreState = jest.mocked(useKeetaStoreState);
const mockPause = jest.mocked(pauseKeetaShop);
const mockResume = jest.mocked(resumeKeetaShop);
const replaceShop = jest.fn<void, [KeetaStoreStateTO]>();

const OPEN = makeStore().state;
const BLOCKED = makeStore({ keetaOpen: false, platformOverride: true, keetaStatus: 4, deliveryRestStatus: 2 }).state;

// The sheet's fade and the tooltip's enter delay; the ceiling leaves room for a busy machine.
const WAIT = { timeout: 3000 };

function shopsAre(shops: KeetaStoreStateTO[]): void {
    mockUseStoreState.mockReturnValue({ shops, replaceShop });
}

const pill = (shopId: number): HTMLElement => screen.getByTestId(`keeta-store-pill-${shopId}`);

async function tooltipOf(shopId: number): Promise<string | null> {
    fireEvent.mouseOver(pill(shopId));
    return (await screen.findByRole("tooltip", {}, WAIT)).textContent;
}

beforeEach(() => {
    mockUseStoreState.mockReset();
    replaceShop.mockReset();
    mockPause.mockReset();
    mockResume.mockReset();
});

describe("KeetaStorePills", () => {
    it("follows the branch it is given", () => {
        shopsAre([OPEN]);
        const { rerender } = render(<KeetaStorePills branchId="branch-1" />);
        expect(mockUseStoreState).toHaveBeenLastCalledWith("branch-1");

        rerender(<KeetaStorePills branchId="branch-2" />);

        expect(mockUseStoreState).toHaveBeenLastCalledWith("branch-2");
    });

    it("renders nothing while the branch has no Keeta shop", () => {
        shopsAre([]);
        render(<KeetaStorePills branchId="branch-1" />);

        expect(screen.queryByTestId("keeta-store-pills")).toBeNull();
    });

    it("renders nothing and reads nothing without a branch", () => {
        shopsAre([]);
        render(<KeetaStorePills branchId={null} />);

        expect(mockUseStoreState).toHaveBeenCalledWith(null);
        expect(mockUseStoreState).not.toHaveBeenCalledWith(expect.any(String));
        expect(screen.queryByTestId("keeta-store-pills")).toBeNull();
    });

    it("shows one pill per shop", () => {
        shopsAre([OPEN, { ...BLOCKED, shopId: 102, shopName: "IC Pizza Hidd" }]);
        render(<KeetaStorePills branchId="branch-1" />);

        const pills = screen.getByTestId("keeta-store-pills").querySelectorAll("[data-testid^='keeta-store-pill-']");
        expect(Array.from(pills).map(node => node.getAttribute("data-testid"))).toEqual([
            "keeta-store-pill-101",
            "keeta-store-pill-102",
        ]);
        expect(pill(101).textContent).toBe("Keeta");
        expect(pill(102).textContent).toBe("Keeta");
    });

    it("is green while Keeta takes orders and red while it is paused, blocked, closed or unknown", () => {
        shopsAre([
            OPEN,
            { ...OPEN, shopId: 102, pausedByUs: true, keetaOpen: false },
            { ...BLOCKED, shopId: 103 },
            { ...OPEN, shopId: 104, keetaOpen: false },
            { ...OPEN, shopId: 105, keetaOpen: null },
        ]);
        render(<KeetaStorePills branchId="branch-1" />);

        expect(pill(101).getAttribute("data-tone")).toBe("open");
        [102, 103, 104, 105].forEach(id => expect(pill(id).getAttribute("data-tone")).toBe("stopped"));
    });

    it("names the shop in the tooltip when there are several", async () => {
        shopsAre([OPEN, { ...OPEN, shopId: 102, shopName: "IC Pizza Hidd" }]);
        render(<KeetaStorePills branchId="branch-1" />);

        expect(await tooltipOf(102)).toBe("IC Pizza Hidd: Keeta open");
        expect(pill(101).getAttribute("aria-label")).toBe(
            "IC Pizza Seef: Keeta open. Tap to pause or resume Keeta orders."
        );
    });

    it("adds Keeta's own note to the tooltip when Keeta blocked delivery", async () => {
        shopsAre([BLOCKED]);
        render(<KeetaStorePills branchId="branch-1" />);

        expect(await tooltipOf(101)).toBe(
            "Keeta paused by Keeta (delivery blocked)" +
                "Keeta stopped delivery orders itself, for example after an order was not accepted in time. Tap to resume."
        );
    });

    it("opens the confirm sheet on tap and applies the state Keeta's answer carried", async () => {
        shopsAre([OPEN]);
        const paused = { ...OPEN, pausedByUs: true, keetaOpen: false };
        mockPause.mockResolvedValue({ outcome: "PAUSED", shopId: 101, state: paused });
        render(<KeetaStorePills branchId="branch-1" />);

        fireEvent.click(pill(101));
        const sheet = await screen.findByTestId("keeta-store-pill-sheet-101", {}, WAIT);
        expect(sheet.textContent).toContain("Pause Keeta orders?");
        await act(async () => {
            fireEvent.click(screen.getByTestId("keeta-store-pill-sheet-101-confirm"));
        });

        expect(mockPause).toHaveBeenCalledWith(101);
        await waitFor(() => expect(replaceShop).toHaveBeenCalledWith(paused));
    });

    it("keeps the sheet open with the error when Keeta refuses", async () => {
        shopsAre([BLOCKED]);
        mockResume.mockResolvedValue({ outcome: "KEETA_REJECTED", shopId: 101, keetaMessage: "Bad weather" });
        render(<KeetaStorePills branchId="branch-1" />);

        fireEvent.click(pill(101));
        await screen.findByTestId("keeta-store-pill-sheet-101", {}, WAIT);
        await act(async () => {
            fireEvent.click(screen.getByTestId("keeta-store-pill-sheet-101-confirm"));
        });

        expect(screen.getByTestId("keeta-store-pill-sheet-101").textContent).toContain("Keeta refused: Bad weather");
        expect(replaceShop).not.toHaveBeenCalled();
    });

    it("is red and offers Pause on tap while Keeta's status is unknown", async () => {
        shopsAre([{ ...OPEN, keetaOpen: null }]);
        render(<KeetaStorePills branchId="branch-1" />);

        expect(pill(101).getAttribute("data-tone")).toBe("stopped");
        expect(await tooltipOf(101)).toBe("Keeta status unknown");
        fireEvent.click(pill(101));

        const sheet = await screen.findByTestId("keeta-store-pill-sheet-101", {}, WAIT);
        expect(sheet.textContent).toContain("Pause Keeta orders?");
    });

    it("closes the sheet and sends nothing when the shop's pill goes away", async () => {
        shopsAre([OPEN]);
        const { rerender } = render(<KeetaStorePills branchId="branch-1" />);
        fireEvent.click(pill(101));
        await screen.findByTestId("keeta-store-pill-sheet-101", {}, WAIT);

        shopsAre([]);
        rerender(<KeetaStorePills branchId="branch-2" />);

        expect(screen.queryByTestId("keeta-store-pill-sheet-101")).toBeNull();
        expect(screen.queryByTestId("keeta-store-pills")).toBeNull();
        expect(mockPause).not.toHaveBeenCalled();
        expect(mockResume).not.toHaveBeenCalled();
    });
});

function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The declarations of the element's own emotion rule (no :hover / nested selector), the last one of each property winning. */
function ownDeclarations(element: Element): Map<string, string> {
    const css = emotionRulesFor(element);
    const declarations = new Map<string, string>();
    Array.from(element.classList)
        .filter(name => name.startsWith("css-"))
        .forEach(name => {
            const rule = new RegExp(`(?:^|\\} )\\.${escapeRegExp(name)} \\{([^}]*)\\}`).exec(css);
            if (rule === null) return;
            rule[1].split(";").forEach(declaration => {
                const colon = declaration.indexOf(":");
                if (colon > 0) declarations.set(declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim());
            });
        });
    return declarations;
}

// The pill must stand level with the top bar's small outlined Selects (32.5 px, body1 at 500, 14 px inset),
// while keeping its own green / red fill.
describe("KeetaStorePills look", () => {
    function renderThemed(shops: KeetaStoreStateTO[]): void {
        shopsAre(shops);
        render(
            <ThemeProvider theme={baseTheme}>
                <KeetaStorePills branchId="branch-1" />
            </ThemeProvider>
        );
    }

    it("is as tall, round and heavy as the top bar's selects, with their text inset", () => {
        renderThemed([OPEN]);

        const declarations = ownDeclarations(pill(101));
        expect(declarations.get("height")).toBe("calc(1.4375em + 9.5px)");
        expect(declarations.get("border-radius")).toBe("9999px");
        expect(declarations.get("font-size")).toBe("1rem");
        expect(declarations.get("font-weight")).toBe("500");
        expect(declarations.get("padding-left")).toBe("14px");
        expect(declarations.get("padding-right")).toBe("14px");
    });

    it("no longer carries the old small pill's height and bold weight", () => {
        renderThemed([OPEN]);

        const css = emotionRulesFor(pill(101));
        expect(css).not.toContain("height:28px");
        expect(css).not.toContain("font-weight:700");
    });

    it("stays a centred, unwrapped inline-flex row with its 8 px white dot", () => {
        renderThemed([OPEN]);

        const declarations = ownDeclarations(pill(101));
        const dot = pill(101).firstElementChild;
        if (dot === null) throw new Error("the pill has no dot");
        const dotDeclarations = ownDeclarations(dot);

        expect(declarations.get("display")).toBe("inline-flex");
        expect(declarations.get("align-items")).toBe("center");
        expect(declarations.get("white-space")).toBe("nowrap");
        expect(declarations.get("gap")).toBe("6px");
        expect(declarations.get("color")).toBe("#fff");
        expect([dotDeclarations.get("width"), dotDeclarations.get("height")]).toEqual(["8px", "8px"]);
        expect(dotDeclarations.get("background-color")).toBe("#fff");
    });

    it("gives every pill the same metrics when the branch has two shops", () => {
        renderThemed([OPEN, { ...BLOCKED, shopId: 102 }]);

        const metrics = (shopId: number): (string | undefined)[] => {
            const declarations = ownDeclarations(pill(shopId));
            return ["height", "border-radius", "font-size", "font-weight", "padding-left", "padding-right"].map(
                property => declarations.get(property)
            );
        };

        expect(metrics(102)).toEqual(metrics(101));
        expect(metrics(101)).not.toContain(undefined);
    });

    it("keeps the green fill while open and the brand red while stopped", () => {
        renderThemed([OPEN, { ...BLOCKED, shopId: 102 }]);

        expect(ownDeclarations(pill(101)).get("background-color")?.toLowerCase()).toBe("#4caf50");
        expect(ownDeclarations(pill(102)).get("background-color")?.toLowerCase()).toBe("#e44b4c");
    });
});

describe("canSeeKeetaStorePill", () => {
    it.each([
        [StaffRoles.COOK, true],
        [StaffRoles.WORKSTATION, true],
        [StaffRoles.MANAGER, true],
        [StaffRoles.SUPER_MANAGER, true],
        [StaffRoles.OWNER, true],
        [StaffRoles.REVIEWER, false],
        [null, false],
    ])("answers %s with %s", (role, expected) => {
        expect(canSeeKeetaStorePill(role)).toBe(expected);
    });
});
