import { beforeEach, afterEach, jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigationType } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { AppRouter } from "./router";

jest.mock("../pages/HomePage", () => ({
    __esModule: true,
    default: function StubHomePage() {
        return require("react").createElement("div", null, "stub-home-page");
    },
}));

jest.mock("../pages/AdminHomePage", () => ({
    __esModule: true,
    default: function StubAdminHomePage() {
        return require("react").createElement("div", null, "stub-admin-page");
    },
}));

jest.mock("../pages/OrderStatusPage", () => ({
    OrderStatusPage: function StubOrderStatusPage() {
        return require("react").createElement("div", null, "stub-order-status");
    },
}));

jest.mock("../pages/AuthPage", () => ({
    AuthPage: function StubAuthPage({ fixedAccountType }) {
        return require("react").createElement("div", { "data-fixed-type": fixedAccountType ?? "" }, "stub-auth-page");
    },
}));

jest.mock("../domains/auth/components/ProtectedRoute", () => ({
    ProtectedRoute: function StubProtectedRoute({ children }) {
        return require("react").createElement(require("react").Fragment, null, children);
    },
}));

let mockIsKitchenShell = false;
let mockIsCrewShell = false;
jest.mock("../shared/platform/crewShell", () => ({
    isCrewShell: () => mockIsCrewShell,
}));

jest.mock("../shared/platform/kitchenShell", () => ({
    isKitchenShell: () => mockIsKitchenShell,
}));

function renderAt(path: string) {
    return render(
        <MemoryRouter initialEntries={[path]}>
            <AppRouter />
        </MemoryRouter>
    );
}

function LocationProbe(): JSX.Element {
    const location = useLocation();
    const navigationType = useNavigationType();
    return <div data-testid="location-probe" data-pathname={location.pathname} data-navigation={navigationType} />;
}

// The privacy page is rendered for real rather than stubbed: what these routes promise is which
// policy tab opens, and its SeoHead needs a HelmetProvider above it.
function renderPrivacyAt(path: string) {
    return render(
        <HelmetProvider>
            <MemoryRouter initialEntries={[path]}>
                <AppRouter />
                <LocationProbe />
            </MemoryRouter>
        </HelmetProvider>
    );
}

function selectedTabName(): string | null {
    return screen.getAllByRole("tab").find(tab => tab.getAttribute("aria-selected") === "true")?.textContent ?? null;
}

describe("AppRouter", () => {
    describe("/ route", () => {
        it("redirects to /menu and renders HomePage", () => {
            renderAt("/");

            expect(screen.getByText("stub-home-page")).toBeTruthy();
        });

        it.each([
            [true, "REPLACE"],
            [false, "PUSH"],
        ])("Crew shell %s: the redirect is a %s, so Back can leave the app", (crew, expected) => {
            mockIsCrewShell = crew;
            try {
                render(
                    <MemoryRouter initialEntries={["/"]}>
                        <AppRouter />
                        <LocationProbe />
                    </MemoryRouter>
                );
                expect(screen.getByTestId("location-probe").getAttribute("data-navigation")).toBe(expected);
            } finally {
                mockIsCrewShell = false;
            }
        });

        it("redirects to /admin in the Kitchen shell", () => {
            mockIsKitchenShell = true;
            try {
                renderAt("/");

                expect(screen.getByText("stub-admin-page")).toBeTruthy();
                expect(screen.queryByText("stub-home-page")).toBeNull();
            } finally {
                mockIsKitchenShell = false;
            }
        });
    });

    describe("/menu route", () => {
        it("renders HomePage", () => {
            renderAt("/menu");

            expect(screen.getByText("stub-home-page")).toBeTruthy();
        });
    });

    describe("/admin route", () => {
        it("renders AdminHomePage inside ProtectedRoute", () => {
            renderAt("/admin");

            expect(screen.getByText("stub-admin-page")).toBeTruthy();
        });

        it("renders AdminHomePage for a deep admin sub-path", () => {
            renderAt("/admin/orders");

            expect(screen.getByText("stub-admin-page")).toBeTruthy();
        });
    });

    describe("/order_status route", () => {
        it("renders OrderStatusPage", () => {
            renderAt("/order_status");

            expect(screen.getByText("stub-order-status")).toBeTruthy();
        });
    });

    describe("/auth route", () => {
        it("renders AuthPage", () => {
            renderAt("/auth");

            expect(screen.getByText("stub-auth-page").getAttribute("data-fixed-type")).toBe("");
        });

        it("only offers the workstation login in the Kitchen shell", () => {
            mockIsKitchenShell = true;
            try {
                renderAt("/auth");

                expect(screen.getByText("stub-auth-page").getAttribute("data-fixed-type")).toBe("WORKSTATION");
            } finally {
                mockIsKitchenShell = false;
            }
        });
    });

    describe("in the Crew shell", () => {
        beforeEach(() => { mockIsCrewShell = true; });
        afterEach(() => { mockIsCrewShell = false; });

        it("starts on /admin", () => {
            renderAt("/");

            expect(screen.getByText("stub-admin-page")).toBeTruthy();
        });

        it("only offers the personal login", () => {
            renderAt("/auth");

            expect(screen.getByText("stub-auth-page").getAttribute("data-fixed-type")).toBe("PERSONAL");
        });
    });

    describe("/menu/kiosk route", () => {
        it("redirects to /menu and renders HomePage", () => {
            renderAt("/menu/kiosk");

            expect(screen.getByText("stub-home-page")).toBeTruthy();
        });
    });

    describe("/privacy route", () => {
        it("opens the privacy page on the IC Pizza policy", () => {
            renderPrivacyAt("/privacy");

            expect(screen.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeTruthy();
            expect(selectedTabName()).toBe("IC Pizza (website, app, kiosk)");
        });
    });

    describe("/privacy/staff route", () => {
        it.each(["/privacy/staff", "/privacy/staff/delete-data"])("opens %s on the staff apps' policy", path => {
            const originalScrollIntoView = Element.prototype.scrollIntoView;
            Element.prototype.scrollIntoView = jest.fn() as unknown as typeof Element.prototype.scrollIntoView;
            try {
                renderPrivacyAt(path);

                expect(selectedTabName()).toBe("IC Workstation and IC Crew (staff)");
                expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(path.endsWith("delete-data") ? 1 : 0);
            } finally {
                Element.prototype.scrollIntoView = originalScrollIntoView;
            }
        });
    });

    describe("/privacy/delivery route", () => {
        it("opens the privacy page directly on the Astra Courier policy", () => {
            renderPrivacyAt("/privacy/delivery");

            expect(screen.getByRole("heading", { level: 1, name: "Astra Courier Privacy Policy" })).toBeTruthy();
            expect(selectedTabName()).toBe("Astra Courier (delivery)");
        });

        it("opens the deletion steps directly on /privacy/delivery/delete-data", () => {
            const originalScrollIntoView = Element.prototype.scrollIntoView;
            const scrolled: string[] = [];
            Element.prototype.scrollIntoView = jest.fn(function (this: Element) {
                scrolled.push(this.id);
            }) as unknown as typeof Element.prototype.scrollIntoView;
            try {
                renderPrivacyAt("/privacy/delivery/delete-data");

                expect(selectedTabName()).toBe("Astra Courier (delivery)");
                expect(screen.getByRole("heading", { level: 2, name: "7. Delete your data" })).toBeTruthy();
                expect(scrolled).toEqual(["delete-data"]);
            } finally {
                Element.prototype.scrollIntoView = originalScrollIntoView;
            }
        });

        it("swaps policy and URL both ways when the tabs are clicked", () => {
            renderPrivacyAt("/privacy");

            fireEvent.click(screen.getByRole("tab", { name: "Astra Courier (delivery)" }));
            expect(screen.getByTestId("location-probe").getAttribute("data-pathname")).toBe("/privacy/delivery");
            expect(screen.getByRole("heading", { level: 1, name: "Astra Courier Privacy Policy" })).toBeTruthy();

            fireEvent.click(screen.getByRole("tab", { name: "IC Pizza (website, app, kiosk)" }));
            expect(screen.getByTestId("location-probe").getAttribute("data-pathname")).toBe("/privacy");
            expect(screen.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeTruthy();
        });
    });
});
