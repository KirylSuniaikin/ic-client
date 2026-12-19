import { jest, describe, it, expect } from "@jest/globals";
import { buildAdminNavSections } from "./adminNavItems";
import type { AdminNavHandlers } from "./adminNavItems";
import { StaffRoles } from "../../../auth/types";

function makeHandlers(): AdminNavHandlers {
    return {
        onGoToMenu: jest.fn(),
        onShiftManagementPageOpen: jest.fn(),
        onOpenHistory: jest.fn(),
        onOpenConfig: jest.fn(),
        onOpenStatistics: jest.fn(),
        onManagementPageOpen: jest.fn(),
        onPurchaseOpen: jest.fn(),
        onCashRegisterOpen: jest.fn(),
        onAccountingOpen: jest.fn(),
        onCourierDispatcherOpen: jest.fn(),
        onBlacklistopen: jest.fn(),
        onAccountManagerOpen: jest.fn(),
        onWriteOffsOpen: jest.fn(),
        onMenuEditorOpen: jest.fn(),
        onAggregatorsOpen: jest.fn(),
        onSwitchSurface: jest.fn(),
        logout: jest.fn(),
    };
}

function labelsOf(sections: ReturnType<typeof buildAdminNavSections>): string[] {
    return sections.flatMap(section => section.items.map(item => item.label));
}

describe("buildAdminNavSections", () => {
    it("always returns the Operations / Money / Management sections, in that order", () => {
        const sections = buildAdminNavSections(StaffRoles.MANAGER, makeHandlers());

        expect(sections.map(s => s.title)).toEqual(["Operations", "Money", "Management"]);
    });

    it("gives a MANAGER the full manager item set, minus Logout (pinned separately)", () => {
        const sections = buildAdminNavSections(StaffRoles.MANAGER, makeHandlers());

        expect(labelsOf(sections).sort()).toEqual(
            [
                "New Order", "Shifts", "Order History", "Statistics", "Config",
                "Inventory", "Purchase", "Cash Register", "Accounting", "Blacklist",
                "Account Manager", "Task Board", "Menu",
                // The dispatcher board (DELIVERY_SPEC.md §4), manager-and-up like Account
                // Manager and behind the same class of backend gate.
                "Delivery",
                "Spoilage",
            ].sort()
        );
        expect(labelsOf(sections)).not.toContain("Logout");
    });

    // The board is the one item a null role does NOT inherit from the manager default: it is
    // gated on isManagerRole, which is also what AdminHomePage uses to decide whether the board
    // renders at all -- a row that switched to a surface that never appears would be a dead end.
    // Write-offs is the other: the backend 403s a null role on /api/write-offs/**, so the row
    // could only ever fail (task-spec I2).
    it("gives a null role the same set as MANAGER, minus the board toggle and Spoilage", () => {
        const sections = buildAdminNavSections(null, makeHandlers());
        const managerLabels = labelsOf(buildAdminNavSections(StaffRoles.MANAGER, makeHandlers()));

        expect(labelsOf(sections).sort()).toEqual(
            managerLabels.filter(l => l !== "Task Board" && l !== "Spoilage" && l !== "Menu").sort()
        );
    });

    it("gives a COOK the cook base items plus Spoilage", () => {
        const sections = buildAdminNavSections(StaffRoles.COOK, makeHandlers());

        expect(labelsOf(sections).sort()).toEqual(
            ["New Order", "Shifts", "Order History", "Config", "Statistics", "Spoilage"].sort()
        );
    });

    it("gives a SUPERVISOR the cook base items plus Cash Register and Spoilage", () => {
        const sections = buildAdminNavSections(StaffRoles.SUPERVISOR, makeHandlers());

        expect(labelsOf(sections).sort()).toEqual(
            ["New Order", "Shifts", "Order History", "Config", "Statistics", "Cash Register", "Spoilage"].sort()
        );
    });

    // Kitchen staff log write-offs (DECISIONS Q1: COOK and above), next to Inventory.
    it.each([StaffRoles.COOK, StaffRoles.SUPERVISOR, StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])(
        "puts Spoilage in Management directly after Inventory for role %s and wires onWriteOffsOpen",
        role => {
            const handlers = makeHandlers();
            const management = buildAdminNavSections(role, handlers).find(s => s.title === "Management");
            const labels = management?.items.map(i => i.label) ?? [];
            const index = labels.indexOf("Spoilage");

            expect(index).toBeGreaterThanOrEqual(0);
            // COOK and SUPERVISOR do not see Inventory, so there Write-offs leads the section.
            expect(index).toBe(labels.includes("Inventory") ? labels.indexOf("Inventory") + 1 : 0);
            management?.items[index].onClick();

            expect(handlers.onWriteOffsOpen).toHaveBeenCalledTimes(1);
        }
    );

    it.each([StaffRoles.REVIEWER, null])("hides Spoilage from role %s", role => {
        expect(labelsOf(buildAdminNavSections(role, makeHandlers()))).not.toContain("Spoilage");
    });

    it.each([StaffRoles.COOK, StaffRoles.SUPERVISOR, StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])(
        "shows Shifts to role %s and wires onShiftManagementPageOpen",
        role => {
            const handlers = makeHandlers();
            const sections = buildAdminNavSections(role, handlers);
            const item = sections.flatMap(s => s.items).find(i => i.label === "Shifts");

            expect(item).toBeTruthy();
            item?.onClick();

            expect(handlers.onShiftManagementPageOpen).toHaveBeenCalledTimes(1);
        }
    );

    it("gives a REVIEWER only Order History", () => {
        const sections = buildAdminNavSections(StaffRoles.REVIEWER, makeHandlers());

        expect(labelsOf(sections)).toEqual(["Order History"]);
    });

    // Dispatching a rider happens DURING service, next to the order board -- so Operations,
    // not Management, which is where settings live. A cook must not see it: the backend gates
    // /api/management/delivery/** to MANAGER and up.
    it("puts Delivery in the Operations section for a MANAGER and hides it from a COOK", () => {
        const managerSections = buildAdminNavSections(StaffRoles.MANAGER, makeHandlers());
        const operations = managerSections.find(s => s.title === "Operations");

        expect(operations?.items.map(item => item.label)).toContain("Delivery");
        expect(labelsOf(buildAdminNavSections(StaffRoles.COOK, makeHandlers()))).not.toContain("Delivery");
    });

    // Account Manager moved out of the top tab strip into this drawer. It belongs in Management
    // (not Operations) and must stay behind the same role gate the backend puts on /api/staff/**,
    // or a COOK gets a menu row that can only ever answer 403.
    it("puts Account Manager in the Management section for a MANAGER", () => {
        const sections = buildAdminNavSections(StaffRoles.MANAGER, makeHandlers());
        const management = sections.find(s => s.title === "Management");

        expect(management?.items.map(item => item.label)).toContain("Account Manager");
    });

    it("wires Account Manager to onAccountManagerOpen", () => {
        const handlers = makeHandlers();
        const sections = buildAdminNavSections(StaffRoles.OWNER, handlers);
        const item = sections.flatMap(s => s.items).find(i => i.label === "Account Manager");

        expect(item).toBeTruthy();
        item?.onClick();

        expect(handlers.onAccountManagerOpen).toHaveBeenCalledTimes(1);
    });

    it.each([StaffRoles.COOK, StaffRoles.SUPERVISOR, StaffRoles.REVIEWER])(
        "hides Account Manager from role %s",
        role => {
            const sections = buildAdminNavSections(role, makeHandlers());

            expect(labelsOf(sections)).not.toContain("Account Manager");
        }
    );

    // The Channels screen (formerly Aggregators) sits behind /api/keeta/admin/**, which SecurityConfig gates to OWNER alone.
    // SUPER_MANAGER is the role worth asserting against: it shares every other manager-and-up row, so
    // a gate that merely excluded COOK would prove nothing.
    describe("Channels", () => {
        it("puts Channels in the Management section for an OWNER", () => {
            const sections = buildAdminNavSections(StaffRoles.OWNER, makeHandlers());
            const management = sections.find(s => s.title === "Management");

            expect(management?.items.map(item => item.label)).toContain("Channels");
        });

        it("wires Channels to onAggregatorsOpen", () => {
            const handlers = makeHandlers();
            const item = buildAdminNavSections(StaffRoles.OWNER, handlers)
                .flatMap(s => s.items).find(i => i.label === "Channels");

            expect(item).toBeTruthy();
            item?.onClick();

            expect(handlers.onAggregatorsOpen).toHaveBeenCalledTimes(1);
        });

        it.each([StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER, StaffRoles.SUPERVISOR, StaffRoles.COOK, StaffRoles.REVIEWER, null])(
            "hides Channels from role %s",
            role => {
                expect(labelsOf(buildAdminNavSections(role, makeHandlers()))).not.toContain("Channels");
            }
        );

        it("no longer shows a Keeta row to the OWNER", () => {
            expect(labelsOf(buildAdminNavSections(StaffRoles.OWNER, makeHandlers()))).not.toContain("Keeta");
        });

        it("leaves the OWNER's other rows exactly as a SUPER_MANAGER's, plus Channels", () => {
            const owner = labelsOf(buildAdminNavSections(StaffRoles.OWNER, makeHandlers()));
            const superManager = labelsOf(buildAdminNavSections(StaffRoles.SUPER_MANAGER, makeHandlers()));

            expect(owner.filter(label => label !== "Channels").sort()).toEqual(superManager.sort());
        });
    });

    // A manager sees only the Modifiers section of the screen (the screen decides that); the nav row itself is
    // manager-and-up. SUPER_MANAGER is asserted explicitly, as it shares every other manager row.
    describe("Menu", () => {
        it.each([StaffRoles.OWNER, StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER])("shows Menu to role %s", role => {
            const management = buildAdminNavSections(role, makeHandlers()).find(s => s.title === "Management");

            expect(management?.items.map(item => item.label)).toContain("Menu");
        });

        it("puts Menu before Channels, after the other Management rows", () => {
            const labels = buildAdminNavSections(StaffRoles.OWNER, makeHandlers()).find(s => s.title === "Management")?.items.map(item => item.label) ?? [];

            expect(labels.slice(-2)).toEqual(["Menu", "Channels"]);
        });

        it("puts Menu right before Channels in the Management section for an OWNER", () => {
            const management = buildAdminNavSections(StaffRoles.OWNER, makeHandlers()).find(s => s.title === "Management");
            const labels = management?.items.map(item => item.label) ?? [];

            expect(labels.indexOf("Menu")).toBeGreaterThan(-1);
            expect(labels.indexOf("Channels")).toBe(labels.indexOf("Menu") + 1);
        });

        it("wires Menu to onMenuEditorOpen", () => {
            const handlers = makeHandlers();
            const item = buildAdminNavSections(StaffRoles.OWNER, handlers).flatMap(s => s.items).find(i => i.label === "Menu");

            item?.onClick();

            expect(item).toBeTruthy();
            expect(handlers.onMenuEditorOpen).toHaveBeenCalledTimes(1);
        });

        it.each([StaffRoles.SUPERVISOR, StaffRoles.COOK, StaffRoles.REVIEWER, null])(
            "hides Menu from role %s",
            role => {
                expect(labelsOf(buildAdminNavSections(role, makeHandlers()))).not.toContain("Menu");
            }
        );
    });

    // One row, not two: whichever surface you are NOT on is the one worth offering.
    describe("order desk / task board toggle", () => {
        it("offers Task Board while the order desk is showing", () => {
            const sections = buildAdminNavSections(StaffRoles.MANAGER, makeHandlers(), "orders");
            const operations = sections.find(s => s.title === "Operations");

            expect(operations?.items.map(i => i.label)).toContain("Task Board");
            expect(labelsOf(sections)).not.toContain("Order Board");
        });

        it("offers Order Board while the task board is showing", () => {
            const sections = buildAdminNavSections(StaffRoles.MANAGER, makeHandlers(), "board");
            const operations = sections.find(s => s.title === "Operations");

            expect(operations?.items.map(i => i.label)).toContain("Order Board");
            expect(labelsOf(sections)).not.toContain("Task Board");
        });

        it("defaults to the order desk when no tab is given", () => {
            expect(labelsOf(buildAdminNavSections(StaffRoles.OWNER, makeHandlers()))).toContain("Task Board");
        });

        it("wires the toggle to onSwitchSurface in both directions", () => {
            const handlers = makeHandlers();

            const fromDesk = buildAdminNavSections(StaffRoles.OWNER, handlers, "orders")
                .flatMap(s => s.items).find(i => i.label === "Task Board");
            fromDesk?.onClick();
            const fromBoard = buildAdminNavSections(StaffRoles.OWNER, handlers, "board")
                .flatMap(s => s.items).find(i => i.label === "Order Board");
            fromBoard?.onClick();

            expect(handlers.onSwitchSurface).toHaveBeenCalledTimes(2);
        });

        it.each([StaffRoles.COOK, StaffRoles.SUPERVISOR, StaffRoles.REVIEWER])(
            "offers no board toggle to role %s, in either direction",
            role => {
                for (const tab of ["orders", "board"] as const) {
                    const labels = labelsOf(buildAdminNavSections(role, makeHandlers(), tab));

                    expect(labels).not.toContain("Task Board");
                    expect(labels).not.toContain("Order Board");
                }
            }
        );
    });

    it("wires each item's onClick to the matching handler", () => {
        const handlers = makeHandlers();
        const sections = buildAdminNavSections(StaffRoles.MANAGER, handlers);
        const purchase = sections.flatMap(s => s.items).find(item => item.label === "Purchase");

        expect(purchase).toBeTruthy();
        purchase?.onClick();

        expect(handlers.onPurchaseOpen).toHaveBeenCalledTimes(1);
    });
});
