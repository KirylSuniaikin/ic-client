import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { KeetaCard } from "./KeetaCard";
import { KEETA_PAGE_BG, KEETA_TEXT, KEETA_TEXT_MUTED } from "./keetaStyles";
import { logger } from "../../../../shared/utils/logger";

type CardProps = React.ComponentProps<typeof KeetaCard>;

/** A card that folds, with an action and a child to watch. */
function cardElement(props: Partial<CardProps> = {}): React.JSX.Element {
    return (
        <KeetaCard
            title="Categories"
            subtitle="Pick one"
            testId="card"
            sectionKey="categories"
            actions={<button type="button" data-testid="card-action">Add</button>}
            {...props}
        >
            <p data-testid="card-child">Rows</p>
        </KeetaCard>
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

describe("KeetaCard: folding", () => {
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
                <KeetaCard title="One" testId="one" sectionKey="categories">a</KeetaCard>
                <KeetaCard title="Two" testId="two" sectionKey="products">b</KeetaCard>
            </>
        );

        expect(screen.getByTestId("one-body").id).not.toBe(screen.getByTestId("two-body").id);
    });
});

describe("KeetaCard: remembering the fold", () => {
    it("is folded again after a remount, and the browser holds 'collapsed'", () => {
        const view = renderCard();
        fireEvent.click(toggle());
        expect(window.localStorage.getItem("keetaAdmin.section.categories")).toBe("collapsed");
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

        expect(window.localStorage.getItem("keetaAdmin.section.categories")).toBe("expanded");
    });

    it("opens folded when the browser already holds 'collapsed' for its key", () => {
        window.localStorage.setItem("keetaAdmin.section.categories", "collapsed");

        renderCard();

        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(body().hidden).toBe(true);
    });

    it("opens expanded for any other stored value", () => {
        window.localStorage.setItem("keetaAdmin.section.categories", "garbage");

        renderCard();

        expect(toggle().getAttribute("aria-expanded")).toBe("true");
    });

    it("keeps one memory per section key", () => {
        render(
            <>
                <KeetaCard title="One" testId="one" sectionKey="categories">a</KeetaCard>
                <KeetaCard title="Two" testId="two" sectionKey="products">b</KeetaCard>
            </>
        );

        fireEvent.click(screen.getByTestId("one-toggle"));

        expect(screen.getByTestId("one-toggle").getAttribute("aria-expanded")).toBe("false");
        expect(screen.getByTestId("two-toggle").getAttribute("aria-expanded")).toBe("true");
        expect(window.localStorage.getItem("keetaAdmin.section.products")).toBeNull();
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
        expect(read).toHaveBeenCalledWith("keetaAdmin.section.categories");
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

describe("KeetaCard: the count", () => {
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

        expect(window.getComputedStyle(count).color).toBe(toRgb(KEETA_TEXT_MUTED));
        expect(headingOf(count)).toBe(screen.getByRole("heading", { level: 2 }));
        // Neither is set on the count itself, so both come from the heading.
        expect(generatedRule(count).getPropertyValue("font-size")).toBe("");
        expect(generatedRule(count).getPropertyValue("font-weight")).toBe("");
    });
});

describe("KeetaCard: the toggle's look", () => {
    it("keeps the heading's typography and lets it grow, and shrink below its content so a long title wraps", () => {
        renderCard();
        const style = window.getComputedStyle(headingOf(toggle()));

        expect(style.fontWeight).toBe("700");
        expect(style.fontSize).toBe("1rem");
        expect(style.color).toBe(toRgb(KEETA_TEXT));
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

        expect(generatedRule(toggle(), ":hover").getPropertyValue("background-color").toLowerCase()).toBe(KEETA_PAGE_BG);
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

describe("KeetaCard: the chevron", () => {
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
        expect(window.getComputedStyle(chevron()).color).toBe(toRgb(KEETA_TEXT_MUTED));
        expect(chevron().getAttribute("aria-hidden")).toBe("true");
    });

    it("comes last in the toggle, after the title and the count", () => {
        renderCard({ count: 6 });

        expect(toggle().children).toHaveLength(2);
        expect(toggle().children[0].textContent).toBe("Categories (6)");
        expect(toggle().lastElementChild).toBe(chevron());
    });
});

describe("KeetaCard: the keyboard", () => {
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

describe("KeetaCard: without a section key", () => {
    it("renders as it always has: no toggle, no wrapper, the heading is the title and the children sit in the section", () => {
        const { container } = render(
            <KeetaCard
                title="Shops"
                subtitle="Linked shops"
                testId="plain"
                actions={<button type="button" data-testid="plain-action">Link</button>}
            >
                <p data-testid="plain-child">Rows</p>
            </KeetaCard>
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
            <KeetaCard
                title="Shops"
                subtitle="Linked shops"
                testId="plain"
                actions={<button type="button" data-testid="plain-action">Link</button>}
            >
                <p data-testid="plain-child">Rows</p>
            </KeetaCard>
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
        const view = render(<KeetaCard title="Shops" testId="plain">rows</KeetaCard>);
        const heading = screen.getByRole("heading", { level: 2 });

        expect(window.getComputedStyle(titleRowOf(heading)).marginBottom).toBe("12px");
        expect(window.getComputedStyle(heading).flexGrow).toBe("1");
        // The zero minimum width belongs to the toggle; a card that does not fold keeps its heading as it was.
        expect(window.getComputedStyle(heading).minWidth).not.toBe("0");
        view.unmount();

        render(<KeetaCard title="Shops" subtitle="Linked shops" testId="plain">rows</KeetaCard>);

        expect(window.getComputedStyle(titleRowOf(screen.getByRole("heading", { level: 2 }))).marginBottom).toBe("4px");
    });

    it("never touches storage", () => {
        const read = jest.spyOn(Storage.prototype, "getItem");
        const write = jest.spyOn(Storage.prototype, "setItem");

        render(<KeetaCard title="Shops" testId="plain">rows</KeetaCard>);

        expect(read).not.toHaveBeenCalled();
        expect(write).not.toHaveBeenCalled();
    });

    it("adds only the count to the heading when given a count alone", () => {
        const { container } = render(
            <KeetaCard title="Orders" count={3} testId="plain">
                <p data-testid="plain-child">Rows</p>
            </KeetaCard>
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

describe("KeetaCard: test ids", () => {
    it("adds none of its own when the card has no test id", () => {
        const { container } = render(
            <KeetaCard title="Sync" sectionKey="sync" count={1}>
                <p>rows</p>
            </KeetaCard>
        );

        // MUI stamps its own id on every icon; the card must add none beside it (not even an "undefined-toggle").
        const ids = Array.from(container.querySelectorAll("[data-testid]")).map(element => element.getAttribute("data-testid"));
        expect(ids).toEqual(["ExpandMoreRoundedIcon"]);
    });
});
