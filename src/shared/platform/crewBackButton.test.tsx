import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Dialog } from "@mui/material";
import { act, render } from "@testing-library/react";
import { ManagementTopBar } from "../../domains/management/_shared/components/ManagementTopBar";
import { handleCrewBack, installCrewBackButton } from "./crewBackButton";

let mockIsCrewShell = false;
jest.mock("./crewShell", () => ({ isCrewShell: () => mockIsCrewShell }));

function pressBack(): boolean {
    let handled = false;
    act(() => { handled = handleCrewBack(); });
    return handled;
}

describe("crewBackButton", () => {
    afterEach(() => {
        mockIsCrewShell = false;
        delete window.icCrewBack;
    });

    it("lets the app close when there is nothing to go back from", () => {
        render(<ManagementTopBar title="Home" />);
        expect(pressBack()).toBe(false);
    });

    it("presses the page's own back arrow", () => {
        const onBack = jest.fn();
        render(<ManagementTopBar title="Report" onBack={onBack} />);
        expect(pressBack()).toBe(true);
        expect(onBack).toHaveBeenCalledTimes(1);
    });

    it("closes an open popup and leaves the page under it alone", () => {
        const onBack = jest.fn();
        const onClose = jest.fn();
        render(<><ManagementTopBar title="Report" onBack={onBack} /><Dialog open onClose={onClose}>Slips</Dialog></>);
        expect(pressBack()).toBe(true);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onBack).not.toHaveBeenCalled();
    });

    it("uses the back arrow of a full-screen popup, and only the top popup reacts", () => {
        const lower = jest.fn();
        const upper = jest.fn();
        render(<>
            <Dialog open onClose={lower}>Lower</Dialog>
            <Dialog open onClose={lower}><ManagementTopBar title="Upper" onBack={upper} /></Dialog>
        </>);
        expect(pressBack()).toBe(true);
        expect(upper).toHaveBeenCalledTimes(1);
        expect(lower).not.toHaveBeenCalled();
    });

    it("ignores a popup that is mounted but closed", () => {
        const onClose = jest.fn();
        render(<Dialog open={false} keepMounted onClose={onClose}>Closed</Dialog>);
        expect(pressBack()).toBe(false);
        expect(onClose).not.toHaveBeenCalled();
    });

    it("is installed only inside IC Crew", () => {
        installCrewBackButton();
        expect(window.icCrewBack).toBeUndefined();
        mockIsCrewShell = true;
        installCrewBackButton();
        expect(window.icCrewBack).toBe(handleCrewBack);
    });
});
