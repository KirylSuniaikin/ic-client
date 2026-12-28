import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React, { useEffect } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { CardHeaderAction, FoldableCard } from "./FoldableCard";
import { ADMIN_PAGE_BG, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "./adminStyles";
import { logger } from "../../../../shared/utils/logger";

type CardProps = React.ComponentProps<typeof FoldableCard>;

/** A card that folds, with an action and a child to watch. */
function cardElement(props: Partial<CardProps> = {}): React.JSX.Element {
    return (
        <FoldableCard
            title="Categories"
            subtitle="Pick one"
            testId="card"
            memoryKey="test.section.categories"
            actions={<button type="button" data-testid="card-action">Add</button>}
            {...props}
        >
            <p data-testid="card-child">Rows</p>
        </FoldableCard>
    );
}

function renderCard(props: Partial<CardProps> = {}): RenderResult {
    return render(cardElement(props));
}

function toggle(): HTMLElement {
    return screen.getByTestId("card-toggle");
}

function body(): HTMLElement {
    return screen.getByTestId("card-body");
}

function titleRowOf(heading: HTMLElement): HTMLElement {
    const row = heading.parentElement;
    if (!row) throw new Error("the heading has no title row");
    return row;
}

function headingOf(button: HTMLElement): HTMLElement {
    const heading = button.closest("h2");
    if (!heading) throw new Error("the button is not inside a heading");
    return heading;
}

function titleRow(): HTMLElement {
    return titleRowOf(headingOf(toggle()));
}

/** "#8a807a" as the "rgb(138, 128, 122)" jsdom reports for a computed colour. */
function toRgb(hex: string): string {
    const [red, green, blue] = [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16));
    return `rgb(${red}, ${green}, ${blue})`;
}

function isStyleRule(rule: CSSRule): rule is CSSStyleRule {
    return "selectorText" in rule;
}

/**
 * The declarations emotion generated for an element, or for one of its pseudo-classes. jsdom does not
 * resolve `inherit` or `:hover` in computed style, so those are read from the rule itself.
 */
function generatedRule(element: Element, pseudoClass = ""): CSSStyleDeclaration {
    const generatedClass = Array.from(element.classList).find(name => name.startsWith("css-"));
    if (generatedClass === undefined) throw new Error("the element has no generated style class");
    const selector = `.${generatedClass}${pseudoClass}`;
    for (const sheet of Array.from(document.styleSheets)) {
        for (const rule of Array.from(sheet.cssRules)) {
            if (isStyleRule(rule) && rule.selectorText === selector) return rule.style;
        }
    }
    throw new Error(`no style rule was generated for ${selector}`);
}

/** The element the toggle's aria-controls resolves to; null when it names nothing in the document. */
function controlledElement(): HTMLElement | null {
    const id = toggle().getAttribute("aria-controls");
    return id === null ? null : document.getElementById(id);
}

beforeEach(() => {
    window.localStorage.clear();
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("FoldableCard: folding", () => {
    it("starts expanded, and the toggle says so", () => {
        renderCard();

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(body().hidden).toBe(false);
        expect(screen.getByTestId("card-action")).toBeTruthy();
    });

    it("folds from the toggle: the subtitle and children are hidden, the actions are gone, and aria-expanded follows", () => {
        renderCard();

        fireEvent.click(toggle());

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(body().hidden).toBe(true);
        // Hidden, not removed: the body stays mounted under the hidden attribute.
        expect(screen.getByTestId("card-child").closest("[hidden]")).toBe(body());
        expect(screen.getByText("Pick one").closest("[hidden]")).toBe(body());
        expect(screen.queryByTestId("card-action")).toBeNull();

        fireEvent.click(toggle());

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(body().hidden).toBe(false);
        expect(screen.getByTestId("card-action")).toBeTruthy();
    });

    it("points aria-controls at the body, folded or not, and keeps the toggle in the heading and the actions out of it", () => {
        renderCard();

        expect(toggle().getAttribute("aria-controls")).toBeTruthy();
        expect(controlledElement()).toBe(body());
        expect(toggle().closest("h2")).not.toBeNull();
        expect(toggle().contains(screen.getByTestId("card-action"))).toBe(false);

        fireEvent.click(toggle());

        expect(controlledElement()).toBe(body());
    });

    it("closes the gap under the title row while folded, and gives it back when opened", () => {
        renderCard();
        // With a subtitle the row keeps 0.5 spacing units (4 px) above it.
        expect(window.getComputedStyle(titleRow()).marginBottom).toBe("4px");

        fireEvent.click(toggle());
        expect(window.getComputedStyle(titleRow()).marginBottom).toBe("0px");

        fireEvent.click(toggle());
        expect(window.getComputedStyle(titleRow()).marginBottom).toBe("4px");
    });

    it("closes the gap of a card without a subtitle as well", () => {
        renderCard({ subtitle: undefined });
        // Without a subtitle the row keeps 1.5 spacing units (12 px) above the children.
        expect(window.getComputedStyle(titleRow()).marginBottom).toBe("12px");

        fireEvent.click(toggle());

        expect(window.getComputedStyle(titleRow()).marginBottom).toBe("0px");
    });

    it("keeps the subtitle and the children together in the one body, whether it is open or folded", () => {
        renderCard();

        expect(body().contains(screen.getByText("Pick one"))).toBe(true);
        expect(body().contains(screen.getByTestId("card-child"))).toBe(true);
        expect(body().contains(screen.getByTestId("card-action"))).toBe(false);

        fireEvent.click(toggle());

        expect(body().contains(screen.getByText("Pick one"))).toBe(true);
        expect(body().contains(screen.getByTestId("card-child"))).toBe(true);
    });

    it("gives each card its own body id", () => {
        render(
            <>
                <FoldableCard title="One" testId="one" memoryKey="test.section.categories">a</FoldableCard>
                <FoldableCard title="Two" testId="two" memoryKey="test.section.products">b</FoldableCard>
            </>
        );

        expect(screen.getByTestId("one-body").id).not.toBe(screen.getByTestId("two-body").id);
    });
});

describe("FoldableCard: remembering the fold", () => {
    it("is folded again after a remount, and the browser holds 'collapsed'", () => {
        const view = renderCard();
        fireEvent.click(toggle());
        expect(window.localStorage.getItem("test.section.categories")).toBe("collapsed");
        view.unmount();

        renderCard();

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(body().hidden).toBe(true);
        expect(screen.queryByTestId("card-action")).toBeNull();
    });

    it("stores 'expanded' when the owner opens it again", () => {
        renderCard();

        fireEvent.click(toggle());
        fireEvent.click(toggle());

        expect(window.localStorage.getItem("test.section.categories")).toBe("expanded");
    });

    it("opens folded when the browser already holds 'collapsed' for its key", () => {
        window.localStorage.setItem("test.section.categories", "collapsed");

        renderCard();

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(body().hidden).toBe(true);
    });

    it("opens expanded for any other stored value", () => {
        window.localStorage.setItem("test.section.categories", "garbage");

        renderCard();

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
    });

    it("keeps one memory per section key", () => {
        render(
            <>
                <FoldableCard title="One" testId="one" memoryKey="test.section.categories">a</FoldableCard>
                <FoldableCard title="Two" testId="two" memoryKey="test.section.products">b</FoldableCard>
            </>
        );

        fireEvent.click(screen.getByTestId("one-toggle"));

        expect(screen.getByTestId("one-toggle").getAttribute("aria-expanded")).toBe("false");
        expect(screen.getByTestId("two-toggle").getAttribute("aria-expanded")).toBe("true");
        expect(window.localStorage.getItem("test.section.products")).toBeNull();
    });

    it("still renders expanded and still toggles when the browser blocks storage", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("storage is blocked");
        });
        jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("storage is blocked");
        });

        renderCard();
        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        fireEvent.click(toggle());

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(body().hidden).toBe(true);
        expect(warn).toHaveBeenCalledTimes(2);
    });

    it("folds in memory when only the write fails, and opens again on the next mount", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("storage is full");
        });
        const view = renderCard();

        fireEvent.click(toggle());

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(body().hidden).toBe(true);
        expect(warn).toHaveBeenCalledTimes(1);
        view.unmount();

        renderCard();

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(body().hidden).toBe(false);
    });

    it("reads the memory once, at mount, and never again while the card stays", () => {
        const read = jest.spyOn(Storage.prototype, "getItem");
        const view = renderCard();

        fireEvent.click(toggle());
        fireEvent.click(toggle());
        view.rerender(cardElement({ count: 7, title: "Categories now" }));

        expect(read).toHaveBeenCalledTimes(1);
        expect(read).toHaveBeenCalledWith("test.section.categories");
    });

    it("keeps its fold when the title and the count change under it, as they do when the owner switches category", () => {
        const view = renderCard({ title: "Products in Pizza", count: 2 });
        fireEvent.click(toggle());

        view.rerender(cardElement({ title: "Products in Drinks", count: 5 }));

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(body().hidden).toBe(true);
        expect(screen.getByRole("button", { name: "Products in Drinks (5)" })).toBe(toggle());
    });
});

describe("FoldableCard: the count", () => {
    it("shows the count after the title, and the toggle is named with it", () => {
        renderCard({ count: 6 });

        expect(screen.getByTestId("card-count").textContent).toBe("(6)");
        expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Categories (6)");
        expect(screen.getByRole("button", { name: "Categories (6)" })).toBe(toggle());
    });

    it("keeps the title, the space and the count in one element of the button, so the space survives its flex layout", () => {
        renderCard({ count: 6 });

        // A flex container drops a lone space between its items; inside one element it stays a space.
        expect(toggle().children[0].textContent).toBe("Categories (6)");
        expect(toggle().children[0].contains(screen.getByTestId("card-count"))).toBe(true);
    });

    it("shows 0 as (0)", () => {
        renderCard({ count: 0 });

        expect(screen.getByTestId("card-count").textContent).toBe("(0)");
    });

    it("shows nothing when there is no count, and the toggle is named by the title alone", () => {
        renderCard();

        expect(screen.queryByTestId("card-count")).toBeNull();
        expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Categories");
        expect(screen.getByRole("button", { name: "Categories" })).toBe(toggle());
    });

    it("keeps the count visible while the card is folded", () => {
        renderCard({ count: 6 });

        fireEvent.click(toggle());

        expect(screen.getByTestId("card-count").textContent).toBe("(6)");
        expect(screen.getByRole("button", { name: "Categories (6)" })).toBe(toggle());
    });

    it("follows the count as it changes", () => {
        const view = renderCard({ count: 6 });

        view.rerender(cardElement({ count: 7 }));
        expect(screen.getByTestId("card-count").textContent).toBe("(7)");

        view.rerender(cardElement({ count: undefined }));
        expect(screen.queryByTestId("card-count")).toBeNull();
        expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Categories");
    });

    it("shows the count muted and leaves its size and weight to the title it sits in", () => {
        renderCard({ count: 6 });
        const count = screen.getByTestId("card-count");

        expect(window.getComputedStyle(count).color).toBe(toRgb(ADMIN_TEXT_MUTED));
        expect(headingOf(count)).toBe(screen.getByRole("heading", { level: 2 }));
        // Neither is set on the count itself, so both come from the heading.
        expect(generatedRule(count).getPropertyValue("font-size")).toBe("");
        expect(generatedRule(count).getPropertyValue("font-weight")).toBe("");
    });
});

describe("FoldableCard: the toggle's look", () => {
    it("keeps the heading's typography and lets it grow, and shrink below its content so a long title wraps", () => {
        renderCard();
        const style = window.getComputedStyle(headingOf(toggle()));

        expect(style.fontWeight).toBe("700");
        expect(style.fontSize).toBe("1rem");
        expect(style.color).toBe(toRgb(ADMIN_TEXT));
        expect(style.flexGrow).toBe("1");
        expect(style.minWidth).toBe("0");
    });

    it("puts the title at the left of the row, because ButtonBase would centre it", () => {
        renderCard();
        const style = window.getComputedStyle(toggle());

        expect(style.justifyContent).toBe("flex-start");
        expect(style.textAlign).toBe("left");
    });

    it("takes the heading's font and colour instead of the browser's own button styles", () => {
        renderCard();
        const rule = generatedRule(toggle());

        expect(rule.getPropertyValue("font")).toBe("inherit");
        expect(rule.getPropertyValue("color")).toBe("inherit");
    });

    it("tints its background with the page ground colour on hover", () => {
        renderCard();

        expect(generatedRule(toggle(), ":hover").getPropertyValue("background-color").toLowerCase()).toBe(ADMIN_PAGE_BG);
    });

    it("widens its hit area with padding that equal negative margins give back, so the title row keeps its height", () => {
        renderCard();
        const style = window.getComputedStyle(toggle());
        const net = (padding: string, margin: string): number => parseFloat(padding) + parseFloat(margin);

        expect(net(style.paddingTop, style.marginTop)).toBe(0);
        expect(net(style.paddingBottom, style.marginBottom)).toBe(0);
        expect(net(style.paddingLeft, style.marginLeft)).toBe(0);
        expect(net(style.paddingRight, style.marginRight)).toBe(0);
    });
});

describe("FoldableCard: the chevron", () => {
    function chevron(): HTMLElement {
        return within(toggle()).getByTestId("ExpandMoreRoundedIcon");
    }

    it("points up while the card is open and down once it is folded, turning over 150 ms", () => {
        renderCard();
        expect(window.getComputedStyle(chevron()).transform).toBe("rotate(180deg)");
        expect(window.getComputedStyle(chevron()).transition).toBe("transform 150ms");

        fireEvent.click(toggle());

        expect(window.getComputedStyle(chevron()).transform).toBe("none");
        expect(window.getComputedStyle(chevron()).transition).toBe("transform 150ms");

        fireEvent.click(toggle());

        expect(window.getComputedStyle(chevron()).transform).toBe("rotate(180deg)");
    });

    it("is small and muted, and hidden from screen readers so the toggle is named by the title alone", () => {
        renderCard();

        expect(chevron().classList.contains("MuiSvgIcon-fontSizeSmall")).toBe(true);
        expect(window.getComputedStyle(chevron()).color).toBe(toRgb(ADMIN_TEXT_MUTED));
        expect(chevron().getAttribute("aria-hidden")).toBe("true");
    });

    it("comes last in the toggle, after the title and the count", () => {
        renderCard({ count: 6 });

        expect(toggle().children).toHaveLength(2);
        expect(toggle().children[0].textContent).toBe("Categories (6)");
        expect(toggle().lastElementChild).toBe(chevron());
    });
});

describe("FoldableCard: the keyboard", () => {
    it("is a real button that never submits a form around the card", () => {
        renderCard();

        expect(toggle().tagName).toBe("BUTTON");
        expect(toggle().getAttribute("type")).toBe("button");
    });

    it("comes before the actions in the tab order", () => {
        renderCard();

        userEvent.tab();
        expect(document.activeElement).toBe(toggle());

        userEvent.tab();
        expect(document.activeElement).toBe(screen.getByTestId("card-action"));
    });

    it("folds on Enter and opens again on Space", () => {
        renderCard();
        toggle().focus();

        userEvent.keyboard("{enter}");
        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(body().hidden).toBe(true);

        userEvent.keyboard(" ");
        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(body().hidden).toBe(false);
    });
});

describe("FoldableCard: without a memory key", () => {
    it("renders as it always has: no toggle, no wrapper, the heading is the title and the children sit in the section", () => {
        const { container } = render(
            <FoldableCard
                title="Shops"
                subtitle="Linked shops"
                testId="plain"
                actions={<button type="button" data-testid="plain-action">Link</button>}
            >
                <p data-testid="plain-child">Rows</p>
            </FoldableCard>
        );
        const section = screen.getByTestId("plain");

        expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Shops");
        expect(container.querySelector("[aria-expanded]")).toBeNull();
        expect(container.querySelector("[aria-controls]")).toBeNull();
        expect(container.querySelectorAll("button")).toHaveLength(1);
        expect(screen.queryByTestId("plain-toggle")).toBeNull();
        expect(screen.queryByTestId("plain-body")).toBeNull();
        expect(screen.queryByTestId("plain-count")).toBeNull();
        expect(screen.getByTestId("plain-child").parentElement).toBe(section);
        expect(screen.getByText("Linked shops").parentElement).toBe(section);
        expect(screen.getByTestId("plain-action")).toBeTruthy();
    });

    it("keeps its structure: a title row of heading and actions, then the subtitle, then the children, with nothing added", () => {
        render(
            <FoldableCard
                title="Shops"
                subtitle="Linked shops"
                testId="plain"
                actions={<button type="button" data-testid="plain-action">Link</button>}
            >
                <p data-testid="plain-child">Rows</p>
            </FoldableCard>
        );
        const section = screen.getByTestId("plain");
        const heading = screen.getByRole("heading", { level: 2 });

        expect(section.tagName).toBe("SECTION");
        expect(Array.from(section.children).map(child => child.tagName)).toEqual(["DIV", "P", "P"]);
        expect(Array.from(titleRowOf(heading).children).map(child => child.tagName)).toEqual(["H2", "BUTTON"]);
        // The title is a bare text node: no span, no button around it.
        expect(heading.childNodes).toHaveLength(1);
        expect(heading.firstChild?.nodeType).toBe(Node.TEXT_NODE);
        expect(section.querySelectorAll("[id], [hidden], [aria-expanded], [aria-controls]")).toHaveLength(0);
    });

    it("keeps its spacing and its heading style: a 12 px gap, or 4 px under a subtitle, and no zero minimum width", () => {
        const view = render(<FoldableCard title="Shops" testId="plain">rows</FoldableCard>);
        const heading = screen.getByRole("heading", { level: 2 });

        expect(window.getComputedStyle(titleRowOf(heading)).marginBottom).toBe("12px");
        expect(window.getComputedStyle(heading).flexGrow).toBe("1");
        // The zero minimum width belongs to the toggle; a card that does not fold keeps its heading as it was.
        expect(window.getComputedStyle(heading).minWidth).not.toBe("0");
        view.unmount();

        render(<FoldableCard title="Shops" subtitle="Linked shops" testId="plain">rows</FoldableCard>);

        expect(window.getComputedStyle(titleRowOf(screen.getByRole("heading", { level: 2 }))).marginBottom).toBe("4px");
    });

    it("never touches storage", () => {
        const read = jest.spyOn(Storage.prototype, "getItem");
        const write = jest.spyOn(Storage.prototype, "setItem");

        render(<FoldableCard title="Shops" testId="plain">rows</FoldableCard>);

        expect(read).not.toHaveBeenCalled();
        expect(write).not.toHaveBeenCalled();
    });

    it("ignores defaultExpanded and lazy: it stays a plain, open card and still never touches storage", () => {
        const read = jest.spyOn(Storage.prototype, "getItem");
        const write = jest.spyOn(Storage.prototype, "setItem");

        render(
            <FoldableCard
                title="Shops"
                testId="plain"
                defaultExpanded={false}
                lazy
                actions={<button type="button" data-testid="plain-action">Link</button>}
            >
                <p data-testid="plain-child">Rows</p>
            </FoldableCard>
        );

        expect(screen.queryByRole("button", { expanded: true })).toBeNull();
        expect(screen.queryByRole("button", { expanded: false })).toBeNull();
        expect(screen.queryByTestId("plain-toggle")).toBeNull();
        expect(screen.queryByTestId("plain-body")).toBeNull();
        expect(screen.getByTestId("plain").contains(screen.getByTestId("plain-child"))).toBe(true);
        expect(screen.getByTestId("plain-action")).toBeTruthy();
        expect(read).not.toHaveBeenCalled();
        expect(write).not.toHaveBeenCalled();
    });

    it("adds only the count to the heading when given a count alone", () => {
        const { container } = render(
            <FoldableCard title="Orders" count={3} testId="plain">
                <p data-testid="plain-child">Rows</p>
            </FoldableCard>
        );
        const heading = screen.getByRole("heading", { level: 2 });

        expect(heading.textContent).toBe("Orders (3)");
        expect(heading.children).toHaveLength(1);
        expect(heading.children[0]).toBe(screen.getByTestId("plain-count"));
        expect(container.querySelector("button")).toBeNull();
        expect(container.querySelector("[aria-expanded]")).toBeNull();
        expect(screen.queryByTestId("plain-body")).toBeNull();
        expect(screen.getByTestId("plain-child").parentElement).toBe(screen.getByTestId("plain"));
    });
});

describe("FoldableCard: the info", () => {
    it("puts the explanation behind an ⓘ right after the heading, outside it, and shows it on hover", async () => {
        renderCard({ subtitle: undefined, info: "Why this card" });

        const icon = screen.getByRole("img", { name: "About Categories" });
        const heading = headingOf(toggle());
        expect(heading.contains(icon)).toBe(false);
        expect(heading.nextElementSibling?.contains(icon)).toBe(true);
        expect(heading.textContent).toBe("Categories");
        expect(screen.queryByText("Why this card")).toBeNull();

        await userEvent.hover(icon);

        expect(await screen.findByText("Why this card")).toBeTruthy();
    });

    it("does not fold the card when the ⓘ is clicked", () => {
        renderCard({ info: "Why this card" });

        fireEvent.click(screen.getByRole("img", { name: "About Categories" }));

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(body().hidden).toBe(false);
        expect(window.localStorage.getItem("test.section.categories")).toBeNull();
    });

    it("sits beside the title of a plain card too, and keeps the subtitle where it was", () => {
        render(
            <FoldableCard title="Shops" subtitle="Linked shops" info="Why shops" testId="plain">
                rows
            </FoldableCard>
        );

        const heading = screen.getByRole("heading", { level: 2 });
        expect(heading.nextElementSibling).toBe(screen.getByTestId("plain-info"));
        expect(within(screen.getByTestId("plain-info")).getByRole("img", { name: "About Shops" })).toBeTruthy();
        expect(screen.getByText("Linked shops")).toBeTruthy();
    });

    it("renders no ⓘ without info", () => {
        renderCard();

        expect(screen.queryByRole("img", { name: "About Categories" })).toBeNull();
        expect(screen.queryByTestId("card-info")).toBeNull();
    });
});

describe("FoldableCard: test ids", () => {
    it("adds none of its own when the card has no test id", () => {
        const { container } = render(
            <FoldableCard title="Sync" memoryKey="test.section.sync" count={1}>
                <p>rows</p>
            </FoldableCard>
        );

        // MUI stamps its own id on every icon; the card must add none beside it (not even an "undefined-toggle").
        const ids = Array.from(container.querySelectorAll("[data-testid]")).map(element => element.getAttribute("data-testid"));
        expect(ids).toEqual(["ExpandMoreRoundedIcon"]);
    });
});

describe("FoldableCard: defaultExpanded", () => {
    function blockStorage(): void {
        jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("storage is blocked");
        });
        jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("storage is blocked");
        });
    }

    it("opens folded when the browser holds nothing, with its actions out of the way", () => {
        renderCard({ defaultExpanded: false });

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(body().hidden).toBe(true);
        expect(screen.queryByTestId("card-action")).toBeNull();
        expect(window.getComputedStyle(titleRow()).marginBottom).toBe("0px");
        // Folding by default is not a choice of the owner's, so nothing is written for it.
        expect(window.localStorage.getItem("test.section.categories")).toBeNull();
    });

    it("keeps the folded card's body mounted, so its children are hidden and not removed", () => {
        renderCard({ defaultExpanded: false });

        expect(body().hidden).toBe(true);
        expect(body().contains(screen.getByTestId("card-child"))).toBe(true);
        expect(controlledElement()).toBe(body());
    });

    it("opens folded for any stored value other than 'expanded'", () => {
        window.localStorage.setItem("test.section.categories", "garbage");

        renderCard({ defaultExpanded: false });

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
    });

    it("opens folded when the browser holds 'collapsed'", () => {
        window.localStorage.setItem("test.section.categories", "collapsed");

        renderCard({ defaultExpanded: false });

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
    });

    it("opens expanded when the browser holds 'expanded', whatever the default", () => {
        window.localStorage.setItem("test.section.categories", "expanded");

        renderCard({ defaultExpanded: false });

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(body().hidden).toBe(false);
        expect(screen.getByTestId("card-action")).toBeTruthy();
    });

    it("stores 'expanded' when the owner opens it, and 'collapsed' when the owner folds it again", () => {
        renderCard({ defaultExpanded: false });

        fireEvent.click(toggle());

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(body().hidden).toBe(false);
        expect(screen.getByTestId("card-action")).toBeTruthy();
        expect(window.localStorage.getItem("test.section.categories")).toBe("expanded");

        fireEvent.click(toggle());

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(window.localStorage.getItem("test.section.categories")).toBe("collapsed");
    });

    it("is open after a remount once the owner opened it, because the owner's choice beats the default", () => {
        const view = renderCard({ defaultExpanded: false });
        fireEvent.click(toggle());
        view.unmount();

        renderCard({ defaultExpanded: false });

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
    });

    it("opens expanded for true, as when it is left out, even for a stray stored value", () => {
        window.localStorage.setItem("test.section.categories", "garbage");

        renderCard({ defaultExpanded: true });

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
    });

    it("opens folded, warns once, and still toggles in memory when the browser blocks storage", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        blockStorage();

        renderCard({ defaultExpanded: false });

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(body().hidden).toBe(true);
        expect(warn).toHaveBeenCalledTimes(1);

        fireEvent.click(toggle());

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(body().hidden).toBe(false);
        // The write fails as well, and says so once more.
        expect(warn).toHaveBeenCalledTimes(2);
    });

    it("still opens expanded when the browser blocks storage and the default is left out", () => {
        jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        blockStorage();

        renderCard();

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
    });

    it("reads the memory once, at mount, under the exact key it was given", () => {
        const read = jest.spyOn(Storage.prototype, "getItem");
        const view = renderCard({ defaultExpanded: false });

        fireEvent.click(toggle());
        fireEvent.click(toggle());
        view.rerender(cardElement({ defaultExpanded: false, count: 3 }));

        expect(read).toHaveBeenCalledTimes(1);
        expect(read).toHaveBeenCalledWith("test.section.categories");
    });
});

/** Counts the times it mounted and unmounted, to show whether folding a card discards it. */
function Probe({ onMount, onUnmount }: { onMount: () => void; onUnmount: () => void }): React.JSX.Element {
    useEffect(() => {
        onMount();
        return onUnmount;
    }, [onMount, onUnmount]);
    return <p data-testid="probe">Probe</p>;
}

describe("FoldableCard: lazy", () => {
    const onMount = jest.fn<void, []>();
    const onUnmount = jest.fn<void, []>();

    /** A lazy card that opens folded, so its children have never been shown. */
    function lazyCard(props: Partial<CardProps> = {}): React.JSX.Element {
        return (
            <FoldableCard
                title="Items"
                subtitle="Pick one"
                testId="card"
                memoryKey="test.section.categories"
                lazy
                defaultExpanded={false}
                actions={<button type="button" data-testid="card-action">Add</button>}
                {...props}
            >
                <Probe onMount={onMount} onUnmount={onUnmount} />
            </FoldableCard>
        );
    }

    it("keeps the children out of a card that has never been open, with its body and subtitle in place", () => {
        render(lazyCard());

        expect(screen.queryByTestId("probe")).toBeNull();
        expect(onMount).not.toHaveBeenCalled();
        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(body().hidden).toBe(true);
        expect(body().contains(screen.getByText("Pick one"))).toBe(true);
        expect(controlledElement()).toBe(body());
    });

    it("mounts the children at the first open", () => {
        render(lazyCard());

        fireEvent.click(toggle());

        expect(body().hidden).toBe(false);
        expect(body().contains(screen.getByTestId("probe"))).toBe(true);
        expect(onMount).toHaveBeenCalledTimes(1);
    });

    it("keeps them mounted through a fold and an open again, so their mount effect runs exactly once", () => {
        render(lazyCard());

        fireEvent.click(toggle());
        fireEvent.click(toggle());

        expect(body().hidden).toBe(true);
        // Hidden, not removed: the children stay where they were.
        expect(body().contains(screen.getByTestId("probe"))).toBe(true);

        fireEvent.click(toggle());

        expect(body().hidden).toBe(false);
        expect(onMount).toHaveBeenCalledTimes(1);
        expect(onUnmount).not.toHaveBeenCalled();
    });

    it("renders the children at mount when the browser holds 'expanded'", () => {
        window.localStorage.setItem("test.section.categories", "expanded");

        render(lazyCard());

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByTestId("probe")).toBeTruthy();
        expect(onMount).toHaveBeenCalledTimes(1);
    });

    it("renders the children at mount when the card opens by default", () => {
        render(lazyCard({ defaultExpanded: undefined }));

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByTestId("probe")).toBeTruthy();
        expect(onMount).toHaveBeenCalledTimes(1);
    });

    it("keeps the children of a card that was open at mount when it is folded, so folding never discards them", () => {
        window.localStorage.setItem("test.section.categories", "expanded");
        render(lazyCard());

        fireEvent.click(toggle());

        expect(body().hidden).toBe(true);
        // Hidden, not removed: a card that opened at mount has been open before, however it opened.
        expect(body().contains(screen.getByTestId("probe"))).toBe(true);
        expect(onMount).toHaveBeenCalledTimes(1);
        expect(onUnmount).not.toHaveBeenCalled();
    });

    it("waits for the first open when the browser blocks storage and the card opens folded", () => {
        const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("storage is blocked");
        });
        jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("storage is blocked");
        });

        render(lazyCard());

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(screen.queryByTestId("probe")).toBeNull();
        expect(warn).toHaveBeenCalledTimes(1);

        fireEvent.click(toggle());

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByTestId("probe")).toBeTruthy();
        expect(onMount).toHaveBeenCalledTimes(1);
    });

    it("waits for the first open when the browser holds 'collapsed' and the default is open", () => {
        window.localStorage.setItem("test.section.categories", "collapsed");

        render(lazyCard({ defaultExpanded: undefined }));

        expect(screen.queryByTestId("probe")).toBeNull();

        fireEvent.click(toggle());

        expect(screen.getByTestId("probe")).toBeTruthy();
        expect(onMount).toHaveBeenCalledTimes(1);
    });

    it("renders the children of a lazy card that has no memory key, which does not fold", () => {
        render(
            <FoldableCard title="Items" testId="plain" lazy>
                <Probe onMount={onMount} onUnmount={onUnmount} />
            </FoldableCard>
        );

        expect(screen.getByTestId("probe")).toBeTruthy();
        expect(screen.queryByTestId("plain-toggle")).toBeNull();
        expect(screen.queryByTestId("plain-body")).toBeNull();
        expect(onMount).toHaveBeenCalledTimes(1);
    });

    it("leaves the count and the actions as they are: the count always shows, the actions only while open", () => {
        render(lazyCard({ count: 6 }));
        expect(screen.getByTestId("card-count").textContent).toBe("(6)");
        expect(screen.queryByTestId("card-action")).toBeNull();

        fireEvent.click(toggle());
        expect(screen.getByTestId("card-count").textContent).toBe("(6)");
        expect(screen.getByTestId("card-action")).toBeTruthy();

        fireEvent.click(toggle());
        expect(screen.getByTestId("card-count").textContent).toBe("(6)");
        expect(screen.queryByTestId("card-action")).toBeNull();
    });

    it("remembers the fold under its key like any other card", () => {
        const view = render(lazyCard());

        fireEvent.click(toggle());
        expect(window.localStorage.getItem("test.section.categories")).toBe("expanded");
        view.unmount();

        render(lazyCard());

        // The browser holds 'expanded', so this mount opens at once and shows its children.
        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByTestId("probe")).toBeTruthy();
    });

    it("unmounts the children only with the card", () => {
        const view = render(lazyCard());
        fireEvent.click(toggle());

        view.unmount();

        expect(onUnmount).toHaveBeenCalledTimes(1);
    });
});

describe("FoldableCard: a memory key that changes after mount", () => {
    it("is not read again, and the next toggle writes under the new key", () => {
        window.localStorage.setItem("test.section.products", "collapsed");
        const read = jest.spyOn(Storage.prototype, "getItem");
        const view = renderCard();

        view.rerender(cardElement({ memoryKey: "test.section.products" }));

        // Not re-read: the "collapsed" held under the new key does not fold the card that is on screen.
        expect(read).toHaveBeenCalledTimes(1);
        expect(toggle().getAttribute("aria-expanded")).toBe("true");

        fireEvent.click(toggle());
        fireEvent.click(toggle());

        expect(window.localStorage.getItem("test.section.products")).toBe("expanded");
        expect(window.localStorage.getItem("test.section.categories")).toBeNull();
    });
});

describe("FoldableCard: foldable without memory", () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    it("starts folded with defaultExpanded false", () => {
        renderCard({ memoryKey: undefined, foldable: true, defaultExpanded: false });

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(body().hidden).toBe(true);
    });

    it("opens expanded when only foldable is given", () => {
        renderCard({ memoryKey: undefined, foldable: true });

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        expect(body().hidden).toBe(false);
        expect(toggle().getAttribute("aria-controls")).toBe(body().id);
    });

    it("toggles by click, Enter and Space, and aria-expanded follows", () => {
        renderCard({ memoryKey: undefined, foldable: true, defaultExpanded: false });

        userEvent.click(toggle());
        expect(toggle().getAttribute("aria-expanded")).toBe("true");

        toggle().focus();
        userEvent.keyboard("{enter}");
        expect(toggle().getAttribute("aria-expanded")).toBe("false");

        userEvent.keyboard(" ");
        expect(toggle().getAttribute("aria-expanded")).toBe("true");
    });

    it("never touches storage", () => {
        const getItem = jest.spyOn(Storage.prototype, "getItem");
        const setItem = jest.spyOn(Storage.prototype, "setItem");
        renderCard({ memoryKey: undefined, foldable: true, defaultExpanded: false });

        userEvent.click(toggle());
        userEvent.click(toggle());

        expect(getItem).not.toHaveBeenCalled();
        expect(setItem).not.toHaveBeenCalled();
        expect(window.localStorage.length).toBe(0);
        getItem.mockRestore();
        setItem.mockRestore();
    });

    it("is folded again after a remount", () => {
        const first = renderCard({ memoryKey: undefined, foldable: true, defaultExpanded: false });
        userEvent.click(toggle());
        expect(toggle().getAttribute("aria-expanded")).toBe("true");
        first.unmount();

        renderCard({ memoryKey: undefined, foldable: true, defaultExpanded: false });

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
    });

    it("shows the count while folded", () => {
        renderCard({ memoryKey: undefined, foldable: true, defaultExpanded: false, count: 8 });

        expect(screen.getByTestId("card-count").textContent).toBe("(8)");
        expect(toggle().textContent).toBe("Categories (8)");
    });

    it("still remembers the choice when a memoryKey comes with it", () => {
        renderCard({ foldable: true, defaultExpanded: false });

        userEvent.click(toggle());

        expect(window.localStorage.getItem("test.section.categories")).not.toBeNull();
    });

    it("keeps children mounted while folded, ignoring lazy without a key", () => {
        renderCard({ memoryKey: undefined, foldable: true, defaultExpanded: false, lazy: true });

        expect(screen.getByTestId("card-child")).toBeTruthy();
    });
});

describe("FoldableCard: a click anywhere", () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    it("opens a folded card from its empty space", () => {
        renderCard({ defaultExpanded: false });
        fireEvent.click(screen.getByTestId("card"));

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
    });

    it("folds an open card from its title row but not from its content", () => {
        renderCard();
        fireEvent.click(screen.getByTestId("card-child"));
        expect(toggle().getAttribute("aria-expanded")).toBe("true");

        fireEvent.click(titleRowOf(headingOf(toggle())));
        expect(toggle().getAttribute("aria-expanded")).toBe("false");
    });

    it("toggles once from the toggle itself, and not at all from an action", () => {
        renderCard();
        fireEvent.click(screen.getByTestId("card-action"));
        expect(toggle().getAttribute("aria-expanded")).toBe("true");

        fireEvent.click(toggle());
        expect(toggle().getAttribute("aria-expanded")).toBe("false");
    });

    it("does nothing on a plain card", () => {
        renderCard({ memoryKey: undefined });
        fireEvent.click(screen.getByTestId("card"));

        expect(screen.getByTestId("card-child")).toBeTruthy();
    });
});

describe("CardHeaderAction", () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    const addButton = <CardHeaderAction><button type="button" data-testid="header-add">Add</button></CardHeaderAction>;

    it("puts the button in the card's title row", () => {
        render(<FoldableCard title="Categories" testId="card" memoryKey="test.section.header">{addButton}</FoldableCard>);

        expect(titleRowOf(headingOf(toggle())).contains(screen.getByTestId("header-add"))).toBe(true);
        expect(body().contains(screen.getByTestId("header-add"))).toBe(false);
    });

    it("hides the button while the card is folded", () => {
        render(<FoldableCard title="Categories" testId="card" memoryKey="test.section.header">{addButton}</FoldableCard>);
        fireEvent.click(toggle());

        const slot = screen.getByTestId("header-add").parentElement;
        expect(slot === null ? null : window.getComputedStyle(slot).display).toBe("none");
    });

    it("stays where it is outside a card", () => {
        render(addButton);

        expect(screen.getByTestId("header-add")).toBeTruthy();
    });
});
