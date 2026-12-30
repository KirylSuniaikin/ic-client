import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { UseStaffAccountsResult } from "../hooks/useStaffAccounts";
import type { UseRosterScoresResult } from "../../discipline/hooks/useRosterScores";
import type { CreateWorkstationRequest, CreatedWorkstationTO, HireStaffRequest, HiredStaffTO, StaffAdminTO, UpdateStaffDetailsRequest, UpdateStaffPayrollRequest } from "../types";

// The staff auth context decodes a JWT out of storage on mount; the screen reads `userId`
// (for the self-guard on the row actions), so stub the hook rather than standing up a real
// provider (same pattern as AccountingReportPopup.test.tsx).
const mockUseAuth = jest.fn<{ branchId: string | null; userId: number | null }, []>();
jest.mock("../../../auth/context/AuthProvider", () => ({
    useAuth: () => mockUseAuth(),
}));

// Isolates AccountManagerScreen's own composition (list rendering, OWNER-only price column,
// Hire button wiring) from the hook's own internals, which have their own useStaffAccounts.test.ts.
jest.mock("../hooks/useStaffAccounts");

// Manual mock at shared/api/__mocks__/management.ts. The screen fetches the Telegram bot
// username directly (not through useStaffAccounts), so it needs its own mock here.
jest.mock("../../../../shared/api/management");

// useBranchScope reads this context; canSwitch is branches.length > 1, so the fixture decides
// whether a selector renders. Mirrors HireStaffDrawer.test.tsx's stub.
type Branch = { id: string; externalId: string; branchNo: number; branchName: string; locale: string;
                 latitude: number | null; longitude: number | null };
const homeBranch: Branch = { id: "branch-1", externalId: "b1", branchNo: 1, branchName: "Main", locale: "BH", latitude: null, longitude: null };
const secondBranch: Branch = { id: "branch-2", externalId: "b2", branchNo: 2, branchName: "Seef", locale: "BH", latitude: null, longitude: null };
const mockUseManagementBranchScope = jest.fn<{ branches: Branch[]; homeBranch: Branch | null }, []>();
jest.mock("../../_shared/context/ManagementBranchScope", () => ({
    useManagementBranchScope: () => mockUseManagementBranchScope(),
}));

// HireStaffDrawer has its own dedicated test file — stub it here so this file only asserts
// that AccountManagerScreen opens/closes it and wires `create` through.
function mockHireStaffDrawer({ open, botUsername }: { open: boolean; onClose: () => void; create: unknown; botUsername?: string | null }): JSX.Element {
    return <div data-testid="hire-staff-drawer-stub" data-open={open ? "true" : "false"} data-botusername={botUsername ?? ""} />;
}
jest.mock("./HireStaffDrawer", () => ({
    __esModule: true,
    default: mockHireStaffDrawer,
}));

function mockCreateWorkstationDrawer({ open }: { open: boolean; onClose: () => void; create: unknown; defaultBranchId?: string }): JSX.Element {
    return <div data-testid="create-workstation-drawer-stub" data-open={open ? "true" : "false"} />;
}
jest.mock("./CreateWorkstationDrawer", () => ({
    __esModule: true,
    default: mockCreateWorkstationDrawer,
}));

// Both have their own test files; here they only need to report whether the screen opened them.
function mockResetPasswordDrawer({ open, target }: { open: boolean; target: StaffAdminTO | null; onClose: () => void; resetPassword: unknown }): JSX.Element {
    return <div data-testid="reset-password-drawer-stub" data-open={open ? "true" : "false"} data-target={target ? String(target.id) : ""} />;
}
jest.mock("./ResetPasswordDrawer", () => ({
    __esModule: true,
    default: mockResetPasswordDrawer,
}));

// Has its own dedicated test file -- here it only needs to report whether the screen opened it
// for the clicked row, mirroring the ResetPasswordDrawer/HireStaffDrawer stubs above.
function mockEditStaffDrawer({ open, target }: { open: boolean; target: StaffAdminTO | null; callerRole: unknown; onClose: () => void; updateDetails: unknown; changeBranch: unknown; updatePayroll: unknown; setEnabled: unknown }): JSX.Element {
    return <div data-testid="edit-staff-drawer-stub" data-open={open ? "true" : "false"} data-target={target ? String(target.id) : ""} />;
}
jest.mock("./EditStaffDrawer", () => ({
    __esModule: true,
    default: mockEditStaffDrawer,
}));

// Roster scores have their own hook tests; the screen only reads the map. The empty default keeps
// the pre-discipline assertions free of badges.
const mockUseRosterScores = jest.fn<UseRosterScoresResult, [string]>();
jest.mock("../../discipline/hooks/useRosterScores", () => ({
    useRosterScores: (branchId: string) => mockUseRosterScores(branchId),
}));

// Has its own test file -- the stub only reports whether the screen opened it for the clicked row.
function mockDisciplineDrawer({ open, target }: { open: boolean; target: StaffAdminTO | null }): JSX.Element {
    return <div data-testid="discipline-drawer-stub" data-open={open ? "true" : "false"} data-target={target ? String(target.id) : ""} />;
}
jest.mock("../../discipline/components/DisciplineDrawer", () => ({
    __esModule: true,
    default: mockDisciplineDrawer,
}));

import { useStaffAccounts } from "../hooks/useStaffAccounts";
import { fetchTelegramBotUsername, generateTelegramConnectToken } from "../../../../shared/api/management";
import AccountManagerScreen from "./AccountManagerScreen";

const mockUseStaffAccounts = jest.mocked(useStaffAccounts);
const mockFetchTelegramBotUsername = jest.mocked(fetchTelegramBotUsername);
const mockGenerateTelegramConnectToken = jest.mocked(generateTelegramConnectToken);

function makeStaff(overrides: Partial<StaffAdminTO> = {}): StaffAdminTO {
    return {
        id: 1,
        username: "casey.cook",
        fullName: "Casey Cook",
        role: StaffRoles.COOK,
        branchId: "branch-1",
        pricePerHour: null,
        enabled: true,
        cprNumber: null,
        basicSalary: null,
        housingAllowance: null,
        transportAllowance: null,
        telegramConnected: false,
        ...overrides,
    };
}

function staffAccountsValue(overrides: Partial<UseStaffAccountsResult> = {}): UseStaffAccountsResult {
    return {
        staff: [],
        loading: false,
        error: null,
        create: jest.fn<Promise<HiredStaffTO>, [HireStaffRequest]>(),
        createWorkstation: jest.fn<Promise<CreatedWorkstationTO>, [CreateWorkstationRequest]>(),
        resetPassword: jest.fn<Promise<void>, [number, string]>(),
        resetWorkstationCode: jest.fn<Promise<string>, [number]>(),
        setEnabled: jest.fn<Promise<StaffAdminTO>, [number, boolean]>(),
        disconnectTelegram: jest.fn<Promise<StaffAdminTO>, [number]>(),
        changeBranch: jest.fn<Promise<StaffAdminTO>, [number, string]>(),
        updatePayroll: jest.fn<Promise<StaffAdminTO>, [number, UpdateStaffPayrollRequest]>(),
        updateDetails: jest.fn<Promise<StaffAdminTO>, [number, UpdateStaffDetailsRequest]>(),
        refresh: jest.fn<void, []>(),
        ...overrides,
    };
}

function openRowMenu(id: number): void {
    fireEvent.click(screen.getByTestId(`staff-row-menu-${id}`));
}

// MUI marks a disabled MenuItem with aria-disabled (it is an li, not a button).
const isItemDisabled = (testId: string): boolean => screen.getByTestId(testId).getAttribute("aria-disabled") === "true";

describe("AccountManagerScreen", () => {
    // review-feedback-D.md Issue 7 (hygiene): restore the original descriptor rather than leaving
    // the redefined `navigator.clipboard` in place for tests outside this file/run order.
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");

    beforeEach(() => {
        jest.clearAllMocks();
        mockUseAuth.mockReturnValue({ branchId: "branch-1", userId: 99 });
        mockUseManagementBranchScope.mockReturnValue({ branches: [homeBranch], homeBranch });
        mockUseStaffAccounts.mockReturnValue(staffAccountsValue());
        mockUseRosterScores.mockReturnValue({ scores: new Map(), loading: false, error: null, refresh: jest.fn<void, []>() });
        mockFetchTelegramBotUsername.mockResolvedValue({ botUsername: "icpizza_bot" });
        mockGenerateTelegramConnectToken.mockResolvedValue({ token: "server-issued-token" });
        Object.defineProperty(navigator, "clipboard", {
            value: { writeText: jest.fn<Promise<void>, [string]>().mockResolvedValue(undefined) },
            configurable: true,
        });
    });

    afterEach(() => {
        if (originalClipboard) {
            Object.defineProperty(navigator, "clipboard", originalClipboard);
        } else {
            // jsdom defines no `clipboard` property at all by default, so there is nothing to
            // restore -- `Reflect.deleteProperty` (unlike `delete navigator.clipboard`) needs no
            // type assertion, since lib.dom's `Navigator.clipboard` is typed as non-optional.
            Reflect.deleteProperty(navigator, "clipboard");
        }
    });

    it("renders fullName with username fallback for staff whose fullName is null", () => {
        mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
            staff: [
                makeStaff({ id: 1, fullName: "Casey Cook", username: "casey.cook" }),
                makeStaff({ id: 2, fullName: null, username: "no.name.yet" }),
            ],
        }));

        render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

        expect(within(screen.getByTestId("staff-row-1")).getByText("Casey Cook")).toBeTruthy();
        // Row 2 has no fullName -- both the Name and Login cells fall back to the username,
        // so "no.name.yet" legitimately appears twice within that one row.
        expect(within(screen.getByTestId("staff-row-2")).getAllByText("no.name.yet")).toHaveLength(2);
    });

    it("omits the price/hour column for a non-OWNER viewer", () => {
        mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [makeStaff({ pricePerHour: 5 })] }));

        render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

        expect(screen.queryByText("Price/hour")).toBeNull();
    });

    it("shows the price/hour column for an OWNER viewer, blank when pricePerHour is null", () => {
        mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
            staff: [makeStaff({ id: 1, pricePerHour: null })],
        }));

        render(<AccountManagerScreen open role={StaffRoles.OWNER} branch={homeBranch} onClose={jest.fn()} />);

        expect(screen.getByText("Price/hour")).toBeTruthy();
    });

    // Replaces the old "a city role fetches every branch at once" behaviour: the roster is now
    // always one branch, and a city-level caller switches between them.
    it("scopes the fetch to the branch in scope", () => {
        mockUseManagementBranchScope.mockReturnValue({ branches: [homeBranch], homeBranch });

        render(<AccountManagerScreen open role={StaffRoles.OWNER} branch={homeBranch} onClose={jest.fn()} />);

        expect(mockUseStaffAccounts).toHaveBeenCalledWith("branch-1");
    });

    it("offers no branch selector when only one branch is in scope", () => {
        mockUseManagementBranchScope.mockReturnValue({ branches: [homeBranch], homeBranch });

        render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

        expect(screen.queryByTestId("staff-filter-branch")).toBeNull();
    });

    it("offers a branch selector when more than one branch is in scope", () => {
        mockUseManagementBranchScope.mockReturnValue({ branches: [homeBranch, secondBranch], homeBranch });

        render(<AccountManagerScreen open role={StaffRoles.OWNER} branch={homeBranch} onClose={jest.fn()} />);

        expect(screen.getByTestId("staff-filter-branch")).toBeTruthy();
    });

    it("opens the HireStaffDrawer from the + button's Personal account choice", () => {
        render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

        expect(screen.getByTestId("hire-staff-drawer-stub").getAttribute("data-open")).toBe("false");

        fireEvent.click(screen.getByTestId("staff-add-button"));
        fireEvent.click(screen.getByTestId("add-account-personal"));

        expect(screen.getByTestId("hire-staff-drawer-stub").getAttribute("data-open")).toBe("true");
    });

    // Pass-through: the screen already fetches botUsername once on mount for its own per-row
    // Telegram flow; HireStaffDrawer must receive that same value rather than fetching it itself.
    it("passes the fetched botUsername through to HireStaffDrawer", async () => {
        render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

        await waitFor(() => expect(mockFetchTelegramBotUsername).toHaveBeenCalled());

        await waitFor(() =>
            expect(screen.getByTestId("hire-staff-drawer-stub").getAttribute("data-botusername")).toBe("icpizza_bot")
        );
    });

    it("surfaces a hook error via the ErrorSnackbar", () => {
        mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ error: "HTTP 500" }));

        render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

        expect(screen.getByText("HTTP 500")).toBeTruthy();
    });

    it("hides deactivated accounts by default and reveals them under All", () => {
        mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
            staff: [makeStaff({ id: 1 }), makeStaff({ id: 2, username: "gone", enabled: false })],
        }));

        render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

        expect(screen.getByTestId("staff-row-1")).toBeTruthy();
        expect(screen.queryByTestId("staff-row-2")).toBeNull();

        fireEvent.click(screen.getByTestId("staff-filter-all"));

        expect(screen.getByTestId("staff-row-2")).toBeTruthy();
        expect(screen.getByTestId("staff-deactivated-chip-2")).toBeTruthy();
    });

    it("offers no actions on the caller's own row", () => {
        mockUseAuth.mockReturnValue({ branchId: "branch-1", userId: 1 });
        mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
            staff: [makeStaff({ id: 1, role: StaffRoles.COOK })],
        }));

        render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

        openRowMenu(1);

        expect(screen.queryByTestId("staff-reset-1")).toBeNull();
        expect(screen.queryByTestId("staff-edit-1")).toBeNull();
        expect(screen.getByTestId("staff-telegram-copy-1")).toBeTruthy();
    });

    it("offers no actions on a peer the caller may not administer", () => {
        mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
            staff: [makeStaff({ id: 3, role: StaffRoles.MANAGER })],
        }));

        render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

        openRowMenu(3);

        expect(screen.queryByTestId("staff-reset-3")).toBeNull();
        expect(screen.queryByTestId("staff-edit-3")).toBeNull();
    });

    describe("content creator accounts", () => {
        const creator = (): StaffAdminTO => makeStaff({
            id: 12, fullName: "Noor Creator", username: "noor.creator", role: StaffRoles.CONTENT_CREATOR,
        });

        it("labels the role in words on the roster and in the role filter", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [creator()] }));

            render(<AccountManagerScreen open role={StaffRoles.OWNER} branch={homeBranch} onClose={jest.fn()} />);

            expect(within(screen.getByTestId("staff-row-12")).getByText("Content Creator")).toBeTruthy();
            expect(screen.queryByText("CONTENT_CREATOR")).toBeNull();
            fireEvent.mouseDown(within(screen.getByTestId("staff-filter-role")).getByRole("combobox"));
            expect(screen.getByRole("option", { name: "Content Creator" })).toBeTruthy();
        });

        it("lets an OWNER manage the account", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [creator()] }));

            render(<AccountManagerScreen open role={StaffRoles.OWNER} branch={homeBranch} onClose={jest.fn()} />);
            openRowMenu(12);

            expect(screen.getByTestId("staff-reset-12")).toBeTruthy();
            expect(screen.getByTestId("staff-edit-12")).toBeTruthy();
        });

        it("offers a SUPER_MANAGER no actions on it", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [creator()] }));

            render(<AccountManagerScreen open role={StaffRoles.SUPER_MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            openRowMenu(12);

            expect(screen.queryByTestId("staff-reset-12")).toBeNull();
            expect(screen.queryByTestId("staff-edit-12")).toBeNull();
        });
    });

    // Reset password stays exactly as it was before the consolidation -- its own icon, its own
    // drawer -- so this proves the change to the other three buttons did not touch it.
    it("opens the reset drawer for the chosen row", async () => {
        mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [makeStaff({ id: 4 })] }));

        render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

        expect(screen.getByTestId("reset-password-drawer-stub").getAttribute("data-open")).toBe("false");

        openRowMenu(4);
        fireEvent.click(screen.getByTestId("staff-reset-4"));

        const stub = screen.getByTestId("reset-password-drawer-stub");
        expect(stub.getAttribute("data-open")).toBe("true");
        expect(stub.getAttribute("data-target")).toBe("4");
        await waitFor(() => expect(screen.queryByTestId("staff-reset-4")).toBeNull());
    });

    // Change branch, Edit payroll and Deactivate/Reactivate were consolidated into one Edit
    // button opening EditStaffDrawer -- their old per-row icons must no longer render.
    it("no longer renders the old change-branch, edit-payroll or deactivate/reactivate buttons", () => {
        mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
            staff: [makeStaff({ id: 5 }), makeStaff({ id: 6, enabled: false })],
        }));

        render(<AccountManagerScreen open role={StaffRoles.OWNER} branch={homeBranch} onClose={jest.fn()} />);
        fireEvent.click(screen.getByTestId("staff-filter-all"));
        openRowMenu(5);
        openRowMenu(6);

        expect(screen.queryByTestId("staff-change-branch-5")).toBeNull();
        expect(screen.queryByTestId("staff-edit-payroll-5")).toBeNull();
        expect(screen.queryByTestId("staff-deactivate-5")).toBeNull();
        expect(screen.queryByTestId("staff-reactivate-6")).toBeNull();
    });

    it("opens EditStaffDrawer with the clicked row as target, for any administrable row", () => {
        mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [makeStaff({ id: 8 })] }));

        render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

        expect(screen.getByTestId("edit-staff-drawer-stub").getAttribute("data-open")).toBe("false");

        openRowMenu(8);
        fireEvent.click(screen.getByTestId("staff-edit-8"));

        const stub = screen.getByTestId("edit-staff-drawer-stub");
        expect(stub.getAttribute("data-open")).toBe("true");
        expect(stub.getAttribute("data-target")).toBe("8");
    });

    it("offers the Edit action to a non-OWNER viewer too -- payroll/price gating now lives inside the drawer", () => {
        mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [makeStaff({ id: 11 })] }));

        render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

        openRowMenu(11);

        expect(screen.getByTestId("staff-edit-11")).toBeTruthy();
    });

    // It stopped being a tab and became a full-screen surface opened from the nav drawer's
    // Management section, so `open` and a way back out are now part of its contract.
    describe("full-screen presentation", () => {
        it("renders nothing while closed", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [makeStaff({ id: 1 })] }));

            render(<AccountManagerScreen open={false} role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            expect(screen.queryByTestId("staff-row-1")).toBeNull();
        });

        it("calls onClose from the top bar's back arrow", () => {
            const onClose = jest.fn();
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [makeStaff({ id: 1 })] }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={onClose} />);

            fireEvent.click(screen.getByLabelText("back"));

            expect(onClose).toHaveBeenCalledTimes(1);
        });

        it("shows an empty state instead of a bare table when the branch has nobody active", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [] }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            expect(screen.getByTestId("staff-empty-state")).toBeTruthy();
        });
    });

    describe("role filter", () => {
        it("offers only the roles actually present on this branch", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [
                    makeStaff({ id: 1, role: StaffRoles.COOK }),
                    makeStaff({ id: 2, role: StaffRoles.COOK }),
                    makeStaff({ id: 3, role: StaffRoles.REVIEWER }),
                ],
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            fireEvent.mouseDown(within(screen.getByTestId("staff-filter-role")).getByRole("combobox"));

            expect(screen.getByRole("option", { name: "Cook" })).toBeTruthy();
            expect(screen.getByRole("option", { name: "Reviewer" })).toBeTruthy();
            expect(screen.queryByRole("option", { name: "Manager" })).toBeNull();
        });

        it("narrows the roster to the chosen role", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [
                    makeStaff({ id: 1, role: StaffRoles.COOK }),
                    makeStaff({ id: 2, role: StaffRoles.REVIEWER }),
                ],
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            fireEvent.mouseDown(within(screen.getByTestId("staff-filter-role")).getByRole("combobox"));
            fireEvent.click(screen.getByRole("option", { name: "Reviewer" }));

            expect(screen.queryByTestId("staff-row-1")).toBeNull();
            expect(screen.getByTestId("staff-row-2")).toBeTruthy();
        });

        // The two filters are independent: a deactivated cook must stay hidden under Active even
        // when the role filter selects cooks.
        it("combines with the active/all filter rather than replacing it", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [
                    makeStaff({ id: 1, role: StaffRoles.COOK, enabled: true }),
                    makeStaff({ id: 2, role: StaffRoles.COOK, enabled: false }),
                ],
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            fireEvent.mouseDown(within(screen.getByTestId("staff-filter-role")).getByRole("combobox"));
            fireEvent.click(screen.getByRole("option", { name: "Cook" }));

            expect(screen.getByTestId("staff-row-1")).toBeTruthy();
            expect(screen.queryByTestId("staff-row-2")).toBeNull();

            fireEvent.click(screen.getByTestId("staff-filter-all"));

            expect(screen.getByTestId("staff-row-2")).toBeTruthy();
        });
    });

    describe("Telegram status", () => {
        it("shows a connected indicator and no copy button for a row with telegramConnected true", async () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 1, telegramConnected: true })],
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            await waitFor(() => expect(mockFetchTelegramBotUsername).toHaveBeenCalled());

            expect(screen.getByTestId("staff-telegram-connected-1")).toBeTruthy();
            // Administrable row: the trigger exists, but with Edit and Reset only.
            openRowMenu(1);
            expect(screen.queryByTestId("staff-telegram-copy-1")).toBeNull();
        });

        it("offers Disconnect Telegram only for a linked row, and unlinks after confirmation", async () => {
            const disconnectTelegram = jest.fn<Promise<StaffAdminTO>, [number]>().mockResolvedValue(makeStaff({ id: 1, telegramConnected: false }));
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 1, telegramConnected: true }), makeStaff({ id: 2, telegramConnected: false })],
                disconnectTelegram,
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            openRowMenu(2);
            expect(screen.queryByTestId("staff-telegram-disconnect-2")).toBeNull();
            fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

            openRowMenu(1);
            fireEvent.click(screen.getByTestId("staff-telegram-disconnect-1"));
            expect(disconnectTelegram).not.toHaveBeenCalled();

            fireEvent.click(await screen.findByTestId("disconnect-telegram-confirm"));

            await waitFor(() => expect(disconnectTelegram).toHaveBeenCalledWith(1));
        });

        it("unlinks straight from the visible button next to the connected badge", async () => {
            const disconnectTelegram = jest.fn<Promise<StaffAdminTO>, [number]>().mockResolvedValue(makeStaff({ id: 1, telegramConnected: false }));
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 1, telegramConnected: true })],
                disconnectTelegram,
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            fireEvent.click(screen.getAllByTestId("staff-telegram-unlink-btn-1")[0]);
            expect(disconnectTelegram).not.toHaveBeenCalled();
            fireEvent.click(await screen.findByTestId("disconnect-telegram-confirm"));

            await waitFor(() => expect(disconnectTelegram).toHaveBeenCalledWith(1));
        });

        it("keeps the dialog open and shows the error when unlinking fails", async () => {
            const disconnectTelegram = jest.fn<Promise<StaffAdminTO>, [number]>().mockRejectedValue(new Error("Response: 403"));
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 1, telegramConnected: true })],
                disconnectTelegram,
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            openRowMenu(1);
            fireEvent.click(screen.getByTestId("staff-telegram-disconnect-1"));
            fireEvent.click(await screen.findByTestId("disconnect-telegram-confirm"));

            expect(await screen.findByText("Response: 403")).toBeTruthy();
            expect(screen.getByTestId("disconnect-telegram-dialog")).toBeTruthy();
        });

        it("generates a connect token before copying, and copies a link built from the returned token, never the staff id", async () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 2, telegramConnected: false })],
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            openRowMenu(2);
            await waitFor(() => expect(isItemDisabled("staff-telegram-copy-2")).toBe(false));
            expect(screen.queryByTestId("staff-telegram-connected-2")).toBeNull();

            fireEvent.click(screen.getByTestId("staff-telegram-copy-2"));

            await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
                "https://t.me/icpizza_bot?start=server-issued-token"
            ));

            // The security property under test: the raw staff id must never reach the clipboard,
            // and the token fetch must happen strictly before the clipboard write, not just
            // eventually -- mock call order proves the URL was built from the awaited response.
            expect(mockGenerateTelegramConnectToken).toHaveBeenCalledWith(2);
            const clipboardWriteText = jest.mocked(navigator.clipboard.writeText);
            const tokenCallOrder = mockGenerateTelegramConnectToken.mock.invocationCallOrder[0];
            const clipboardCallOrder = clipboardWriteText.mock.invocationCallOrder[0];
            expect(tokenCallOrder).toBeLessThan(clipboardCallOrder);
            expect(clipboardWriteText).not.toHaveBeenCalledWith(expect.stringContaining("?start=2"));
        });

        it("shows a spinner and disables the copy button while the token request is in flight, per row", async () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 2, telegramConnected: false })],
            }));
            let resolveToken: (value: { token: string }) => void = () => {};
            mockGenerateTelegramConnectToken.mockReturnValue(
                new Promise<{ token: string }>(resolve => { resolveToken = resolve; })
            );

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            openRowMenu(2);
            await waitFor(() => expect(isItemDisabled("staff-telegram-copy-2")).toBe(false));

            fireEvent.click(screen.getByTestId("staff-telegram-copy-2"));

            // The menu closes on selection, so the in-flight state shows on the trigger (spinner
            // instead of the kebab icon) and on the item when the menu is reopened.
            await waitFor(() => expect(within(screen.getByTestId("staff-row-menu-2")).getByRole("progressbar", { hidden: true })).toBeTruthy());
            openRowMenu(2);
            expect(isItemDisabled("staff-telegram-copy-2")).toBe(true);

            resolveToken({ token: "server-issued-token" });

            await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
                "https://t.me/icpizza_bot?start=server-issued-token"
            ));
            await waitFor(() => expect(isItemDisabled("staff-telegram-copy-2")).toBe(false));
            expect(within(screen.getByTestId("staff-row-menu-2")).queryByRole("progressbar", { hidden: true })).toBeNull();
        });

        it("surfaces a token-fetch failure via the ErrorSnackbar and clears the in-flight state", async () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 2, telegramConnected: false })],
            }));
            mockGenerateTelegramConnectToken.mockRejectedValue(new Error("HTTP 500"));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            openRowMenu(2);
            await waitFor(() => expect(isItemDisabled("staff-telegram-copy-2")).toBe(false));

            fireEvent.click(screen.getByTestId("staff-telegram-copy-2"));

            expect(await screen.findByText("HTTP 500")).toBeTruthy();
            expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
            openRowMenu(2);
            await waitFor(() => expect(isItemDisabled("staff-telegram-copy-2")).toBe(false));
        });

        // Regression: the click handler previously awaited the token fetch BEFORE writing to the
        // clipboard, which loses the browser's user-activation window on some browsers/WebViews --
        // the write then silently fails and the manager gets no link at all. The fix calls
        // navigator.clipboard.write() synchronously (within this test's fireEvent.click, no
        // intervening await) with a ClipboardItem whose data resolves once the token arrives.
        it("uses Clipboard.write + ClipboardItem when available, called synchronously from the click (not after the token fetch)", async () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 2, telegramConnected: false })],
            }));
            let resolveToken: (value: { token: string }) => void = () => {};
            mockGenerateTelegramConnectToken.mockReturnValue(
                new Promise<{ token: string }>(resolve => { resolveToken = resolve; })
            );
            const mockWrite = jest.fn<Promise<void>, [unknown[]]>().mockResolvedValue(undefined);
            (navigator.clipboard as unknown as { write: typeof mockWrite }).write = mockWrite;
            class FakeClipboardItem {
                constructor(public items: Record<string, Promise<Blob>>) {}
            }
            (window as unknown as { ClipboardItem: typeof FakeClipboardItem }).ClipboardItem = FakeClipboardItem;

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            openRowMenu(2);
            await waitFor(() => expect(isItemDisabled("staff-telegram-copy-2")).toBe(false));

            fireEvent.click(screen.getByTestId("staff-telegram-copy-2"));

            // clipboard.write() is already called here -- BEFORE the token promise has resolved --
            // proving it happens synchronously from the click rather than after an await.
            expect(mockWrite).toHaveBeenCalledTimes(1);
            expect(navigator.clipboard.writeText).not.toHaveBeenCalled();

            // The ClipboardItem was constructed with a Promise-valued entry (not a resolved
            // string/Blob) -- proving the data is deferred rather than requiring the token
            // up front, which is what lets clipboard.write() run before the token exists at all.
            const [[items]] = mockWrite.mock.calls;
            const item = items[0] as FakeClipboardItem;
            expect(item.items["text/plain"]).toBeInstanceOf(Promise);

            resolveToken({ token: "server-issued-token" });

            await waitFor(() => expect(screen.getByText("Connect link copied")).toBeTruthy());
            expect(mockGenerateTelegramConnectToken).toHaveBeenCalledWith(2);

            Reflect.deleteProperty(window, "ClipboardItem");
        });

        it("shows the actual link for manual copying when every clipboard mechanism fails (never leaves the manager with nothing)", async () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 2, telegramConnected: false })],
            }));
            jest.mocked(navigator.clipboard.writeText).mockRejectedValue(new Error("denied"));
            // jsdom does not implement execCommand at all (undefined, not a spyable stub) --
            // copyToClipboard's legacy fallback calls it directly, so it must exist to be forced
            // to "nothing was copied" for this test.
            document.execCommand = jest.fn<boolean, [string, boolean?, string?]>().mockReturnValue(false);

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            openRowMenu(2);
            await waitFor(() => expect(isItemDisabled("staff-telegram-copy-2")).toBe(false));

            fireEvent.click(screen.getByTestId("staff-telegram-copy-2"));

            expect(await screen.findByText(
                "Couldn't copy automatically — here's the link to copy manually: https://t.me/icpizza_bot?start=server-issued-token"
            )).toBeTruthy();
        });
    });

    describe("discipline", () => {
        const scoresOf = (...rows: Array<{ staffId: number; score: number; zone: "GREEN" | "YELLOW" | "ORANGE" | "RED" }>): UseRosterScoresResult => ({
            scores: new Map(rows.map(r => [r.staffId, r])),
            loading: false,
            error: null,
            refresh: jest.fn<void, []>(),
        });

        it("shows a score badge with the score and zone only for rows present in the score map", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 1 }), makeStaff({ id: 2, username: "other" })],
            }));
            mockUseRosterScores.mockReturnValue(scoresOf({ staffId: 1, score: 72, zone: "YELLOW" }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            const badge = within(screen.getByTestId("staff-row-1")).getByTestId("staff-score-badge-1");
            expect(badge.textContent).toBe("72");
            expect(badge.getAttribute("data-zone")).toBe("YELLOW");
            expect(screen.queryByTestId("staff-score-badge-2")).toBeNull();
        });

        it("loads roster scores for the branch in scope", () => {
            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            expect(mockUseRosterScores).toHaveBeenCalledWith("branch-1");
        });

        it("surfaces a roster-score error via the ErrorSnackbar without hiding the roster", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [makeStaff({ id: 1 })] }));
            mockUseRosterScores.mockReturnValue({ scores: new Map(), loading: false, error: "Scores unavailable", refresh: jest.fn<void, []>() });

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            expect(screen.getByText("Scores unavailable")).toBeTruthy();
            expect(screen.getByTestId("staff-row-1")).toBeTruthy();
        });

        it("offers Discipline to a MANAGER viewing a COOK row", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [makeStaff({ id: 2, role: StaffRoles.COOK })] }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            openRowMenu(2);

            expect(screen.getByTestId("staff-discipline-2")).toBeTruthy();
        });

        it("offers Discipline to a SUPER_MANAGER viewing a MANAGER row", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [makeStaff({ id: 3, role: StaffRoles.MANAGER })] }));

            render(<AccountManagerScreen open role={StaffRoles.SUPER_MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            openRowMenu(3);

            expect(screen.getByTestId("staff-discipline-3")).toBeTruthy();
        });

        it("withholds Discipline from a MANAGER viewing a MANAGER row", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [makeStaff({ id: 3, role: StaffRoles.MANAGER })] }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            openRowMenu(3);

            expect(screen.getByTestId("staff-telegram-copy-3")).toBeTruthy();
            expect(screen.queryByTestId("staff-discipline-3")).toBeNull();
        });

        it("withholds Discipline from the caller's own row", () => {
            mockUseAuth.mockReturnValue({ branchId: "branch-1", userId: 1 });
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [makeStaff({ id: 1, role: StaffRoles.COOK })] }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            openRowMenu(1);

            expect(screen.queryByTestId("staff-discipline-1")).toBeNull();
        });

        it("withholds Discipline from a non-administrable connected row", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 3, role: StaffRoles.MANAGER, telegramConnected: true })],
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            expect(screen.queryByTestId("staff-row-menu-3")).toBeNull();
            expect(screen.queryByTestId("staff-discipline-3")).toBeNull();
        });

        it("opens the DisciplineDrawer for the clicked row", async () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [makeStaff({ id: 6 })] }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            expect(screen.getByTestId("discipline-drawer-stub").getAttribute("data-open")).toBe("false");

            openRowMenu(6);
            fireEvent.click(screen.getByTestId("staff-discipline-6"));

            const stub = screen.getByTestId("discipline-drawer-stub");
            expect(stub.getAttribute("data-open")).toBe("true");
            expect(stub.getAttribute("data-target")).toBe("6");
            await waitFor(() => expect(screen.queryByTestId("staff-discipline-6")).toBeNull());
        });
    });

    describe("workstation rows", () => {
        const workstation = (overrides: Partial<StaffAdminTO> = {}): StaffAdminTO =>
            makeStaff({ id: 7, username: "ws-saar-1", fullName: null, role: StaffRoles.WORKSTATION, ...overrides });

        it("opens the CreateWorkstationDrawer from the + button's Workstation choice", () => {
            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            expect(screen.getByTestId("create-workstation-drawer-stub").getAttribute("data-open")).toBe("false");
            fireEvent.click(screen.getByTestId("staff-add-button"));
            fireEvent.click(screen.getByTestId("add-account-workstation"));
            expect(screen.getByTestId("create-workstation-drawer-stub").getAttribute("data-open")).toBe("true");
        });

        it("shows the WORKSTATION chip and username, tolerating a missing score", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [workstation()] }));
            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            const row = screen.getByTestId("staff-row-7");
            expect(within(row).getByText("Workstation")).toBeTruthy();
            expect(within(row).getAllByText("ws-saar-1").length).toBeGreaterThan(0);
        });

        it("exposes only Reset password and Deactivate", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [workstation()] }));
            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            openRowMenu(7);
            expect(screen.getAllByRole("menuitem").map(i => i.textContent)).toEqual(["Reset password", "Deactivate"]);
        });

        it("exposes only Reset password and Reactivate for a deactivated workstation, firing reactivate directly", async () => {
            const setEnabled = jest.fn<Promise<StaffAdminTO>, [number, boolean]>().mockResolvedValue(workstation());
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [workstation({ enabled: false })], setEnabled }));
            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            fireEvent.click(screen.getByTestId("staff-filter-all"));
            openRowMenu(7);
            expect(screen.getAllByRole("menuitem").map(i => i.textContent)).toEqual(["Reset password", "Reactivate"]);
            fireEvent.click(screen.getByTestId("staff-reactivate-7"));
            await waitFor(() => expect(setEnabled).toHaveBeenCalledWith(7, true));
        });

        it("confirms before deactivating", async () => {
            const setEnabled = jest.fn<Promise<StaffAdminTO>, [number, boolean]>().mockResolvedValue(workstation({ enabled: false }));
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [workstation()], setEnabled }));
            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            openRowMenu(7);
            fireEvent.click(screen.getByTestId("staff-deactivate-7"));
            expect(setEnabled).not.toHaveBeenCalled();
            fireEvent.click(await screen.findByTestId("deactivate-staff-confirm"));
            await waitFor(() => expect(setEnabled).toHaveBeenCalledWith(7, false));
        });

        it("surfaces a failed deactivate", async () => {
            const setEnabled = jest.fn<Promise<StaffAdminTO>, [number, boolean]>().mockRejectedValue(new Error("boom"));
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({ staff: [workstation()], setEnabled }));
            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            openRowMenu(7);
            fireEvent.click(screen.getByTestId("staff-deactivate-7"));
            fireEvent.click(await screen.findByTestId("deactivate-staff-confirm"));
            expect(await screen.findByText("boom")).toBeTruthy();
        });
    });

    describe("row actions menu", () => {
        it("renders no trigger for a connected row the caller may not administer, but keeps the connected roundel", () => {
            mockUseAuth.mockReturnValue({ branchId: "branch-1", userId: 1 });
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 1, role: StaffRoles.COOK, telegramConnected: true })],
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            expect(screen.queryByTestId("staff-row-menu-1")).toBeNull();
            expect(screen.getByTestId("staff-telegram-connected-1")).toBeTruthy();
        });

        it("keeps inline action buttons out of the row while the menu is closed, with exactly one trigger per row", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 2 }), makeStaff({ id: 4, username: "other" })],
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            expect(screen.getAllByTestId("staff-row-menu-2")).toHaveLength(1);
            expect(screen.getAllByTestId("staff-row-menu-4")).toHaveLength(1);
            expect(screen.queryByTestId("staff-edit-2")).toBeNull();
            expect(screen.queryByTestId("staff-reset-2")).toBeNull();
            expect(screen.queryByTestId("staff-telegram-copy-2")).toBeNull();
        });

        it("lists Edit, Reset password, Discipline and Copy Telegram connect link in that order with their labels", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 2, telegramConnected: false })],
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            openRowMenu(2);

            const items = screen.getAllByRole("menuitem");
            expect(items.map(i => i.textContent)).toEqual(["Edit", "Reset password", "Discipline", "Copy Telegram connect link"]);
            expect(items.map(i => i.getAttribute("data-testid"))).toEqual(["staff-edit-2", "staff-reset-2", "staff-discipline-2", "staff-telegram-copy-2"]);
        });

        it("opens the Edit drawer for the row and closes the menu after the Edit item is chosen", async () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 2, telegramConnected: true })],
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            openRowMenu(2);
            fireEvent.click(screen.getByTestId("staff-edit-2"));

            expect(screen.getByTestId("edit-staff-drawer-stub").getAttribute("data-target")).toBe("2");
            await waitFor(() => expect(screen.queryByTestId("staff-edit-2")).toBeNull());
        });

        it("leaves the Telegram cell empty for a not-connected row", () => {
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 2, telegramConnected: false })],
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

            expect(screen.queryByTestId("staff-telegram-connected-2")).toBeNull();
            expect(screen.queryByTestId("staff-telegram-copy-2")).toBeNull();

            // The Telegram cell is the one just before the trailing Actions cell.
            const cells = screen.getByTestId("staff-row-2").querySelectorAll("td");
            const telegramCellEl = cells[cells.length - 2];
            expect(telegramCellEl.childElementCount).toBe(0);
            expect(telegramCellEl.textContent).toBe("");
        });

        it("does not request a connect token when the Telegram item is chosen while the bot username is unavailable", async () => {
            mockFetchTelegramBotUsername.mockRejectedValue(new Error("no bot"));
            mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                staff: [makeStaff({ id: 2, telegramConnected: false })],
            }));

            render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);
            await waitFor(() => expect(mockFetchTelegramBotUsername).toHaveBeenCalled());
            openRowMenu(2);
            expect(isItemDisabled("staff-telegram-copy-2")).toBe(true);
            fireEvent.click(screen.getByTestId("staff-telegram-copy-2"));

            expect(mockGenerateTelegramConnectToken).not.toHaveBeenCalled();
        });

        describe("mobile card layout", () => {
            const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

            beforeEach(() => {
                Object.defineProperty(window, "matchMedia", {
                    configurable: true,
                    writable: true,
                    value: (query: string): MediaQueryList => ({
                        matches: true,
                        media: query,
                        onchange: null,
                        addListener: jest.fn<void, []>(),
                        removeListener: jest.fn<void, []>(),
                        addEventListener: jest.fn<void, []>(),
                        removeEventListener: jest.fn<void, []>(),
                        dispatchEvent: (): boolean => false,
                    }),
                });
            });

            afterEach(() => {
                if (originalMatchMedia) {
                    Object.defineProperty(window, "matchMedia", originalMatchMedia);
                } else {
                    Reflect.deleteProperty(window, "matchMedia");
                }
            });

            it("renders exactly one trigger inside the card and opens the Edit item from it", () => {
                mockUseStaffAccounts.mockReturnValue(staffAccountsValue({
                    staff: [makeStaff({ id: 2, telegramConnected: false })],
                }));

                render(<AccountManagerScreen open role={StaffRoles.MANAGER} branch={homeBranch} onClose={jest.fn()} />);

                const card = screen.getByTestId("staff-row-2");
                expect(within(card).getAllByTestId("staff-row-menu-2")).toHaveLength(1);
                expect(screen.getAllByTestId("staff-row-menu-2")).toHaveLength(1);
                openRowMenu(2);
                expect(screen.getByTestId("staff-edit-2").textContent).toBe("Edit");
            });
        });
    });
});
