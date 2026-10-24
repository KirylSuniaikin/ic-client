import { render } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import { KeetaOrderFeedContext } from "../KeetaOrderFeedContext";
import type { KeetaOrderFeed } from "../types";
import { KeetaOrderIntake } from "./KeetaOrderIntake";

/**
 * Helpers for the intake panel's tests. Named `.testutil.tsx` so CRA's testMatch does not collect it as an
 * (empty) suite.
 */

export interface RenderedIntake extends RenderResult {
    /** Renders the panel again under another feed, as the page does when the feed's orders change. */
    rerenderWith: (feed: KeetaOrderFeed) => void;
}

function panelUnder(feed: KeetaOrderFeed): JSX.Element {
    return (
        <KeetaOrderFeedContext.Provider value={feed}>
            <KeetaOrderIntake />
        </KeetaOrderFeedContext.Provider>
    );
}

export function renderIntake(feed: KeetaOrderFeed): RenderedIntake {
    const view = render(panelUnder(feed));
    return { ...view, rerenderWith: next => view.rerender(panelUnder(next)) };
}

// Testing Library answers a plain HTMLElement; `disabled` lives on the concrete element. Narrowed with
// instanceof, so a query that finds the wrong element fails here and not three lines later.
export function asButton(element: HTMLElement): HTMLButtonElement {
    if (!(element instanceof HTMLButtonElement)) throw new Error(`expected a button, found <${element.tagName}>`);
    return element;
}

export function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (reason: unknown) => void } {
    let resolve!: (value: T) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<T>((onResolve, onReject) => {
        resolve = onResolve;
        reject = onReject;
    });
    return { promise, resolve, reject };
}
