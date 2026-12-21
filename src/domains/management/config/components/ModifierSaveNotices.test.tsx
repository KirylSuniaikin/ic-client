import { describe, it, expect } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import { ModifierSaveNotices } from "./ModifierSaveNotices";

describe("ModifierSaveNotices", () => {
    it("renders nothing when there are no notices", () => {
        const { container } = render(<ModifierSaveNotices notices={[]} />);

        expect(container.firstChild).toBeNull();
    });

    it("renders one alert per notice, each with its severity", () => {
        render(
            <ModifierSaveNotices
                notices={[
                    { id: "a", severity: "error", text: "Could not save the modifiers: boom" },
                    { id: "b", severity: "warning", text: "Cutlery: reaches Keeta at the next Send" },
                ]}
            />
        );

        const first = screen.getByTestId("modifier-notice-0");
        const second = screen.getByTestId("modifier-notice-1");
        expect(first.textContent).toContain("Could not save the modifiers: boom");
        expect(first.className).toContain("MuiAlert-standardError");
        expect(second.textContent).toContain("Cutlery: reaches Keeta at the next Send");
        expect(second.className).toContain("MuiAlert-standardWarning");
        expect(screen.getByTestId("modifier-save-notices").children).toHaveLength(2);
    });
});
