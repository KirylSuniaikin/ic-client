import { describe, it, expect } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";
import { MenuNoticeProvider, useMenuNotice } from "./MenuNoticeContext";
import type { MenuNotice } from "./MenuNoticeContext";

function wrapper({ children }: { children: React.ReactNode }): React.JSX.Element {
    return <MenuNoticeProvider>{children}</MenuNoticeProvider>;
}

function Raiser({ notice }: { notice: MenuNotice }): React.JSX.Element {
    const notify = useMenuNotice();
    return <button data-testid="raise" onClick={() => notify(notice)} />;
}

describe("MenuNoticeContext", () => {
    it("shows '<name> saved' as a success", () => {
        render(<MenuNoticeProvider><Raiser notice={{ kind: "saved", name: "Pepperoni", warnings: [] }} /></MenuNoticeProvider>);

        fireEvent.click(screen.getByTestId("raise"));

        const message = screen.getByText("Pepperoni saved");
        expect(message.closest(".MuiAlert-root")?.className).toContain("MuiAlert-filledSuccess");
    });

    it("renders the snackbar outside the subtree it is provided in, so no parent dialog can paint over it", () => {
        render(
            <div data-testid="host">
                <MenuNoticeProvider><Raiser notice={{ kind: "saved", name: "Mozzarella", warnings: [] }} /></MenuNoticeProvider>
            </div>
        );

        fireEvent.click(screen.getByTestId("raise"));

        const message = screen.getByText("Mozzarella saved");
        expect(screen.getByTestId("host").contains(message)).toBe(false);
    });

    it("appends the warnings, separated by spaces, and shows it as a warning", () => {
        render(
            <MenuNoticeProvider>
                <Raiser notice={{ kind: "saved", name: "Pepperoni", warnings: ["Renamed on 12 past orders.", "Keeta picks it up later."] }} />
            </MenuNoticeProvider>
        );

        fireEvent.click(screen.getByTestId("raise"));

        const message = screen.getByText("Pepperoni saved Renamed on 12 past orders. Keeta picks it up later.");
        expect(message.closest(".MuiAlert-root")?.className).toContain("MuiAlert-filledWarning");
    });

    it("replaces the open notice with a newer one", () => {
        function Two(): React.JSX.Element {
            const notify = useMenuNotice();
            return (
                <>
                    <button data-testid="first" onClick={() => notify({ kind: "created", name: "A", warnings: [] })} />
                    <button data-testid="second" onClick={() => notify({ kind: "deleted", name: "B", warnings: [] })} />
                </>
            );
        }
        render(<MenuNoticeProvider><Two /></MenuNoticeProvider>);

        fireEvent.click(screen.getByTestId("first"));
        fireEvent.click(screen.getByTestId("second"));

        expect(screen.getByText("B deleted")).toBeTruthy();
        expect(screen.queryByText("A created")).toBeNull();
    });

    it("hides the notice when it is closed", async () => {
        render(<MenuNoticeProvider><Raiser notice={{ kind: "restored", name: "Pepperoni", warnings: [] }} /></MenuNoticeProvider>);
        fireEvent.click(screen.getByTestId("raise"));

        fireEvent.click(screen.getByRole("button", { name: /close/i }));

        await waitFor(() => expect(screen.queryByText("Pepperoni restored")).toBeNull());
    });

    it("shows a worded message as is, with its own severity", () => {
        render(<MenuNoticeProvider><Raiser notice={{ kind: "message", text: "Sold out on Keeta", severity: "success" }} /></MenuNoticeProvider>);

        fireEvent.click(screen.getByTestId("raise"));

        const message = screen.getByText("Sold out on Keeta");
        expect(message.closest(".MuiAlert-root")?.className).toContain("MuiAlert-filledSuccess");
    });

    it("shows an error message as an error", () => {
        render(<MenuNoticeProvider><Raiser notice={{ kind: "message", text: "Keeta refused it", severity: "error" }} /></MenuNoticeProvider>);

        fireEvent.click(screen.getByTestId("raise"));

        const message = screen.getByText("Keeta refused it");
        expect(message.closest(".MuiAlert-root")?.className).toContain("MuiAlert-filledError");
    });

    it("is a no-op outside a provider", () => {
        const { result } = renderHook(() => useMenuNotice());

        expect(() => result.current({ kind: "saved", name: "Pepperoni", warnings: [] })).not.toThrow();
    });

    it("hands out the same notify function across renders", () => {
        const { result, rerender } = renderHook(() => useMenuNotice(), { wrapper });
        const first = result.current;

        act(() => first({ kind: "saved", name: "Pepperoni", warnings: [] }));
        rerender();

        expect(result.current).toBe(first);
    });
});
