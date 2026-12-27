import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
import "../../../../../shared/i18n";

import { fetchModifierGroups } from "../../../../../shared/api/modifierGroups";
import * as keetaApi from "../../../../../shared/api/keeta";
import { CONVERTED_GROUPS } from "../../modifierGroupFixtures.testutil";
import { ManagerModifiersSection } from "./ManagerModifiersSection";

jest.mock("../../../../../shared/api/modifierGroups");
jest.mock("../../../../../shared/api/keeta");

beforeEach(() => {
    jest.mocked(fetchModifierGroups).mockResolvedValue([...CONVERTED_GROUPS]);
});

describe("ManagerModifiersSection", () => {
    it("shows the groups panel with no tab strip or hint", async () => {
        render(<ManagerModifiersSection />);

        expect(await screen.findByTestId(`modifier-group-row-${CONVERTED_GROUPS[0].id}`)).toBeTruthy();
        expect(screen.getByTestId("menu-modifiers")).toBeTruthy();
        expect(screen.queryByTestId("menu-modifiers-tabs")).toBeNull();
        expect(screen.queryByTestId("menu-modifiers-hint")).toBeNull();
    });

    it("reads the groups once and calls nothing of Keeta", async () => {
        render(<ManagerModifiersSection />);
        await screen.findByTestId(`modifier-group-row-${CONVERTED_GROUPS[0].id}`);

        expect(fetchModifierGroups).toHaveBeenCalledTimes(1);
        const keetaCalls = Object.values(keetaApi).reduce(
            (total, member) => (typeof member === "function" && jest.isMockFunction(member) ? total + member.mock.calls.length : total),
            0
        );
        expect(keetaCalls).toBe(0);
    });
});
