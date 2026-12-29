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
        onLearnOpen: jest.fn(),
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

    const MANAGER_ROWS = [
        "Shifts", "Order History", "Statistics", "Config",
        "Inventory", "Purchase", "Cash Register", "Blacklist",
        "Account Manager", "Delivery", "Spoilage",
    ];

    // The §6 matrix, one row per role, on the order desk. Spoilage (main's feature) is offered to
    // COOK and the manager-level set only.
    it.each([
        [StaffRoles.WORKSTATION, ["New Order", "Order History", "Config", "Inventory"]],
        [StaffRoles.COOK, ["Shifts", "Spoilage", "Learn"]],
        [StaffRoles.MANAGER, [...MANAGER_ROWS, "Menu", "Learn"]],
        [StaffRoles.SUPER_MANAGER, [...MANAGER_ROWS, "Task Board", "Menu", "Learn"]],
        [StaffRoles.OWNER, [...MANAGER_ROWS, "Accounting", "Task Board", "Menu", "Channels", "Learn"]],
        [StaffRoles.REVIEWER, ["Order History"]],
    ])("shows role %s exactly its matrix row set", (role, expected) => {
        const labels = labelsOf(buildAdminNavSections(role, makeHandlers(), "orders"));

        expect([...labels].sort()).toEqual([...expected].sort());
        expect(labels).not.toContain("Logout");
    });

    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.COOK, StaffRoles.WORKSTATION])(
        "shows no Accounting row to role %s",
        role => {
            expect(labelsOf(buildAdminNavSections(role, makeHandlers()))).not.toContain("Accounting");
        }
    );

    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER, StaffRoles.COOK, StaffRoles.REVIEWER])(
        "shows no New Order row to role %s",
        role => {
            expect(labelsOf(buildAdminNavSections(role, makeHandlers()))).not.toContain("New Order");
        }
    );

    it("offers Order Board on the task board to SUPER_MANAGER and OWNER but not to MANAGER", () => {
        const onBoard = (role: StaffRoles): string[] =>
            labelsOf(buildAdminNavSections(role, makeHandlers(), "board"));

        expect(onBoard(StaffRoles.SUPER_MANAGER)).toContain("Order Board");
        expect(onBoard(StaffRoles.OWNER)).toContain("Order Board");
        expect(onBoard(StaffRoles.MANAGER)).not.toContain("Order Board");
    });

    // The backend 403s a null role on /api/write-offs/**, so the row could only ever fail
    // (task-spec I2).
    it("gives a null role the same set as MANAGER, minus Spoilage, Menu and Learn", () => {
        const sections = buildAdminNavSections(null, makeHandlers());
        const managerLabels = labelsOf(buildAdminNavSections(StaffRoles.MANAGER, makeHandlers()));

        expect(labelsOf(sections).sort()).toEqual(
            managerLabels.filter(l => l !== "Spoilage" && l !== "Menu" && l !== "Learn").sort()
        );
    });

    it("gives a COOK only Shifts, Spoilage and Learn", () => {
        const sections = buildAdminNavSections(StaffRoles.COOK, makeHandlers());

        expect(labelsOf(sections).sort()).toEqual(["Learn", "Shifts", "Spoilage"]);
    });

    it("gives a WORKSTATION exactly New Order, Order History, Config and Inventory, and no Shifts", () => {
        const sections = buildAdminNavSections(StaffRoles.WORKSTATION, makeHandlers());

        expect(labelsOf(sections).sort()).toEqual(["Config", "Inventory", "New Order", "Order History"]);
        expect(labelsOf(sections)).not.toContain("Shifts");
    });

    it("opens the inventory screen from a WORKSTATION's Inventory row", () => {
        const handlers = makeHandlers();
        const inventory = buildAdminNavSections(StaffRoles.WORKSTATION, handlers)
            .flatMap(s => s.items)
            .find(item => item.label === "Inventory");

        inventory?.onClick();

        expect(handlers.onManagementPageOpen).toHaveBeenCalledTimes(1);
    });

    describe("partial handlers", () => {
        it("omits a row whose handler is not supplied", () => {
            const {onShiftManagementPageOpen: _omitted, ...rest} = makeHandlers();

            expect(labelsOf(buildAdminNavSections(StaffRoles.COOK, rest))).not.toContain("Shifts");
        });

        it("builds only the rows whose handlers are supplied", () => {
            const onOpenHistory = jest.fn();
            const sections = buildAdminNavSections(StaffRoles.WORKSTATION, {logout: jest.fn(), onOpenHistory});

            expect(labelsOf(sections)).toEqual(["Order History"]);
            sections.flatMap(s => s.items)[0].onClick();
            expect(onOpenHistory).toHaveBeenCalledTimes(1);
        });

        it("omits the surface toggle when onSwitchSurface is not supplied", () => {
            const sections = buildAdminNavSections(StaffRoles.OWNER, {logout: jest.fn()});

            expect(labelsOf(sections)).toEqual([]);
        });
    });

    // Kitchen staff log write-offs (DECISIONS Q1: COOK and above), next to Inventory.
    it.each([StaffRoles.COOK, StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])(
        "puts Spoilage in Management directly after Inventory for role %s and wires onWriteOffsOpen",
        role => {
            const handlers = makeHandlers();
            const management = buildAdminNavSections(role, handlers).find(s => s.title === "Management");
            const labels = management?.items.map(i => i.label) ?? [];
            const index = labels.indexOf("Spoilage");

            expect(index).toBeGreaterThanOrEqual(0);
            // A COOK does not see Inventory, so there Spoilage leads the section.
            expect(index).toBe(labels.includes("Inventory") ? labels.indexOf("Inventory") + 1 : 0);
            management?.items[index].onClick();

            expect(handlers.onWriteOffsOpen).toHaveBeenCalledTimes(1);
        }
    );

    it.each([StaffRoles.WORKSTATION, StaffRoles.REVIEWER, null])("hides Spoilage from role %s", role => {
        expect(labelsOf(buildAdminNavSections(role, makeHandlers()))).not.toContain("Spoilage");
    });

    it.each([StaffRoles.COOK, StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])(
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

    it.each([StaffRoles.COOK, StaffRoles.WORKSTATION, StaffRoles.REVIEWER])(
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

        it.each([StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER, StaffRoles.WORKSTATION, StaffRoles.COOK, StaffRoles.REVIEWER, null])(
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

            // Accounting is the OWNER's other extra row on this branch.
            expect(owner.filter(label => label !== "Channels" && label !== "Accounting").sort()).toEqual(superManager.sort());
        });
    });

    describe("Menu", () => {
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

        it.each([StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER])("offers %s Menu, wired, and no Channels", role => {
            const handlers = makeHandlers();
            const items = buildAdminNavSections(role, handlers).flatMap(s => s.items);

            items.find(i => i.label === "Menu")?.onClick();

            expect(handlers.onMenuEditorOpen).toHaveBeenCalledTimes(1);
            expect(items.map(i => i.label)).not.toContain("Channels");
        });

        it.each([StaffRoles.WORKSTATION, StaffRoles.COOK, StaffRoles.REVIEWER, null])(
            "hides Menu from role %s",
            role => {
                expect(labelsOf(buildAdminNavSections(role, makeHandlers()))).not.toContain("Menu");
            }
        );
    });

    // One row, not two: whichever surface you are NOT on is the one worth offering.
    describe("order desk / task board toggle", () => {
        it("offers Task Board while the order desk is showing", () => {
            const sections = buildAdminNavSections(StaffRoles.SUPER_MANAGER, makeHandlers(), "orders");
            const operations = sections.find(s => s.title === "Operations");

            expect(operations?.items.map(i => i.label)).toContain("Task Board");
            expect(labelsOf(sections)).not.toContain("Order Board");
        });

        it("offers Order Board while the task board is showing", () => {
            const sections = buildAdminNavSections(StaffRoles.SUPER_MANAGER, makeHandlers(), "board");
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

        it.each([StaffRoles.MANAGER, StaffRoles.COOK, StaffRoles.WORKSTATION, StaffRoles.REVIEWER])(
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

// Managers get Menu too; the screen itself limits them to their own sections.
describe("buildAdminNavSections: the Menu row", () => {
    const build = (role: StaffRoles | null) => buildAdminNavSections(role, makeHandlers(), "orders");

    it.each([StaffRoles.OWNER, StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER])("shows Menu to role %s", role => {
        const management = build(role).find(s => s.title === "Management");

        expect(management?.items.map(item => item.label)).toContain("Menu");
    });

    it.each([StaffRoles.WORKSTATION, StaffRoles.COOK, StaffRoles.REVIEWER, null])("hides Menu from role %s", role => {
        expect(labelsOf(build(role))).not.toContain("Menu");
    });

    it("puts Menu before Channels, after the other Management rows, with Learn last", () => {
        const labels = build(StaffRoles.OWNER).find(s => s.title === "Management")?.items.map(item => item.label) ?? [];

        expect(labels.slice(-3)).toEqual(["Menu", "Channels", "Learn"]);
    });

    it.each([StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER])("shows %s no Channels row", role => {
        expect(labelsOf(build(role))).not.toContain("Channels");
    });
});

// Learn belongs to people with their own account; the shared kitchen tablet and the reviewer login have no lessons.
describe("buildAdminNavSections: the Learn row", () => {
    it.each([StaffRoles.COOK, StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])(
        "offers %s Learn in the Management section, wired to onLearnOpen",
        role => {
            const handlers = makeHandlers();
            const management = buildAdminNavSections(role, handlers).find(s => s.title === "Management");
            const learn = management?.items.find(item => item.label === "Learn");

            learn?.onClick();

            expect(handlers.onLearnOpen).toHaveBeenCalledTimes(1);
        },
    );

    it.each([StaffRoles.WORKSTATION, StaffRoles.REVIEWER, null])("hides Learn from role %s", role => {
        expect(labelsOf(buildAdminNavSections(role, makeHandlers()))).not.toContain("Learn");
    });

    it("leaves the row out when the shell supplies no handler", () => {
        const { onLearnOpen: _unused, ...rest } = makeHandlers();

        expect(labelsOf(buildAdminNavSections(StaffRoles.OWNER, rest))).not.toContain("Learn");
    });
});
