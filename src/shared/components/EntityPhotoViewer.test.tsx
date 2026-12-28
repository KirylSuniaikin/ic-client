import { jest, describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { EntityPhotoViewer } from "./EntityPhotoViewer";

// jsdom has no matchMedia, so MUI's useMediaQuery answers "phone" and the bottom sheet renders.
describe("EntityPhotoViewer on a phone", () => {
    const createObjectURL = URL.createObjectURL;
    const revokeObjectURL = URL.revokeObjectURL;

    beforeAll(() => {
        URL.createObjectURL = () => "blob:photo";
        URL.revokeObjectURL = () => undefined;
    });

    afterAll(() => {
        URL.createObjectURL = createObjectURL;
        URL.revokeObjectURL = revokeObjectURL;
    });

    it("keeps Close in a header that stays on top while a tall photo scrolls", async () => {
        const onClose = jest.fn();
        render(
            <EntityPhotoViewer
                open
                onClose={onClose}
                blob={new Blob(["x"], { type: "image/png" })}
                serverId={null}
                fetchImage={jest.fn<Promise<Blob | null>, [number]>()}
                title="Task photo"
                testIdPrefix="task-image"
            />
        );
        await screen.findByTestId("task-image-full");

        const header = screen.getByTestId("task-image-viewer-header");
        expect(getComputedStyle(header).position).toBe("sticky");
        expect(getComputedStyle(header).top).toBe("0px");
        fireEvent.click(within(header).getByRole("button", { name: "Close" }));

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(screen.getAllByRole("button", { name: "Close" })).toHaveLength(1);
    });
});
