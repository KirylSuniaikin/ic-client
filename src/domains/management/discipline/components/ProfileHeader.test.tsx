import { describe, it, expect } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import ProfileHeader from "./ProfileHeader";
import ProfileStats from "./ProfileStats";
import { StaffRoles } from "../../../auth/types";

describe("ProfileHeader", () => {
    it("shows initials, name, role and the zone pill when there is no photo", () => {
        render(<ProfileHeader name="Casey Lee" role={StaffRoles.SUPER_MANAGER} zone="YELLOW" />);

        expect(screen.getByText("CL")).toBeTruthy();
        expect(screen.getByText("Casey Lee")).toBeTruthy();
        expect(screen.getByText("super manager at IC Pizza")).toBeTruthy();
        expect(screen.getByTestId("profile-zone-pill").textContent).toBe("Yellow zone");
    });

    it("renders the photo when a url is given", () => {
        render(<ProfileHeader name="Casey" role={null} zone={null} photoUrl="/p.png" />);

        expect(screen.getByRole("img", { name: "Casey" }).getAttribute("src")).toBe("/p.png");
        expect(screen.queryByTestId("profile-zone-pill")).toBeNull();
    });
});

describe("ProfileStats", () => {
    const hours = { periodStart: "2026-11-01", periodEnd: "2026-11-12", totalHours: 120.5 };

    it("shows score, hours this month and violation count with the date range", () => {
        render(<ProfileStats score={82} zone="GREEN" activeCount={2} hours={hours} />);

        expect(screen.getByTestId("my-profile-score").textContent).toBe("82");
        expect(screen.getByTestId("profile-hours").textContent).toBe("120.5 h");
        expect(screen.getByText("Hours this month")).toBeTruthy();
        expect(screen.getByTestId("profile-active-count").textContent).toBe("2");
        expect(screen.getByTestId("profile-hours-range").textContent).toBe("1 Nov – 12 Nov 2026");
        expect(screen.queryByText(/Total salary/)).toBeNull();
    });

    it("shows a true zero as '0 h'", () => {
        render(<ProfileStats score={100} zone="GREEN" activeCount={0} hours={{ ...hours, totalHours: 0 }} />);

        expect(screen.getByTestId("profile-hours").textContent).toBe("0 h");
    });

    it("shows dashes and no range while data is missing", () => {
        render(<ProfileStats score={null} zone={null} activeCount={null} hours={null} />);

        expect(screen.getByTestId("my-profile-score").textContent).toBe("–");
        expect(screen.getByTestId("profile-hours").textContent).toBe("–");
        expect(screen.queryByTestId("profile-hours-range")).toBeNull();
    });
});
