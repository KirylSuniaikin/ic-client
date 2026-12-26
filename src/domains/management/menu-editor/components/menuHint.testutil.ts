import { fireEvent, screen, waitFor, within } from "@testing-library/react";

/** Opens the ⓘ inside the element, reads its explanation and closes it again. */
export async function hintTextOf(testId: string): Promise<string | null> {
    const icon = within(screen.getByTestId(testId)).getByRole("img");
    fireEvent.mouseOver(icon);
    const text = (await screen.findByRole("tooltip")).textContent;
    fireEvent.mouseLeave(icon);
    await waitFor(() => {
        if (screen.queryByRole("tooltip") !== null) throw new Error("The tooltip is still open");
    });
    return text;
}
