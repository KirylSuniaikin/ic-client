import * as React from "react";
import { describe, it, expect, jest } from "@jest/globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LearningImage } from "./LearningImage";

describe("LearningImage", () => {
    it("shows the kind tile when there is no path and a kind", () => {
        render(<LearningImage path={null} kind="video" alt="" />);

        expect(screen.getByTestId("learning-cover-tile").getAttribute("data-kind")).toBe("video");
        expect(screen.queryByTestId("learning-image-placeholder")).toBeNull();
    });

    it("keeps the plain placeholder when no kind is given", () => {
        render(<LearningImage path={null} alt="" />);

        expect(screen.getByTestId("learning-image-placeholder")).toBeTruthy();
        expect(screen.queryByTestId("learning-cover-tile")).toBeNull();
    });

    it("falls back to the kind tile when the fetch fails", async () => {
        const fetchImage = jest.fn((_path: string): Promise<Blob> => Promise.reject(new Error("404")));

        render(<LearningImage path="/img/1" kind="steps" alt="" fetchImage={fetchImage} />);

        await waitFor(() => expect(fetchImage).toHaveBeenCalled());
        expect(screen.getByTestId("learning-cover-tile").getAttribute("data-kind")).toBe("steps");
    });

    it("shows a picture from the media CDN directly and falls back when it does not load", () => {
        const fetchImage = jest.fn((_path: string): Promise<Blob> => Promise.resolve(new Blob()));
        const address = "https://media.ic-pizza.com/ic-pizza/learn/lessons/a/poster.jpg";

        render(<LearningImage path={address} kind="video" alt="Poster" fetchImage={fetchImage} />);

        const picture = screen.getByRole("img", { name: "Poster" });
        expect(picture.getAttribute("src")).toBe(address);
        expect(fetchImage).not.toHaveBeenCalled();

        fireEvent.error(picture);

        expect(screen.getByTestId("learning-cover-tile").getAttribute("data-kind")).toBe("video");
    });
});
