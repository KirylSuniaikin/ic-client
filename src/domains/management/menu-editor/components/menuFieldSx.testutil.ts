function isStyleRule(rule: CSSRule): rule is CSSStyleRule {
    return "selectorText" in rule;
}

/**
 * The top padding the menu editor's small-input rule (menuFieldSx) gives an input, or undefined when no such rule
 * reaches it. Read from the generated rules rather than getComputedStyle: jsdom applies rules in sheet order and
 * ignores specificity, so it reports MUI's own 1px, which comes later in the sheet but loses in a browser.
 */
export function smallInputPaddingTop(input: Element): string | undefined {
    let paddingTop: string | undefined;
    for (const sheet of Array.from(document.styleSheets)) {
        for (const rule of Array.from(sheet.cssRules)) {
            if (!isStyleRule(rule) || !rule.selectorText.includes("MuiInputBase-inputSizeSmall")) continue;
            const declared = rule.style.getPropertyValue("padding-top");
            if (declared !== "" && input.matches(rule.selectorText)) paddingTop = declared;
        }
    }
    return paddingTop;
}
