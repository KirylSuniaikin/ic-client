import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { BoardOwner } from "../types";
import type { UseBoardOwnersResult } from "../hooks/useBoardOwners";

// Stub TaskBoardPanel so TaskBoardScreen's own composition (which ownerId it passes
// through) can be asserted without depending on TaskBoardPanel's internals -- that
// component already has its own dedicated TaskBoardPanel.test.tsx. Echoes ownerId
// into a data attribute so tests can assert its value across re-renders.
type MockPanelProps = {
    ownerId?: number | null;
    onOpenCardCountChange?: (ownerId: number | null, openCardCount: number) => void;
    ownerLabel?: string;
    autoOpenCardId?: number;
    onAutoOpenHandled?: () => void;
};

// Every props object the panel was rendered with, oldest first. The real panel is memoised, so
// what matters to it is whether each prop keeps its identity across a screen re-render.
const mockPanelProps: MockPanelProps[] = [];

function mockTaskBoardPanel(props: MockPanelProps): JSX.Element {
    mockPanelProps.push(props);
    const { ownerId, onOpenCardCountChange, ownerLabel, autoOpenCardId, onAutoOpenHandled } = props;
    return (
        <div
            data-testid="task-board-panel"
            data-owner-id={ownerId === undefined || ownerId === null ? "" : String(ownerId)}
            data-owner-label={ownerLabel ?? ""}
            data-auto-open-card-id={autoOpenCardId === undefined ? "" : String(autoOpenCardId)}
        >
            {/* Stands in for the real panel's effect: a card was added/moved/deleted and the board
                now holds this many unfinished cards. */}
            <button
                data-testid="panel-reports-4-open-cards"
                onClick={(): void => onOpenCardCountChange?.(ownerId ?? null, 4)}
            />
            <button data-testid="panel-reports-auto-open-handled" onClick={(): void => onAutoOpenHandled?.()} />
        </div>
    );
}

jest.mock("./TaskBoardPanel", () => ({
    __esModule: true,
    default: mockTaskBoardPanel,
}));

// Factoryless jest.mock() on the hook -- isolates TaskBoardScreen's own composition logic
// (sidebar visibility by role, selected-owner state, error mirroring) from useBoardOwners'
// internals, which already have their own dedicated useBoardOwners.test.ts.
jest.mock("../hooks/useBoardOwners");

import { useBoardOwners } from "../hooks/useBoardOwners";
import TaskBoardScreen from "./TaskBoardScreen";

const mockUseBoardOwners = jest.mocked(useBoardOwners);

function makeOwner(overrides: Partial<BoardOwner> = {}): BoardOwner {
    return {
        id: 12,
        username: "avery.owner",
        fullName: null,
        role: StaffRoles.OWNER,
        openCardCount: 0,
        ...overrides,
    };
}

function boardOwnersValue(overrides: Partial<UseBoardOwnersResult> = {}): UseBoardOwnersResult {
    return {
        owners: [],
        loading: false,
        error: null,
        ...overrides,
    };
}

function getOwnerId(): string | null {
    return screen.getByTestId("task-board-panel").getAttribute("data-owner-id");
}

function getOwnerLabel(): string | null {
    return screen.getByTestId("task-board-panel").getAttribute("data-owner-label");
}

// jsdom implements no `matchMedia`, so MUI's `useMediaQuery` falls back to false (desktop) for
// every test that does not install this.
function stubViewportAsMobile(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches,
            media: query,
            onchange: null,
            addListener: jest.fn(),
            removeListener: jest.fn(),
            addEventListener: jest.fn(),
            removeEventListener: jest.fn(),
            dispatchEvent: jest.fn(),
        }),
    });
}

describe("TaskBoardScreen", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockPanelProps.length = 0;
        mockUseBoardOwners.mockReturnValue(boardOwnersValue());
    });

    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    it("starts the sidebar collapsed on a phone, where expanded would leave the board half a screen", () => {
        stubViewportAsMobile(true);

        render(<TaskBoardScreen role={StaffRoles.OWNER} />);

        expect(screen.getByTestId("staff-board-sidebar").getAttribute("data-open")).toBe("false");
    });

    it("starts the sidebar expanded on desktop", () => {
        stubViewportAsMobile(false);

        render(<TaskBoardScreen role={StaffRoles.OWNER} />);

        expect(screen.getByTestId("staff-board-sidebar").getAttribute("data-open")).toBe("true");
    });

    // The count comes down with the owners list, but the board on screen is the thing being
    // edited — a badge that only reflected page-load state would be wrong the moment a card moved.
    describe("open-card badge", () => {
        const badgeFor = (ownerId: number) =>
            within(screen.getByTestId(`staff-board-sidebar-avatar-${ownerId}`));

        it("badges each owner with the count that came down with the list", async () => {
            mockUseBoardOwners.mockReturnValue(boardOwnersValue({
                owners: [
                    makeOwner({ id: 12, openCardCount: 7 }),
                    makeOwner({ id: 4, username: "casey.manager", role: StaffRoles.MANAGER, openCardCount: 2 }),
                ],
            }));

            render(<TaskBoardScreen role={StaffRoles.OWNER} />);

            await waitFor(() => expect(badgeFor(12).getByText("7")).toBeTruthy());
            expect(badgeFor(4).getByText("2")).toBeTruthy();
        });

        it("takes the live count from the board on screen over the fetched one", async () => {
            mockUseBoardOwners.mockReturnValue(boardOwnersValue({
                owners: [makeOwner({ id: 12, openCardCount: 7 })],
            }));

            render(<TaskBoardScreen role={StaffRoles.OWNER} />);
            await waitFor(() => expect(badgeFor(12).getByText("7")).toBeTruthy());

            fireEvent.click(screen.getByTestId("panel-reports-4-open-cards"));

            await waitFor(() => expect(badgeFor(12).getByText("4")).toBeTruthy());
            expect(badgeFor(12).queryByText("7")).toBeNull();
        });

        // Regression for the bug where switching owners left the newly-selected owner's badge
        // showing the count computed from the PREVIOUS owner's still-in-state cards: TaskBoardPanel
        // reports via onOpenCardCountChange(ownerId, count), keyed by whichever ownerId prop it
        // currently holds, so switching alone (with no report in between) must never overwrite
        // the newly-selected owner's server-seeded count with anything derived from the old owner.
        it("switching owners never shows the previous owner's count under the newly-selected owner's badge", async () => {
            const owners = [
                makeOwner({ id: 12, openCardCount: 6 }),
                makeOwner({ id: 9, username: "riley.manager", role: StaffRoles.MANAGER, openCardCount: 12 }),
            ];
            mockUseBoardOwners.mockReturnValue(boardOwnersValue({ owners }));

            render(<TaskBoardScreen role={StaffRoles.OWNER} />);
            await waitFor(() => expect(badgeFor(12).getByText("6")).toBeTruthy());
            expect(badgeFor(9).getByText("12")).toBeTruthy();

            fireEvent.click(screen.getByTestId("staff-board-sidebar-row-9"));

            // The switch itself reports nothing (the real TaskBoardPanel only reports once its own
            // fetch for the new owner resolves) — owner 9's badge must still read its server-seeded
            // 12, never owner 12's leftover 6.
            await waitFor(() => expect(getOwnerId()).toBe("9"));
            expect(badgeFor(9).getByText("12")).toBeTruthy();
            expect(badgeFor(9).queryByText("6")).toBeNull();
            expect(badgeFor(12).getByText("6")).toBeTruthy();

            // Once the (stubbed) panel reports for the now-selected owner, that report lands under
            // the correct id.
            fireEvent.click(screen.getByTestId("panel-reports-4-open-cards"));

            await waitFor(() => expect(badgeFor(9).getByText("4")).toBeTruthy());
            expect(badgeFor(12).getByText("6")).toBeTruthy();
        });

        it("leaves the other owners' badges untouched", async () => {
            mockUseBoardOwners.mockReturnValue(boardOwnersValue({
                owners: [
                    makeOwner({ id: 12, openCardCount: 7 }),
                    makeOwner({ id: 4, username: "casey.manager", role: StaffRoles.MANAGER, openCardCount: 2 }),
                ],
            }));

            render(<TaskBoardScreen role={StaffRoles.OWNER} />);
            await waitFor(() => expect(badgeFor(12).getByText("7")).toBeTruthy());

            fireEvent.click(screen.getByTestId("panel-reports-4-open-cards"));

            await waitFor(() => expect(badgeFor(12).getByText("4")).toBeTruthy());
            expect(badgeFor(4).getByText("2")).toBeTruthy();
        });
    });

    it("role=MANAGER: sidebar absent, TaskBoardPanel rendered with no ownerId", () => {
        render(<TaskBoardScreen role={StaffRoles.MANAGER} />);

        expect(screen.queryByTestId("staff-board-sidebar")).toBeNull();
        expect(screen.getByTestId("task-board-panel")).toBeTruthy();
        expect(getOwnerId()).toBe("");
    });

    it("role=null: same as MANAGER — no sidebar, no ownerId", () => {
        render(<TaskBoardScreen role={null} />);

        expect(screen.queryByTestId("staff-board-sidebar")).toBeNull();
        expect(getOwnerId()).toBe("");
    });

    it("role=MANAGER: does not call the owners fetch (useBoardOwners called with enabled=false)", () => {
        render(<TaskBoardScreen role={StaffRoles.MANAGER} />);

        expect(mockUseBoardOwners).toHaveBeenCalledWith(false);
    });

    // SUPER_MANAGER now drops to "own board only", identical to MANAGER — the multi-owner
    // sidebar (and its underlying board_owners fetch) is OWNER-exclusive.
    it("role=SUPER_MANAGER: sidebar absent, TaskBoardPanel rendered with no ownerId", () => {
        render(<TaskBoardScreen role={StaffRoles.SUPER_MANAGER} />);

        expect(screen.queryByTestId("staff-board-sidebar")).toBeNull();
        expect(screen.getByTestId("task-board-panel")).toBeTruthy();
        expect(getOwnerId()).toBe("");
    });

    it("role=SUPER_MANAGER: does not call the owners fetch (useBoardOwners called with enabled=false)", () => {
        render(<TaskBoardScreen role={StaffRoles.SUPER_MANAGER} />);

        expect(mockUseBoardOwners).toHaveBeenCalledWith(false);
    });

    it("role=CONTENT_CREATOR: own board only, with no sidebar and no owners fetch", () => {
        render(<TaskBoardScreen role={StaffRoles.CONTENT_CREATOR} />);

        expect(screen.queryByTestId("staff-board-sidebar")).toBeNull();
        expect(screen.getByTestId("task-board-panel")).toBeTruthy();
        expect(getOwnerId()).toBe("");
        expect(mockUseBoardOwners).toHaveBeenCalledWith(false);
    });

    it("role=OWNER: sidebar present, useBoardOwners called with enabled=true", () => {
        mockUseBoardOwners.mockReturnValue(boardOwnersValue({ owners: [makeOwner()] }));

        render(<TaskBoardScreen role={StaffRoles.OWNER} />);

        expect(screen.getByTestId("staff-board-sidebar")).toBeTruthy();
        expect(mockUseBoardOwners).toHaveBeenCalledWith(true);
    });

    it("role=OWNER: TaskBoardPanel initially receives ownerId equal to the first owner's id", async () => {
        const owners = [makeOwner({ id: 12 }), makeOwner({ id: 4, username: "casey.manager", role: StaffRoles.MANAGER })];
        mockUseBoardOwners.mockReturnValue(boardOwnersValue({ owners }));

        render(<TaskBoardScreen role={StaffRoles.OWNER} />);

        await waitFor(() => {
            expect(getOwnerId()).toBe("12");
        });
    });

    it("role=OWNER: clicking a non-first sidebar entry updates TaskBoardPanel's ownerId", async () => {
        const owners = [
            makeOwner({ id: 12 }),
            makeOwner({ id: 4, username: "casey.manager", role: StaffRoles.MANAGER }),
            makeOwner({ id: 9, username: "riley.manager", role: StaffRoles.MANAGER }),
        ];
        mockUseBoardOwners.mockReturnValue(boardOwnersValue({ owners }));

        render(<TaskBoardScreen role={StaffRoles.OWNER} />);

        await waitFor(() => {
            expect(getOwnerId()).toBe("12");
        });

        fireEvent.click(screen.getByTestId("staff-board-sidebar-row-9"));

        await waitFor(() => {
            expect(getOwnerId()).toBe("9");
        });
    });

    it("role=OWNER: toggling the sidebar closed then open does not change the selected ownerId", async () => {
        const owners = [makeOwner({ id: 12 }), makeOwner({ id: 4, username: "casey.manager", role: StaffRoles.MANAGER })];
        mockUseBoardOwners.mockReturnValue(boardOwnersValue({ owners }));

        render(<TaskBoardScreen role={StaffRoles.OWNER} />);

        await waitFor(() => {
            expect(getOwnerId()).toBe("12");
        });

        fireEvent.click(screen.getByTestId("staff-board-sidebar-toggle"));
        expect(screen.getByTestId("staff-board-sidebar").getAttribute("data-open")).toBe("false");
        expect(getOwnerId()).toBe("12");

        fireEvent.click(screen.getByTestId("staff-board-sidebar-toggle"));
        expect(screen.getByTestId("staff-board-sidebar").getAttribute("data-open")).toBe("true");
        expect(getOwnerId()).toBe("12");
    });

    it("role=OWNER: toggling the sidebar hands the board the very same props, so the memoised board is not rendered again", async () => {
        const owners = [makeOwner({ id: 12 }), makeOwner({ id: 4, username: "casey.manager", role: StaffRoles.MANAGER })];
        mockUseBoardOwners.mockReturnValue(boardOwnersValue({ owners }));
        const onAutoOpenHandled = jest.fn();

        render(<TaskBoardScreen role={StaffRoles.OWNER} onAutoOpenHandled={onAutoOpenHandled} />);
        await waitFor(() => {
            expect(getOwnerId()).toBe("12");
        });
        const before = mockPanelProps[mockPanelProps.length - 1];

        fireEvent.click(screen.getByTestId("staff-board-sidebar-toggle"));

        const after = mockPanelProps[mockPanelProps.length - 1];
        expect(after).not.toBe(before);
        expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
        (Object.keys(after) as (keyof MockPanelProps)[]).forEach(key => {
            expect(after[key]).toBe(before[key]);
        });
    });

    // ownerLabel is the "Andrew's Board" header source; TaskBoardPanel itself decides whether to
    // render it, but TaskBoardScreen is what resolves fullName ?? username for the selection.
    describe("ownerLabel", () => {
        it("passes the selected owner's fullName when present", async () => {
            const owners = [makeOwner({ id: 12, fullName: "Avery Owner" })];
            mockUseBoardOwners.mockReturnValue(boardOwnersValue({ owners }));

            render(<TaskBoardScreen role={StaffRoles.OWNER} />);

            await waitFor(() => expect(getOwnerLabel()).toBe("Avery Owner"));
        });

        it("falls back to username when the selected owner's fullName is null", async () => {
            const owners = [makeOwner({ id: 12, fullName: null })];
            mockUseBoardOwners.mockReturnValue(boardOwnersValue({ owners }));

            render(<TaskBoardScreen role={StaffRoles.OWNER} />);

            await waitFor(() => expect(getOwnerLabel()).toBe("avery.owner"));
        });

        it("role=MANAGER: the non-owner early-return path passes no ownerLabel", () => {
            render(<TaskBoardScreen role={StaffRoles.MANAGER} />);

            expect(getOwnerLabel()).toBe("");
        });
    });

    it("role=OWNER: a useBoardOwners error surfaces via ErrorSnackbar and TaskBoardPanel still renders with the fallback (self) ownerId", () => {
        mockUseBoardOwners.mockReturnValue(boardOwnersValue({ owners: [], error: "HTTP 500" }));

        render(<TaskBoardScreen role={StaffRoles.OWNER} />);

        expect(screen.getByText("HTTP 500")).toBeTruthy();
        expect(getOwnerId()).toBe("");
    });

    // task-spec.md Sub-task D3: threading the one-shot deep-link target through to TaskBoardPanel.
    describe("deep-link auto-open props", () => {
        it("role=MANAGER: passes autoOpenCardId and onAutoOpenHandled straight through on the non-owner path", () => {
            const onAutoOpenHandled = jest.fn();

            render(<TaskBoardScreen role={StaffRoles.MANAGER} autoOpenCardId={42} onAutoOpenHandled={onAutoOpenHandled} />);

            expect(screen.getByTestId("task-board-panel").getAttribute("data-auto-open-card-id")).toBe("42");

            fireEvent.click(screen.getByTestId("panel-reports-auto-open-handled"));
            expect(onAutoOpenHandled).toHaveBeenCalledTimes(1);
        });

        it("role=OWNER: passes autoOpenCardId through once an owner is selected", async () => {
            mockUseBoardOwners.mockReturnValue(boardOwnersValue({ owners: [makeOwner({ id: 12 })] }));

            render(<TaskBoardScreen role={StaffRoles.OWNER} autoOpenCardId={42} />);

            await waitFor(() => {
                expect(screen.getByTestId("task-board-panel").getAttribute("data-auto-open-card-id")).toBe("42");
            });
        });

        it("role=OWNER: seeds selectedOwnerId from autoOpenAssigneeId instead of the first owner", async () => {
            const owners = [makeOwner({ id: 12 }), makeOwner({ id: 4, username: "casey.manager", role: StaffRoles.MANAGER })];
            mockUseBoardOwners.mockReturnValue(boardOwnersValue({ owners }));

            render(<TaskBoardScreen role={StaffRoles.OWNER} autoOpenAssigneeId={4} />);

            await waitFor(() => {
                expect(getOwnerId()).toBe("4");
            });
        });

        it("role=MANAGER: autoOpenAssigneeId is irrelevant on the non-owner path (no owner-selection step to seed)", () => {
            render(<TaskBoardScreen role={StaffRoles.MANAGER} autoOpenAssigneeId={4} />);

            expect(getOwnerId()).toBe("");
        });
    });
});
