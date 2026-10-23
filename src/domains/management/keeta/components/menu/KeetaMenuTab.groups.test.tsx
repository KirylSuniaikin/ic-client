import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaMenuTab } from "./KeetaMenuTab";
import { ManagementBranchScopeProvider } from "../../../_shared/context/ManagementBranchScope";
import {
    fetchKeetaCategories,
    fetchKeetaGroup,
    fetchKeetaGroups,
    fetchKeetaProducts,
    fetchKeetaSyncs,
} from "../../../../../shared/api/keeta";
import { makeCategory, makeGroup } from "../../keetaCatalogFixtures.testutil";
import { makeGroupDetail } from "../../keetaGroupFixtures.testutil";
import { BRANCHES, makeStatus } from "../../keetaFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

// The group manager's own behaviour is pinned in KeetaGroupManager.test.tsx; this only pins that the
// Menu tab carries it, on the same catalog state as the other editors.

const EXTRAS = makeGroup({ id: 21, code: "grp-21", name: "Extras", displayName: "Extras" });

beforeEach(() => {
    jest.mocked(fetchKeetaCategories).mockResolvedValue([makeCategory({ id: 1 })]);
    jest.mocked(fetchKeetaProducts).mockResolvedValue([]);
    jest.mocked(fetchKeetaGroups).mockResolvedValue([EXTRAS]);
    jest.mocked(fetchKeetaGroup).mockResolvedValue(makeGroupDetail({ group: EXTRAS }));
    jest.mocked(fetchKeetaSyncs).mockResolvedValue([]);
});

describe("KeetaMenuTab: the choice groups", () => {
    it("lists the choice groups beside the other catalog editors", async () => {
        render(
            <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
                <KeetaMenuTab status={makeStatus()} />
            </ManagementBranchScopeProvider>
        );

        expect(await screen.findByTestId("keeta-group-row-21")).toBeTruthy();
        expect(screen.getByTestId("keeta-group-manager")).toBeTruthy();
        expect(screen.getByTestId("keeta-category-list")).toBeTruthy();
        expect(screen.getByTestId("keeta-sync-panel")).toBeTruthy();
    });

    it("opens a group from the Menu tab", async () => {
        render(
            <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
                <KeetaMenuTab status={makeStatus()} />
            </ManagementBranchScopeProvider>
        );

        fireEvent.click(await screen.findByTestId("keeta-group-open-21"));

        expect(await screen.findByTestId("keeta-group-form")).toBeTruthy();
        expect(screen.getByTestId("keeta-option-list")).toBeTruthy();
    });
});
