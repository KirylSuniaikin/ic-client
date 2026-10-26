import { describe, it, expect } from "@jest/globals";
import {
    ADMIN_CARD_SX,
    ADMIN_HAIRLINE,
    ADMIN_PAGE_BG,
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TABS_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../_shared/components/adminStyles";
import {
    KEETA_CARD_SX,
    KEETA_HAIRLINE,
    KEETA_PAGE_BG,
    KEETA_PILL_BUTTON_SX,
    KEETA_PRIMARY_BUTTON_SX,
    KEETA_TABS_SX,
    KEETA_TEXT,
    KEETA_TEXT_MUTED,
} from "./keetaStyles";

describe("keetaStyles", () => {
    it.each([
        ["KEETA_PAGE_BG", KEETA_PAGE_BG, ADMIN_PAGE_BG],
        ["KEETA_HAIRLINE", KEETA_HAIRLINE, ADMIN_HAIRLINE],
        ["KEETA_TEXT", KEETA_TEXT, ADMIN_TEXT],
        ["KEETA_TEXT_MUTED", KEETA_TEXT_MUTED, ADMIN_TEXT_MUTED],
        ["KEETA_CARD_SX", KEETA_CARD_SX, ADMIN_CARD_SX],
        ["KEETA_PILL_BUTTON_SX", KEETA_PILL_BUTTON_SX, ADMIN_PILL_BUTTON_SX],
        ["KEETA_PRIMARY_BUTTON_SX", KEETA_PRIMARY_BUTTON_SX, ADMIN_PRIMARY_BUTTON_SX],
        ["KEETA_TABS_SX", KEETA_TABS_SX, ADMIN_TABS_SX],
    ])("%s is the very same value as its shared admin twin", (_name, keetaValue, adminValue) => {
        expect(keetaValue).toBe(adminValue);
    });
});
