import { describe, it, expect, afterEach } from "@jest/globals";
import { act, render, screen } from "@testing-library/react";
import { publishIntakeBottom, useIntakeBottom } from "./intakeFootprint";

let renders = 0;

function Reader(): JSX.Element {
    renders += 1;
    return <span data-testid="bottom">{useIntakeBottom()}</span>;
}

afterEach(() => {
    act(() => publishIntakeBottom(0));
    renders = 0;
});

describe("intakeFootprint", () => {
    it("reads 0 by default", () => {
        render(<Reader />);

        expect(screen.getByTestId("bottom").textContent).toBe("0");
    });

    it("hands a published bottom to a subscribed reader", () => {
        render(<Reader />);

        act(() => publishIntakeBottom(240));

        expect(screen.getByTestId("bottom").textContent).toBe("240");
    });

    it("lets a reader mounted later read the value already published", () => {
        publishIntakeBottom(180);

        render(<Reader />);

        expect(screen.getByTestId("bottom").textContent).toBe("180");
    });

    it("does not render again for an equal value", () => {
        render(<Reader />);
        act(() => publishIntakeBottom(240));
        const before = renders;

        act(() => publishIntakeBottom(240));

        expect(renders).toBe(before);
    });

    it("stops telling a reader once it unmounted", () => {
        const { unmount } = render(<Reader />);
        unmount();
        const before = renders;

        act(() => publishIntakeBottom(500));

        expect(renders).toBe(before);
    });
});
