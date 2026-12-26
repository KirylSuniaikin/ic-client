import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import i18n from "../../../../../shared/i18n";

import { ItemKeetaTimeCard } from "./ItemKeetaTimeCard";
import { useKeetaSellingTime } from "../../hooks/useKeetaSellingTime";
import { MenuNoticeContext } from "../../context/MenuNoticeContext";
import type { MenuNotice } from "../../context/MenuNoticeContext";
import { fetchKeetaItemAvailableTime, setKeetaItemAvailableTime } from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../../keeta/types";
import type { KeetaAvailableTimeTO, KeetaItemAvailableTimeTO } from "../../../keeta/types";
import { makeItemAvailableTime } from "../../../keeta/keetaCatalogFixtures.testutil";
import type { MenuItemGroupTO } from "../../types";
import { makeGroup } from "../../menuEditorFixtures.testutil";
import { clearMatchMedia, stubMatchMedia } from "../../../../../shared/hooks/stubMatchMedia.testutil";
import { smallInputPaddingTop } from "../menuFieldSx.testutil";
import { hintTextOf } from "../menuHint.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockFetch = jest.mocked(fetchKeetaItemAvailableTime);
const mockSet = jest.mocked(setKeetaItemAvailableTime);

const PEPPERONI = makeGroup({ groupId: 10, name: "Pepperoni" });
const WEEKLY: KeetaAvailableTimeTO = { code: 1, values: ["09:00-17:00", "", "", "", "", "", "10:00-12:00"] };
const P = "menu-item-keeta-time";

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

/** The editor reads the selling time and hands it to the card; this stands in for the editor. */
function CardWithSelling({ group, disabled }: { group: MenuItemGroupTO | null; disabled: boolean }): React.JSX.Element {
    const selling = useKeetaSellingTime(group?.groupId ?? null);
    return <ItemKeetaTimeCard group={group} disabled={disabled} selling={selling} />;
}

function renderCard(group: MenuItemGroupTO | null = PEPPERONI, disabled = false) {
    const notify = jest.fn<void, [MenuNotice]>();
    const view = render(
        <MenuNoticeContext.Provider value={notify}>
            <CardWithSelling group={group} disabled={disabled} />
        </MenuNoticeContext.Provider>
    );
    return { notify, ...view };
}

/** Read and opened: the card starts folded to its summary line, so the heading row opens it. */
async function renderReady(stored: Partial<KeetaItemAvailableTimeTO> = {}) {
    mockFetch.mockResolvedValue(makeItemAvailableTime(stored));
    const view = renderCard();
    await screen.findByTestId(`${P}-folded`);
    click(`${P}-toggle`);
    await screen.findByTestId(`${P}-summary`);
    return view;
}

/** Read and left folded, as the owner first sees it. */
async function renderFolded(stored: Partial<KeetaItemAvailableTimeTO> = {}) {
    mockFetch.mockResolvedValue(makeItemAvailableTime(stored));
    const view = renderCard();
    await screen.findByTestId(`${P}-folded`);
    return view;
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

function click(testId: string): void {
    fireEvent.click(screen.getByTestId(testId));
}

function input(testId: string): HTMLInputElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLInputElement)) throw new Error(`${testId} is not an input`);
    return element;
}

function type(testId: string, value: string): void {
    fireEvent.change(input(testId), { target: { value } });
}

function editButton(): HTMLButtonElement {
    const element = screen.getByTestId(`${P}-edit`);
    if (!(element instanceof HTMLButtonElement)) throw new Error("Edit is not a button");
    return element;
}

async function openSheet(): Promise<void> {
    click(`${P}-edit`);
    await screen.findByTestId(`${P}-sheet`);
}

async function expectSheetClosed(): Promise<void> {
    await waitFor(() => expect(screen.queryByTestId(`${P}-sheet`)).toBeNull());
}

beforeEach(() => {
    mockFetch.mockResolvedValue(makeItemAvailableTime());
    mockSet.mockImplementation(async (groupId, availableTime) => makeItemAvailableTime({ groupId, availableTime }));
});

afterEach(() => {
    clearMatchMedia();
});

describe("ItemKeetaTimeCard: reading", () => {
    it("shows Same as working hours when nothing is stored, with the card's hint behind the ⓘ", async () => {
        await renderReady();

        expect(textOf(`${P}-all-day`)).toBe("Same as working hours");
        expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("Keeta selling time");
        expect(screen.queryByText(/When Keeta sells this item\./)).toBeNull();
        fireEvent.mouseOver(within(screen.getByTestId(`${P}-info`)).getByRole("img", { name: "About Keeta selling time" }));
        expect(await screen.findByText(/When Keeta sells this item\./)).toBeTruthy();
        expect(editButton().disabled).toBe(false);
        expect(mockFetch).toHaveBeenCalledWith(10);
    });

    it("lists a weekly time Monday to Sunday, the days with no period as Not sold", async () => {
        await renderReady({ availableTime: WEEKLY });

        const days = within(screen.getByTestId(`${P}-weekly`)).getAllByTestId(/^menu-item-keeta-time-day-/);
        expect(days.map(day => day.textContent)).toEqual([
            "Monday09:00-17:00",
            "TuesdayNot sold",
            "WednesdayNot sold",
            "ThursdayNot sold",
            "FridayNot sold",
            "SaturdayNot sold",
            "Sunday10:00-12:00",
        ]);
        expect(screen.getAllByText("Not sold")).toHaveLength(5);
    });

    it("warns when the sizes have different selling times", async () => {
        await renderReady({ availableTime: WEEKLY, mixed: true });

        expect(textOf(`${P}-mixed`)).toBe(
            "The sizes have different selling times; this shows the first size's. Saving sets every size to the same time."
        );
    });

    it("shows stored date ranges in Bahrain time", async () => {
        await renderReady({
            availableTime: {
                code: 2,
                available: [
                    { startTimestamp: Date.UTC(2026, 9, 23, 5, 44), endTimestamp: Date.UTC(2026, 9, 24, 5, 44) },
                    { startTimestamp: Date.UTC(2026, 10, 1, 9, 0) },
                ],
            },
        });

        const ranges = screen.getByTestId(`${P}-ranges`);
        expect(within(ranges).getByText("Sold only in date ranges:")).toBeTruthy();
        expect(within(ranges).getByText("2026-10-23 08:44 to 2026-10-24 08:44")).toBeTruthy();
        expect(within(ranges).getByText("From 2026-11-01 12:00")).toBeTruthy();
    });

    it("shows a spinner while the time is read", () => {
        mockFetch.mockReturnValue(new Promise(() => undefined));
        renderCard();

        expect(screen.getByTestId(`${P}-loading`)).toBeTruthy();
        expect(editButton().disabled).toBe(true);
    });
});

describe("ItemKeetaTimeCard: folded by default", () => {
    it("opens folded to one line, Same as working hours, with the heading row as its toggle", async () => {
        await renderFolded();

        expect(textOf(`${P}-folded`)).toBe("Same as working hours");
        expect(screen.getByTestId(`${P}-toggle`).getAttribute("aria-expanded")).toBe("false");
        expect(screen.queryByTestId(`${P}-summary`)).toBeNull();
        expect(within(screen.getByRole("heading", { level: 3 })).getByTestId("ExpandMoreRoundedIcon")).toBeTruthy();
    });

    it.each([
        [{ code: 1, values: ["09:00-17:00", "", "", "", "", "", "10:00-12:00"] }, "Custom hours: 2 days"],
        [{ code: 1, values: ["", "", "09:00-17:00", "", "", "", ""] }, "Custom hours: 1 day"],
        [{ code: 2, available: [{ startTimestamp: Date.UTC(2026, 9, 23, 5, 44) }] }, "Custom dates"],
    ] satisfies Array<[KeetaAvailableTimeTO, string]>)("sums up %j as %s", async (availableTime, line) => {
        await renderFolded({ availableTime });

        expect(textOf(`${P}-folded`)).toBe(line);
    });

    it("opens to the full time from the heading row, and folds again", async () => {
        await renderFolded({ availableTime: WEEKLY });

        click(`${P}-toggle`);

        expect(screen.getByTestId(`${P}-toggle`).getAttribute("aria-expanded")).toBe("true");
        expect(screen.getByTestId(`${P}-weekly`)).toBeTruthy();
        expect(screen.queryByTestId(`${P}-folded`)).toBeNull();

        click(`${P}-toggle`);

        expect(textOf(`${P}-folded`)).toBe("Custom hours: 2 days");
    });

    it("offers the pencil on the heading row while folded, named for assistive technology, and it opens the sheet", async () => {
        await renderFolded();

        const pencil = screen.getByRole("button", { name: "Edit Keeta selling time" });
        expect(pencil).toBe(editButton());
        expect(within(pencil).getByTestId("EditOutlinedIcon")).toBeTruthy();
        expect(pencil.parentElement).toBe(screen.getByRole("heading", { level: 3 }).parentElement);
        expect(window.getComputedStyle(pencil).width).toBe("44px");
        expect(window.getComputedStyle(pencil).height).toBe("44px");

        await openSheet();

        expect(screen.getByTestId(`${P}-toggle`).getAttribute("aria-expanded")).toBe("false");
    });

    it("does not open the card when the ⓘ is clicked", async () => {
        await renderFolded();

        fireEvent.click(screen.getByRole("img", { name: "About Keeta selling time" }));

        expect(screen.getByTestId(`${P}-toggle`).getAttribute("aria-expanded")).toBe("false");
    });
});

describe("ItemKeetaTimeCard: no Keeta product", () => {
    it("explains that an item with no Keeta product has no selling time, and offers no Edit", async () => {
        mockFetch.mockResolvedValue(makeItemAvailableTime({ productIds: [] }));
        renderCard();

        expect((await screen.findByTestId(`${P}-no-product`)).textContent).toContain("No Keeta product yet");
        expect(await hintTextOf(`${P}-no-product`)).toContain("so its Keeta selling time cannot be set");
        expect(editButton().disabled).toBe(true);
        expect(screen.queryByTestId(`${P}-summary`)).toBeNull();
    });

    it("shows the hint for a new item and asks nothing", () => {
        renderCard(null);

        expect(screen.getByTestId(`${P}-no-product`)).toBeTruthy();
        expect(editButton().disabled).toBe(true);
        expect(mockFetch).not.toHaveBeenCalled();
    });
});

describe("ItemKeetaTimeCard: a failed read", () => {
    it("says why, and reads again on Retry", async () => {
        mockFetch.mockRejectedValueOnce(new KeetaApiError("Request failed (HTTP 500)", 500));
        renderCard();

        expect((await screen.findByTestId(`${P}-load-error`)).textContent).toContain(
            "Could not read the Keeta selling time: Request failed (HTTP 500)"
        );
        expect(editButton().disabled).toBe(true);

        click(`${P}-retry`);

        expect((await screen.findByTestId(`${P}-folded`)).textContent).toBe("Same as working hours");
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });
});

describe("ItemKeetaTimeCard: saving from the sheet", () => {
    it("saves a weekly time with Tuesday on, closes, shows the answer and notifies", async () => {
        const { notify } = await renderReady();
        await openSheet();

        click(`${P}-mode-weekly`);
        click(`${P}-switch-tue`);
        click(`${P}-save`);

        await expectSheetClosed();
        expect(mockSet).toHaveBeenCalledTimes(1);
        expect(mockSet).toHaveBeenCalledWith(10, { code: 1, values: ["", "12:00-23:59", "", "", "", "", ""] });
        expect(textOf(`${P}-day-tue`)).toBe("Tuesday12:00-23:59");
        expect(notify).toHaveBeenCalledWith({ kind: "saved", name: "Keeta selling time of Pepperoni", warnings: [] });
    });

    // MUI 7.3.4's small-input 1px top padding put the times at the top of the pill.
    it("pads a weekday's start and end times 8.5px from the top", async () => {
        await renderReady();
        await openSheet();

        click(`${P}-mode-weekly`);
        click(`${P}-switch-tue`);

        expect(smallInputPaddingTop(input(`${P}-tue-0-start`))).toBe("8.5px");
        expect(smallInputPaddingTop(input(`${P}-tue-0-end`))).toBe("8.5px");
    });

    it("opens a weekday when its row's label is clicked", async () => {
        await renderReady();
        await openSheet();

        click(`${P}-mode-weekly`);
        fireEvent.click(within(screen.getByTestId(`${P}-switch-tue-row`)).getByText("Tuesday"));

        expect(input(`${P}-switch-tue`).checked).toBe(true);
    });

    it("sends null when All day replaces a weekly time", async () => {
        await renderReady({ availableTime: WEEKLY });
        await openSheet();

        click(`${P}-mode-all`);
        click(`${P}-save`);

        await expectSheetClosed();
        expect(mockSet).toHaveBeenCalledWith(10, null);
        expect(textOf(`${P}-all-day`)).toBe("Same as working hours");
    });

    it("sends nothing and closes when nothing changed", async () => {
        await renderReady({ availableTime: WEEKLY });
        await openSheet();

        click(`${P}-save`);

        await expectSheetClosed();
        expect(mockSet).not.toHaveBeenCalled();
    });

    it.each([
        ["an end before its start", "18:00", "02:00", "Monday: the end must be later than the start. Split a window that passes midnight in two."],
        ["a start that is not a time", "noon", "15:00", "Monday: “noon” is not a time. Use HH:mm, for example 09:00."],
        ["an end equal to its start", "12:00", "12:00", "Monday: the end must be later than the start. Split a window that passes midnight in two."],
        ["an end that is not HH:mm", "11:00", "25:00", "Monday: “25:00” is not a time. Use HH:mm, for example 09:00."],
        ["minutes past 59", "11:60", "15:00", "Monday: “11:60” is not a time. Use HH:mm, for example 09:00."],
    ])("refuses %s with the exact words, sends nothing, and sends once corrected", async (_label, start, end, message) => {
        await renderReady();
        await openSheet();
        click(`${P}-mode-weekly`);
        click(`${P}-switch-mon`);
        type(`${P}-mon-0-start`, start);
        type(`${P}-mon-0-end`, end);

        click(`${P}-save`);

        expect((await screen.findByTestId(`${P}-error`)).textContent).toBe(message);
        expect(mockSet).not.toHaveBeenCalled();
        expect(screen.getByTestId(`${P}-sheet`)).toBeTruthy();

        type(`${P}-mon-0-start`, "11:00");
        type(`${P}-mon-0-end`, "15:00");
        click(`${P}-save`);

        await expectSheetClosed();
        expect(mockSet).toHaveBeenCalledWith(10, { code: 1, values: ["11:00-15:00", "", "", "", "", "", ""] });
    });

    it("sends an end of 24:00 as 23:59", async () => {
        await renderReady();
        await openSheet();
        click(`${P}-mode-weekly`);
        click(`${P}-switch-wed`);
        type(`${P}-wed-0-end`, "24:00");

        click(`${P}-save`);

        await expectSheetClosed();
        expect(mockSet).toHaveBeenCalledWith(10, { code: 1, values: ["", "", "12:00-23:59", "", "", "", ""] });
    });

    it("sorts periods typed out of order and joins them with a comma and a space", async () => {
        await renderReady();
        await openSheet();
        click(`${P}-mode-weekly`);
        click(`${P}-switch-mon`);
        type(`${P}-mon-0-start`, "18:00");
        type(`${P}-mon-0-end`, "22:00");
        click(`${P}-mon-add`);
        type(`${P}-mon-1-start`, "11:00");
        type(`${P}-mon-1-end`, "14:00");

        click(`${P}-save`);

        await expectSheetClosed();
        expect(mockSet).toHaveBeenCalledWith(10, { code: 1, values: ["11:00-14:00, 18:00-22:00", "", "", "", "", "", ""] });
    });

    it.each([
        [422, "Monday has periods that overlap"],
        [422, "A weekly selling time needs at least one day with sale hours; use all day instead"],
        [422, "A weekly selling time has 31 periods; Keeta allows at most 30"],
        [404, "The menu item group 10 was not found"],
        [409, "This item has no Keeta product yet, so it has no Keeta selling time to set"],
    ])("shows a %i refusal verbatim, keeps the sheet and the draft, and sends again on Save", async (status, message) => {
        await renderReady();
        mockSet.mockRejectedValueOnce(new KeetaApiError(message, status));
        await openSheet();
        click(`${P}-mode-weekly`);
        click(`${P}-switch-mon`);

        click(`${P}-save`);

        expect((await screen.findByTestId(`${P}-error`)).textContent).toBe(message);
        expect(input(`${P}-switch-mon`).checked).toBe(true);
        expect(input(`${P}-mon-0-start`).value).toBe("12:00");

        click(`${P}-save`);

        await expectSheetClosed();
        expect(mockSet).toHaveBeenCalledTimes(2);
    });

    it("marks a time that is not one on its own field once Save is pressed, and clears it when corrected", async () => {
        await renderReady();
        await openSheet();
        click(`${P}-mode-weekly`);
        click(`${P}-switch-thu`);
        type(`${P}-thu-0-start`, "1100");
        click(`${P}-thu-add`);
        type(`${P}-thu-1-end`, "25:00");

        expect(input(`${P}-thu-0-start`).getAttribute("aria-invalid")).toBe("false");

        click(`${P}-save`);

        expect((await screen.findByTestId(`${P}-error`)).textContent).toBe("Thursday: “1100” is not a time. Use HH:mm, for example 09:00.");
        expect(input(`${P}-thu-0-start`).getAttribute("aria-invalid")).toBe("true");
        expect(input(`${P}-thu-0-end`).getAttribute("aria-invalid")).toBe("false");
        expect(input(`${P}-thu-1-start`).getAttribute("aria-invalid")).toBe("false");
        expect(input(`${P}-thu-1-end`).getAttribute("aria-invalid")).toBe("true");

        type(`${P}-thu-0-start`, "11:00");

        expect(input(`${P}-thu-0-start`).getAttribute("aria-invalid")).toBe("false");
        expect(input(`${P}-thu-1-end`).getAttribute("aria-invalid")).toBe("true");
    });

    it("leaves both fields unmarked when the period is refused only for its order", async () => {
        await renderReady();
        await openSheet();
        click(`${P}-mode-weekly`);
        click(`${P}-switch-mon`);
        type(`${P}-mon-0-start`, "18:00");
        type(`${P}-mon-0-end`, "02:00");

        click(`${P}-save`);

        await screen.findByTestId(`${P}-error`);
        expect(input(`${P}-mon-0-start`).getAttribute("aria-invalid")).toBe("false");
        expect(input(`${P}-mon-0-end`).getAttribute("aria-invalid")).toBe("false");
    });

    it("names the day the bad time is on, not always Monday", async () => {
        await renderReady();
        await openSheet();
        click(`${P}-mode-weekly`);
        click(`${P}-switch-mon`);
        click(`${P}-switch-thu`);
        type(`${P}-thu-0-start`, "1100");

        click(`${P}-save`);

        expect((await screen.findByTestId(`${P}-error`)).textContent).toBe("Thursday: “1100” is not a time. Use HH:mm, for example 09:00.");
        expect(mockSet).not.toHaveBeenCalled();
    });

    it("leaves a week with no day on to the server, and shows its refusal", async () => {
        const message = "A weekly selling time needs at least one day with sale hours; use all day instead";
        await renderReady();
        mockSet.mockRejectedValueOnce(new KeetaApiError(message, 422));
        await openSheet();
        click(`${P}-mode-weekly`);

        click(`${P}-save`);

        expect((await screen.findByTestId(`${P}-error`)).textContent).toBe(message);
        expect(mockSet).toHaveBeenCalledWith(10, { code: 1, values: ["", "", "", "", "", "", ""] });
        expect(screen.getByTestId(`${P}-sheet`)).toBeTruthy();
    });

    it("sends a day left on with its only period removed as not sold", async () => {
        await renderReady();
        await openSheet();
        click(`${P}-mode-weekly`);
        click(`${P}-switch-mon`);
        click(`${P}-switch-tue`);
        click(`${P}-mon-0-remove`);

        click(`${P}-save`);

        await expectSheetClosed();
        expect(mockSet).toHaveBeenCalledWith(10, { code: 1, values: ["", "12:00-23:59", "", "", "", "", ""] });
    });

    it("sends one request for a double click on Save", async () => {
        const held = deferred<KeetaItemAvailableTimeTO>();
        mockSet.mockReturnValueOnce(held.promise);
        await renderReady();
        await openSheet();
        click(`${P}-mode-all`);
        click(`${P}-mode-weekly`);
        click(`${P}-switch-mon`);

        click(`${P}-save`);
        click(`${P}-save`);
        await act(async () => held.resolve(makeItemAvailableTime({ availableTime: { code: 1, values: ["12:00-23:59", "", "", "", "", "", ""] } })));

        await expectSheetClosed();
        expect(mockSet).toHaveBeenCalledTimes(1);
    });
});

describe("ItemKeetaTimeCard: editing the week", () => {
    it("adds a period after the day's last one and removes the one asked", async () => {
        await renderReady();
        await openSheet();
        click(`${P}-mode-weekly`);
        click(`${P}-switch-mon`);
        type(`${P}-mon-0-start`, "09:00");
        type(`${P}-mon-0-end`, "10:00");

        click(`${P}-mon-add`);
        expect(input(`${P}-mon-1-start`).value).toBe("12:00");
        expect(input(`${P}-mon-1-end`).value).toBe("23:59");

        click(`${P}-mon-0-remove`);
        expect(input(`${P}-mon-0-start`).value).toBe("12:00");
        expect(screen.queryByTestId(`${P}-mon-1-start`)).toBeNull();
    });

    it("opens on All day, with no week shown, when nothing is stored", async () => {
        await renderReady();
        await openSheet();

        expect(screen.getByTestId(`${P}-mode-all`).getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByTestId(`${P}-mode-weekly`).getAttribute("aria-pressed")).toBe("false");
        expect(screen.queryByTestId(`${P}-week`)).toBeNull();
    });

    it("keeps the rules of the weekly hours behind an icon, there only while they apply", async () => {
        await renderReady();
        await openSheet();
        expect(screen.queryByTestId(`${P}-weekly-hint`)).toBeNull();

        click(`${P}-mode-weekly`);

        expect(await hintTextOf(`${P}-weekly-hint`)).toContain("A day with no period is not sold.");
    });

    it("labels each time field with its day", async () => {
        await renderReady();
        await openSheet();
        click(`${P}-mode-weekly`);
        click(`${P}-switch-fri`);

        expect(screen.getByLabelText("Friday, start")).toBe(input(`${P}-fri-0-start`));
        expect(screen.getByLabelText("Friday, end")).toBe(input(`${P}-fri-0-end`));
    });

    it("drops the draft on Cancel, so the next opening starts from the stored time", async () => {
        await renderReady({ availableTime: WEEKLY });
        await openSheet();
        click(`${P}-switch-mon`);
        expect(input(`${P}-switch-mon`).checked).toBe(false);

        click(`${P}-cancel`);
        await expectSheetClosed();
        await openSheet();

        expect(input(`${P}-switch-mon`).checked).toBe(true);
        expect(input(`${P}-mon-0-start`).value).toBe("09:00");
        expect(mockSet).not.toHaveBeenCalled();
    });

    it("shows a stored date range read-only, with no mode chosen until one is", async () => {
        await renderReady({ availableTime: { code: 2, available: [{ startTimestamp: Date.UTC(2026, 10, 1, 9, 0) }] } });
        await openSheet();

        const current = screen.getByTestId(`${P}-ranges-current`);
        expect(within(current).getByText("From 2026-11-01 12:00")).toBeTruthy();
        expect(await hintTextOf(`${P}-ranges-hint`)).toBe(
            "Set outside this screen. Choose Same as working hours or Weekly hours to replace them."
        );
        expect(screen.getByTestId(`${P}-mode-all`).getAttribute("aria-pressed")).toBe("false");
        expect(screen.getByTestId(`${P}-mode-weekly`).getAttribute("aria-pressed")).toBe("false");
    });
});

describe("ItemKeetaTimeCard: locked and phone", () => {
    it("disables Edit while the editor is locked", async () => {
        mockFetch.mockResolvedValue(makeItemAvailableTime());
        renderCard(PEPPERONI, true);

        await screen.findByTestId(`${P}-folded`);
        expect(editButton().disabled).toBe(true);
    });

    it("opens the sheet as a bottom sheet on a phone", async () => {
        stubMatchMedia(true);
        await renderReady();

        await openSheet();

        const sheet = screen.getByTestId(`${P}-sheet`);
        // eslint-disable-next-line testing-library/no-node-access -- only the Dialog or Drawer root class tells the two sheet shapes apart; it has no role or test id
        expect(sheet.closest(".MuiDrawer-root")).toBeTruthy();
        // eslint-disable-next-line testing-library/no-node-access -- only the Dialog or Drawer root class tells the two sheet shapes apart; it has no role or test id
        expect(sheet.closest(".MuiDialog-root")).toBeNull();
    });
});

describe("ItemKeetaTimeCard: long Arabic text", () => {
    afterEach(async () => {
        // Unmount first: a card still mounted would re-render outside act() when the language goes back.
        cleanup();
        await i18n.changeLanguage("en");
    });

    it("wraps a day's Arabic value and a date range inside the card instead of pushing it wider", async () => {
        await i18n.changeLanguage("ar");
        await renderReady({ availableTime: WEEKLY });

        const notSold = within(screen.getByTestId(`${P}-day-tue`)).getByText("غير متاح للبيع");
        expect(window.getComputedStyle(notSold).wordBreak).toBe("break-word");
        expect(window.getComputedStyle(notSold).minWidth).toBe("0");
        expect(window.getComputedStyle(within(screen.getByTestId(`${P}-day-mon`)).getByText("09:00-17:00")).wordBreak).toBe("break-word");
    });

    it("wraps a stored date range line in Arabic", async () => {
        await i18n.changeLanguage("ar");
        await renderReady({ availableTime: { code: 2, available: [{ startTimestamp: Date.UTC(2026, 10, 1, 9, 0) }] } });

        const line = within(screen.getByTestId(`${P}-ranges`)).getByText(/2026-11-01 12:00/);
        expect(window.getComputedStyle(line).wordBreak).toBe("break-word");
        expect(window.getComputedStyle(line).minWidth).toBe("0");
    });

    it("lets a period row and the footer wrap on a phone in Arabic", async () => {
        await i18n.changeLanguage("ar");
        stubMatchMedia(true);
        await renderReady();
        await openSheet();
        click(`${P}-mode-weekly`);
        click(`${P}-switch-mon`);

        // eslint-disable-next-line testing-library/no-node-access -- the period row and the footer are plain layout boxes with no role or test id; their wrapping is what is asserted
        const periodRow = screen.getByTestId(`${P}-mon-0-remove`).parentElement;
        // eslint-disable-next-line testing-library/no-node-access -- see above
        const footer = screen.getByTestId(`${P}-save`).parentElement;
        if (periodRow === null || footer === null) throw new Error("the period row or the footer is missing");
        expect(window.getComputedStyle(periodRow).flexWrap).toBe("wrap");
        expect(window.getComputedStyle(footer).flexWrap).toBe("wrap");
        expect(screen.getByLabelText("الاثنين، البداية")).toBe(input(`${P}-mon-0-start`));
    });
});
