import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import AdminTopbar from "./AdminTopbar";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import { fetchMyDiscipline, fetchMyMonthHours } from "../../../../shared/api/management";
import { useKeetaStoreState } from "../../keeta/store/useKeetaStoreState";
import { useModifierGroupsFeature } from "../../_shared/hooks/useModifierGroupsFeature";
import { makeStore } from "../../keeta/keetaFixtures.testutil";
import { ThemeProvider } from "@mui/material/styles";
import baseTheme from "../../../../shared/utils/theme";
import { emotionRulesFor } from "../../couriers/components/emotionRules.testutil";
// The Keeta pill words itself from the keetaAdmin namespace.
import "../../../../shared/i18n";

// AdminTopbar calls updateWorkload (public.ts) from its own Workload <Select>; mocked so no
// unhandled network call happens if a test interacts with it (none of the tests below do).
jest.mock("../../../../shared/api/public");
// The identity block opens MyProfileDrawer, which reads the discipline API; mocked so no call is made.
jest.mock("../../../../shared/api/management");
// The pill's shop list and its STOMP topic: mocked so the bar reads no network and each test sets the shops.
jest.mock("../../keeta/store/useKeetaStoreState");
// The drawer's modifier-groups flag: off unless a test switches it on.
jest.mock("../../_shared/hooks/useModifierGroupsFeature");

const mockUseKeetaStoreState = jest.mocked(useKeetaStoreState);
const mockUseModifierGroupsFeature = jest.mocked(useModifierGroupsFeature);

beforeEach(() => {
    mockUseModifierGroupsFeature.mockReturnValue({ loading: false, enabled: false });
    mockUseKeetaStoreState.mockReturnValue({ shops: [], replaceShop: jest.fn() });
});

const selectedBranch: IBranch = { id: "1", externalId: "ext-1", branchNo: 1, branchName: "Test Branch", locale: "en", latitude: null, longitude: null };

const MANAGER_ONLY_LABELS = [
    "Shifts",
    "Statistics",
    "Config",
    "Inventory",
    "Purchase",
    "Cash Register",
    "Blacklist",
];

const SHARED_LABELS = ["Order History", "Logout"];

function renderTopbar(
    role: StaffRoles | null,
    activeTab: "orders" | "board" = "orders",
    stationSelector?: React.ReactNode,
    onAggregatorsOpen: () => void = jest.fn(),
    onMenuEditorOpen: () => void = jest.fn(),
    wrapper?: React.JSXElementConstructor<{ children: React.ReactNode }>
): void {
    render(
        <AdminTopbar
            onOpenHistory={jest.fn()}
            onOpenStatistics={jest.fn()}
            onOpenConfig={jest.fn()}
            onGoToMenu={jest.fn()}
            branchId="1"
            workloadLevel="IDLE"
            onWorkloadChange={jest.fn()}
            adminId={1}
            onPurchaseOpen={jest.fn()}
            onManagementPageOpen={jest.fn()}
            cashStage="OPEN_SHIFT_CASH_CHECK"
            onShiftManagementPageOpen={jest.fn()}
            shiftStage="OPEN_SHIFT_EVENT"
            onCashClick={jest.fn()}
            onShiftStageClick={jest.fn()}
            branches={[selectedBranch]}
            onBranchChange={jest.fn()}
            selectedBranch={selectedBranch}
            onBlacklistopen={jest.fn()}
            onCashRegisterOpen={jest.fn()}
            onAccountingOpen={jest.fn()}
            onAccountManagerOpen={jest.fn()}
            onWriteOffsOpen={jest.fn()}
            onMenuEditorOpen={onMenuEditorOpen}
            onAggregatorsOpen={onAggregatorsOpen}
            onCourierDispatcherOpen={jest.fn()}
            activeTab={activeTab}
            onSwitchSurface={jest.fn()}
            role={role}
            logout={jest.fn()}
            userName="Test User"
            stationSelector={stationSelector}
        />,
        { wrapper }
    );
}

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

function openMenu(): void {
    const icon = screen.getByTestId("MenuIcon");
    const button = icon.closest("button");
    if (!button) throw new Error("MenuIcon is not inside a button");
    fireEvent.click(button);
}

describe("AdminTopbar — role-based branch controls", () => {
    it.each([StaffRoles.MANAGER, StaffRoles.COOK, StaffRoles.REVIEWER, null])(
        "hides the Workload selector for role %s",
        role => {
            renderTopbar(role);

            expect(screen.queryByText("Workload", { selector: "label" })).toBeNull();
        }
    );

    it.each([StaffRoles.WORKSTATION, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])(
        "shows the Workload selector on the order board for role %s",
        role => {
            renderTopbar(role);

            expect(screen.getByText("Workload", { selector: "label" })).toBeTruthy();
        }
    );

    // Cash and Shift are reachable from the nav drawer, which is where they now live for every
    // screen size. Duplicating them on the bar cost the width that the signed-in identity needs,
    // and only ever appeared from `sm` up, so a phone already had to use the drawer.
    describe("Cash and Shift are no longer duplicated on the bar", () => {
        it.each([StaffRoles.MANAGER, StaffRoles.COOK, StaffRoles.OWNER])(
            "renders no Cash/Shift button on the bar for role %s",
            role => {
                renderTopbar(role);

                expect(screen.queryByText("Open Cash")).toBeNull();
                expect(screen.queryByText("Open Shift")).toBeNull();
            }
        );

        it("still offers them inside the nav drawer", () => {
            renderTopbar(StaffRoles.MANAGER);
            openMenu();

            expect(screen.getByText("Open Cash")).toBeTruthy();
            expect(screen.getByText("Open Shift")).toBeTruthy();
        });
    });

    // The task board has neither orders to dial a workload for nor a branch to scope.
    describe("on the task board", () => {
        it("hides the Workload selector", () => {
            renderTopbar(StaffRoles.SUPER_MANAGER, "board");

            expect(screen.queryByText("Workload", { selector: "label" })).toBeNull();
        });

        it("hides the branch selector from a city-level role", () => {
            renderTopbar(StaffRoles.OWNER, "board");

            expect(screen.queryByText("Branch", { selector: "label" })).toBeNull();
        });

        // A city-level role on the order desk renders two comboboxes, so target the labels.
        it("keeps showing both on the order desk", () => {
            renderTopbar(StaffRoles.OWNER, "orders");

            expect(screen.getByText("Workload", { selector: "label" })).toBeTruthy();
            expect(screen.getByText("Branch", { selector: "label" })).toBeTruthy();
        });
    });
});

describe("AdminTopbar — role-based branch selector", () => {
    // MUI's outlined Select doesn't wire an htmlFor/aria-labelledby that
    // testing-library's label-association algorithm can follow, so target the
    // InputLabel element itself rather than getByLabelText.
    const branchSelectorLabel = () => screen.queryByText("Branch", { selector: "label" });

    it("hides the branch selector for role MANAGER", () => {
        renderTopbar(StaffRoles.MANAGER);

        expect(branchSelectorLabel()).toBeNull();
    });

    it("shows the branch selector for role SUPER_MANAGER (city-wide access)", () => {
        renderTopbar(StaffRoles.SUPER_MANAGER);

        expect(branchSelectorLabel()).toBeTruthy();
    });

    it("shows the branch selector for role OWNER (city-wide access parity with SUPER_MANAGER)", () => {
        renderTopbar(StaffRoles.OWNER);

        expect(branchSelectorLabel()).toBeTruthy();
    });
});

describe("AdminTopbar — role-based menu items", () => {
    it("renders exactly Order History and Logout for role REVIEWER", () => {
        renderTopbar(StaffRoles.REVIEWER);
        openMenu();

        SHARED_LABELS.forEach(label => {
            expect(screen.getByText(label)).toBeTruthy();
        });

        [...MANAGER_ONLY_LABELS, "New Order", "Accounting"].forEach(label => {
            expect(screen.queryByText(label)).toBeNull();
        });
    });

    it("renders the existing manager item list for role MANAGER (regression)", () => {
        renderTopbar(StaffRoles.MANAGER);
        openMenu();

        [...SHARED_LABELS, ...MANAGER_ONLY_LABELS].forEach(label => {
            expect(screen.getByText(label)).toBeTruthy();
        });
    });

    it("renders the existing manager item list for role SUPER_MANAGER (regression)", () => {
        renderTopbar(StaffRoles.SUPER_MANAGER);
        openMenu();

        [...SHARED_LABELS, ...MANAGER_ONLY_LABELS].forEach(label => {
            expect(screen.getByText(label)).toBeTruthy();
        });
    });

    it("renders the existing manager item list for role OWNER", () => {
        renderTopbar(StaffRoles.OWNER);
        openMenu();

        [...SHARED_LABELS, ...MANAGER_ONLY_LABELS].forEach(label => {
            expect(screen.getByText(label)).toBeTruthy();
        });
    });

    it("renders the existing manager item list for a null role (regression)", () => {
        renderTopbar(null);
        openMenu();

        [...SHARED_LABELS, ...MANAGER_ONLY_LABELS].forEach(label => {
            expect(screen.getByText(label)).toBeTruthy();
        });
    });

    it("renders only Shifts and Logout for role COOK", () => {
        renderTopbar(StaffRoles.COOK);
        openMenu();

        ["Shifts", "Logout"].forEach(label => {
            expect(screen.getByText(label)).toBeTruthy();
        });

        ["New Order", "Order History", "Config", "Statistics", "Inventory", "Purchase", "Cash Register", "Accounting", "Blacklist"].forEach(label => {
            expect(screen.queryByText(label)).toBeNull();
        });
    });

    it("renders exactly New Order, Order History, Inventory and Logout, with no Cash/Shift buttons, for role WORKSTATION", () => {
        renderTopbar(StaffRoles.WORKSTATION);
        openMenu();

        ["New Order", "Order History", "Inventory", "Logout"].forEach(label => {
            expect(screen.getByText(label)).toBeTruthy();
        });

        [...MANAGER_ONLY_LABELS.filter(l => l !== "Config" && l !== "Inventory"), "Accounting", "Open Cash", "Open Shift"].forEach(label => {
            expect(screen.queryByText(label)).toBeNull();
        });
    });

    it.each([StaffRoles.SUPER_MANAGER, StaffRoles.OWNER, StaffRoles.COOK, StaffRoles.REVIEWER])(
        "renders no Open Cash / Open Shift buttons in the drawer for role %s",
        role => {
            renderTopbar(role);
            openMenu();

            expect(screen.queryByText("Open Cash")).toBeNull();
            expect(screen.queryByText("Open Shift")).toBeNull();
        }
    );

    it("renders Accounting for an OWNER and never a New Order row for a manager-level role", () => {
        renderTopbar(StaffRoles.OWNER);
        openMenu();

        expect(screen.getByText("Accounting")).toBeTruthy();
        expect(screen.queryByText("New Order")).toBeNull();
    });

    // Kitchen staff are the ones who log write-offs (DECISIONS Q1).
    it("shows Spoilage in a COOK's nav drawer", () => {
        renderTopbar(StaffRoles.COOK);
        openMenu();

        expect(screen.getByText("Spoilage")).toBeTruthy();
    });

    it("does not render Cash Register for role COOK (regression: COOK menu is unchanged)", () => {
        renderTopbar(StaffRoles.COOK);
        openMenu();

        expect(screen.queryByText("Cash Register")).toBeNull();
    });

    // Regression for the bug Task 5 fixes: the old Popover's overflow:hidden clamped a
    // MANAGER's ~14-row menu on small screens, so Logout (the last row) was unreachable.
    // The nav drawer scrolls instead of clipping, so Logout must always be present in the DOM.
    it("renders Logout, reachable, for a MANAGER's full-length menu (regression: was clipped by the old Popover)", () => {
        renderTopbar(StaffRoles.MANAGER);
        openMenu();

        expect(screen.getByText("Logout")).toBeTruthy();
    });

    it("opens a Drawer, not a Popover, when the … button is clicked (regression: Popover removed)", () => {
        renderTopbar(StaffRoles.MANAGER);
        openMenu();

        expect(document.querySelector(".MuiPopover-root")).toBeNull();
        expect(document.querySelector(".MuiDrawer-root")).not.toBeNull();
    });

    // The signed-in identity lived in the old overflow dropdown's trigger and disappeared when
    // that became a nav drawer -- readable only after opening it. This asserts it is on the bar
    // itself, without any interaction.
    describe("signed-in identity", () => {
        it("shows the user's name on the bar without opening the drawer", () => {
            renderTopbar(StaffRoles.MANAGER);

            expect(screen.getByTestId("admin-topbar-user").textContent).toBe("Test User");
        });

        it("shows the role underneath it", () => {
            renderTopbar(StaffRoles.SUPER_MANAGER);

            expect(screen.getByText("super manager")).toBeTruthy();
        });

        it("still shows the name when the role is unknown", () => {
            renderTopbar(null);

            expect(screen.getByTestId("admin-topbar-user").textContent).toBe("Test User");
        });
    });
});

describe("AdminTopbar — My profile button", () => {
    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER, StaffRoles.REVIEWER, StaffRoles.COOK])(
        "opens the profile drawer for role %s and calls no discipline API beforehand",
        role => {
            jest.mocked(fetchMyDiscipline).mockReset().mockReturnValue(new Promise(() => undefined));
            jest.mocked(fetchMyMonthHours).mockReset().mockReturnValue(new Promise(() => undefined));
            renderTopbar(role);

            expect(fetchMyDiscipline).not.toHaveBeenCalled();
            expect(fetchMyMonthHours).not.toHaveBeenCalled();
            expect(screen.queryByTestId("my-profile-drawer")).toBeNull();

            fireEvent.click(screen.getByTestId("admin-topbar-profile-button"));

            expect(screen.getByTestId("my-profile-drawer")).toBeTruthy();
            expect(fetchMyDiscipline).toHaveBeenCalledTimes(1);
            expect(fetchMyMonthHours).toHaveBeenCalledTimes(1);
        }
    );

    it("renders no profile button, no profile drawer and no discipline call for role WORKSTATION", () => {
        jest.mocked(fetchMyDiscipline).mockReset();
        jest.mocked(fetchMyMonthHours).mockReset();
        renderTopbar(StaffRoles.WORKSTATION);

        expect(screen.queryByTestId("admin-topbar-profile-button")).toBeNull();
        expect(screen.queryByTestId("admin-topbar-user")).toBeNull();
        expect(screen.queryByTestId("my-profile-drawer")).toBeNull();
        expect(fetchMyDiscipline).not.toHaveBeenCalled();
        expect(fetchMyMonthHours).not.toHaveBeenCalled();
    });

    it("shows Workstation in the top-left corner for role WORKSTATION, before the bar's controls", () => {
        renderTopbar(StaffRoles.WORKSTATION);

        const label = screen.getByTestId("admin-topbar-workstation");
        expect(label.textContent).toBe("Workstation");
        const bar = label.parentElement;
        expect(bar?.firstElementChild).toBe(label);
    });

    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER, StaffRoles.COOK, StaffRoles.REVIEWER, null])(
        "shows no Workstation label for role %s",
        role => {
            renderTopbar(role);

            expect(screen.queryByTestId("admin-topbar-workstation")).toBeNull();
            expect(screen.queryByText("Workstation")).toBeNull();
        }
    );

    it("keeps the workload selector for role WORKSTATION", () => {
        renderTopbar(StaffRoles.WORKSTATION);

        expect(screen.getByRole("combobox")).toBeTruthy();
    });

    it("exposes the button with the My profile aria-label and keeps the user text unchanged", () => {
        renderTopbar(StaffRoles.MANAGER);

        expect(screen.getByLabelText("My profile")).toBe(screen.getByTestId("admin-topbar-profile-button"));
        expect(screen.getByTestId("admin-topbar-user").textContent).toBe("Test User");
    });
});

describe("AdminTopbar — station selector slot", () => {
    it("renders the supplied station selector", () => {
        renderTopbar(StaffRoles.WORKSTATION, "orders", <div data-testid="station-slot" />);

        expect(screen.getByTestId("station-slot")).toBeTruthy();
    });

    it("renders no slot content when none is supplied", () => {
        renderTopbar(StaffRoles.WORKSTATION);

        expect(screen.queryByTestId("station-slot")).toBeNull();
    });
});

describe("AdminTopbar — phone and desktop widths", () => {
    const originalWidth = window.innerWidth;
    afterEach(() => {
        window.innerWidth = originalWidth;
    });

    const CASES: ReadonlyArray<readonly [StaffRoles, number]> = [
        [StaffRoles.MANAGER, 375],
        [StaffRoles.MANAGER, 1280],
        [StaffRoles.SUPER_MANAGER, 375],
        [StaffRoles.SUPER_MANAGER, 1280],
    ];

    it.each([375, 1280])("keeps the Workstation label on a single line at width %i", width => {
        window.innerWidth = width;
        renderTopbar(StaffRoles.WORKSTATION);

        const label = screen.getByTestId("admin-topbar-workstation");
        expect(label.textContent).toBe("Workstation");
        expect(label.className).toContain("MuiTypography-noWrap");
    });

    it.each(CASES)("keeps the identity name on a single line for %s at width %i", (role, width) => {
        window.innerWidth = width;
        renderTopbar(role);

        const name = screen.getByTestId("admin-topbar-user");
        expect(name.textContent).toBe("Test User");
        expect(name.className).toContain("MuiTypography-noWrap");
    });
});

// The nav rows are built from the handlers AdminTopbar forwards, so a handler dropped on the way would
// leave the Aggregators row visible and dead. adminNavItems.test.tsx covers the row; this covers the wiring.
describe("AdminTopbar — Channels nav row", () => {
    it("calls onAggregatorsOpen when an OWNER taps Channels in the nav drawer", () => {
        const onAggregatorsOpen = jest.fn();
        renderTopbar(StaffRoles.OWNER, "orders", undefined, onAggregatorsOpen);
        openMenu();

        fireEvent.click(screen.getByText("Channels"));

        expect(onAggregatorsOpen).toHaveBeenCalledTimes(1);
    });

    it("calls onMenuEditorOpen when an OWNER taps Menu in the nav drawer", () => {
        const onMenuEditorOpen = jest.fn();
        renderTopbar(StaffRoles.OWNER, "orders", undefined, jest.fn(), onMenuEditorOpen);
        openMenu();

        fireEvent.click(screen.getByText("Menu"));

        expect(onMenuEditorOpen).toHaveBeenCalledTimes(1);
    });

    it.each([StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER, StaffRoles.WORKSTATION, StaffRoles.COOK, StaffRoles.REVIEWER, null])(
        "shows no Channels row in the nav drawer for role %s",
        role => {
            renderTopbar(role);
            openMenu();

            expect(screen.queryByText("Channels")).toBeNull();
            expect(screen.queryByText("Keeta")).toBeNull();
        }
    );

    it.each([StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER])("calls onMenuEditorOpen when a %s taps Menu", role => {
        const onMenuEditorOpen = jest.fn();
        renderTopbar(role, "orders", undefined, jest.fn(), onMenuEditorOpen);
        openMenu();

        fireEvent.click(screen.getByText("Menu"));

        expect(onMenuEditorOpen).toHaveBeenCalledTimes(1);
    });

    it.each([StaffRoles.WORKSTATION, StaffRoles.COOK, StaffRoles.REVIEWER, null])("shows no Menu row for role %s", role => {
        renderTopbar(role);
        openMenu();

        expect(screen.queryByText("Menu")).toBeNull();
    });
});

// Keeta's open/closed state is a small pill per shop in the bar, from md up (KeetaStorePills has its own tests).
describe("AdminTopbar — Keeta store pill", () => {
    const OPEN_SHOP = makeStore().state;

    beforeEach(() => {
        mockUseKeetaStoreState.mockReset();
        // Like the real hook, a null branch lists nothing.
        mockUseKeetaStoreState.mockImplementation(branchId => ({
            shops: branchId === null ? [] : [OPEN_SHOP],
            replaceShop: jest.fn(),
        }));
    });

    afterEach(() => {
        // A leftover stub would flip every later test in this file to the wide layout.
        Reflect.deleteProperty(window, "matchMedia");
    });

    // jsdom implements no matchMedia, so useMediaQuery reads false unless stubbed (GroupSheet.test.tsx convention).
    function stubMatchMedia(matches: boolean): void {
        Object.defineProperty(window, "matchMedia", {
            writable: true,
            configurable: true,
            value: (query: string) => ({
                matches,
                media: query,
                onchange: null,
                addListener: (): void => {},
                removeListener: (): void => {},
                addEventListener: (): void => {},
                removeEventListener: (): void => {},
                dispatchEvent: (): boolean => false,
            }),
        });
    }

    it.each([StaffRoles.COOK, StaffRoles.WORKSTATION, StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])(
        "shows the Keeta pill on a wide screen for role %s",
        role => {
            stubMatchMedia(true);
            renderTopbar(role);

            expect(screen.getByTestId("keeta-store-pill-101").getAttribute("data-tone")).toBe("open");
        }
    );

    it.each([StaffRoles.REVIEWER, null])("shows no Keeta pill for role %s", role => {
        stubMatchMedia(true);
        renderTopbar(role);

        expect(screen.queryByTestId("keeta-store-pills")).toBeNull();
        expect(mockUseKeetaStoreState).not.toHaveBeenCalledWith(expect.any(String));
    });

    it("shows no Keeta pill and reads no shops on a phone", () => {
        stubMatchMedia(false);
        renderTopbar(StaffRoles.MANAGER);

        expect(screen.queryByTestId("keeta-store-pills")).toBeNull();
        expect(mockUseKeetaStoreState).toHaveBeenCalledWith(null);
        expect(mockUseKeetaStoreState).not.toHaveBeenCalledWith(expect.any(String));
    });

    it("asks for the shops of the selected branch", () => {
        stubMatchMedia(true);
        renderTopbar(StaffRoles.MANAGER);

        expect(mockUseKeetaStoreState).toHaveBeenLastCalledWith("1");
    });

    it("shows the pill on the board tab too", () => {
        stubMatchMedia(true);
        renderTopbar(StaffRoles.MANAGER, "board");

        expect(screen.getByTestId("keeta-store-pill-101")).toBeTruthy();
    });

    it("sizes the Keeta pill like the Branch and Workload selects", () => {
        stubMatchMedia(true);
        // The app's theme, so body1 resolves to the same font size for the pill as for the selects.
        const Themed = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
            <ThemeProvider theme={baseTheme}>{children}</ThemeProvider>
        );
        renderTopbar(StaffRoles.OWNER, "orders", undefined, jest.fn(), jest.fn(), Themed);

        const pill = ownDeclarations(screen.getByTestId("keeta-store-pill-101"));
        const comboboxes = screen.getAllByRole("combobox");
        const selectRoots = comboboxes.map(combobox => {
            const root = combobox.closest(".MuiOutlinedInput-root");
            if (root === null) throw new Error("combobox is not inside an outlined input");
            return ownDeclarations(root);
        });

        expect(selectRoots).toHaveLength(2);
        selectRoots.forEach(select => {
            ["border-radius", "font-size", "font-weight"].forEach(property => {
                expect([property, select.get(property)]).not.toEqual([property, undefined]);
                expect([property, pill.get(property)]).toEqual([property, select.get(property)]);
            });
        });
        // The pill's height is 1px + 1.4375em + 8.5px; pin the select metrics it is derived from, so a MUI
        // change to the small input's inset fails here instead of silently unlevelling the pill.
        comboboxes.forEach(combobox => {
            const input = ownDeclarations(combobox);
            expect([input.get("padding"), input.get("padding-top"), input.get("height")]).toEqual([
                "8.5px 14px",
                "1px",
                "1.4375em",
            ]);
        });
        expect(pill.get("height")).toBe("calc(1.4375em + 9.5px)");
    });

    it("keeps the Branch and Workload selects at their 9999px radius and weight 500", () => {
        stubMatchMedia(true);
        renderTopbar(StaffRoles.OWNER);

        const selectRoots = screen.getAllByRole("combobox").map(combobox => {
            const root = combobox.closest(".MuiOutlinedInput-root");
            if (root === null) throw new Error("combobox is not inside an outlined input");
            return ownDeclarations(root);
        });

        expect(selectRoots).toHaveLength(2);
        selectRoots.forEach(select => {
            expect([select.get("border-radius"), select.get("font-weight")]).toEqual(["9999px", "500"]);
        });
    });

    it("keeps the pill at the select height next to the menu button on the board tab", () => {
        stubMatchMedia(true);
        renderTopbar(StaffRoles.MANAGER, "board");

        expect(screen.queryAllByRole("combobox")).toHaveLength(0);
        expect(ownDeclarations(screen.getByTestId("keeta-store-pill-101")).get("height")).toBe("calc(1.4375em + 9.5px)");
    });

    it("leaves the round menu button at its own 40 px, not the pill height", () => {
        stubMatchMedia(true);
        renderTopbar(StaffRoles.OWNER);

        const menuButton = screen.getByTestId("MenuIcon").closest("button");
        if (menuButton === null) throw new Error("MenuIcon is not inside a button");
        const button = ownDeclarations(menuButton);

        expect(button.get("height")).toBe("40px");
        expect(button.get("border-radius")).toBe("999px");
    });
});
