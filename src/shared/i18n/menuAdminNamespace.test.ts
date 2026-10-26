// Pins the web-only `menuAdmin` namespace registration: both locale bundles and the `ns` list. A
// namespace missing from `ns` silently 404s every lookup at runtime. Web-only on purpose: the mobile
// parity test byte-compares only the customer namespaces, so none of these keys belong there.
import { describe, it, expect, afterEach } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";
import i18n, { enI18n, resources } from "./index";
import enMenuAdmin from "./locales/en/menuAdmin.json";
import arMenuAdmin from "./locales/ar/menuAdmin.json";

function keyTree(value: unknown, prefix = ""): string[] {
    if (typeof value !== "object" || value === null) return [prefix];
    return Object.entries(value).flatMap(([key, child]) => keyTree(child, prefix ? `${prefix}.${key}` : key));
}

function placeholders(text: unknown): string[] {
    return typeof text === "string" ? (text.match(/{{\w+}}/g) ?? []).sort() : [];
}

// The strings the namespace ships with. They are matched as a subset because later phases add keys to
// these files; editing or removing one of these strings still fails, which the key-tree and
// placeholder checks below cannot see (a typo in an Arabic label keeps both trees identical).
const SPECIFIED_ENGLISH = {
    sections: {
        availability: "Availability",
        items: "Items",
        extras: "Extras & drizzles",
        ingredients: "Ingredients",
        aggregators: "Aggregators",
    },
    common: {
        save: "Save",
        cancel: "Cancel",
        delete: "Delete",
        archive: "Archive",
        restore: "Restore",
        close: "Close",
        retry: "Retry",
        requestFailed: "Request failed",
        dragHandle: "Move {{name}}: drag, or use the arrow keys",
    },
};
const SPECIFIED_ARABIC = {
    sections: {
        availability: "التوفّر",
        items: "الأصناف",
        extras: "الإضافات ورشّات الصوص",
        ingredients: "المكوّنات",
        aggregators: "منصّات التوصيل",
    },
    common: {
        save: "حفظ",
        cancel: "إلغاء",
        delete: "حذف",
        archive: "أرشفة",
        restore: "استعادة",
        close: "إغلاق",
        retry: "إعادة المحاولة",
        requestFailed: "فشل الطلب",
        dragHandle: "نقل {{name}}: اسحب، أو استخدم مفاتيح الأسهم",
    },
};

describe("i18n menuAdmin namespace registration", () => {
    it("registers the menuAdmin namespace in the English resource bundle", () => {
        expect(resources.en.menuAdmin).toEqual(enMenuAdmin);
    });

    it("registers the menuAdmin namespace in the Arabic resource bundle", () => {
        expect(resources.ar.menuAdmin).toEqual(arMenuAdmin);
    });

    it("includes menuAdmin in the list of namespaces i18next loads", () => {
        expect(i18n.options.ns).toContain("menuAdmin");
    });

    it("ships the English section titles and shared labels word for word", () => {
        expect(enMenuAdmin).toMatchObject(SPECIFIED_ENGLISH);
    });

    it("ships the Arabic section titles and shared labels word for word", () => {
        expect(arMenuAdmin).toMatchObject(SPECIFIED_ARABIC);
    });

    it("keeps identical key trees in English and Arabic", () => {
        expect(keyTree(arMenuAdmin).sort()).toEqual(keyTree(enMenuAdmin).sort());
    });

    it("leaves no empty string in either language", () => {
        expect(keyTree(enMenuAdmin).filter(key => i18n.getResource("en", "menuAdmin", key) === "")).toEqual([]);
        expect(keyTree(arMenuAdmin).filter(key => i18n.getResource("ar", "menuAdmin", key) === "")).toEqual([]);
    });

    it("keeps the same {{placeholders}} in every Arabic string as in its English twin", () => {
        const mismatched = keyTree(enMenuAdmin).filter(
            key => placeholders(i18n.getResource("en", "menuAdmin", key)).join() !== placeholders(i18n.getResource("ar", "menuAdmin", key)).join()
        );

        expect(mismatched).toEqual([]);
    });

    it("resolves a section title in English and in Arabic", () => {
        expect(i18n.t("sections.items", { ns: "menuAdmin", lng: "en" })).toBe("Items");
        expect(i18n.t("sections.items", { ns: "menuAdmin", lng: "ar" })).toBe("الأصناف");
    });

    it("interpolates the item name into the drag handle label", () => {
        expect(i18n.t("common.dragHandle", { ns: "menuAdmin", lng: "en", name: "Pepperoni" })).toBe("Move Pepperoni: drag, or use the arrow keys");
    });

    it("interpolates the item name into the Arabic drag handle label", () => {
        expect(i18n.t("common.dragHandle", { ns: "menuAdmin", lng: "ar", name: "Pepperoni" })).toBe("نقل Pepperoni: اسحب، أو استخدم مفاتيح الأسهم");
    });
});

describe("i18n menuAdmin locale files", () => {
    // Later phases add keys by hand; one canonical layout keeps their diffs to the keys they touch.
    it.each(["en", "ar"])("stores the %s file as 2-space indented JSON that ends in one newline", language => {
        const raw = readFileSync(join(__dirname, "locales", language, "menuAdmin.json"), "utf8");
        const parsed: unknown = JSON.parse(raw);

        expect(raw).toBe(`${JSON.stringify(parsed, null, 2)}\n`);
    });
});

describe("i18n menuAdmin namespace through the English-pinned staff instance", () => {
    afterEach(async () => {
        await i18n.changeLanguage("en");
    });

    it("answers in English from the shared store while the app language is Arabic", async () => {
        await i18n.changeLanguage("ar");

        expect(i18n.t("sections.items", { ns: "menuAdmin" })).toBe("الأصناف");
        expect(enI18n.t("sections.items", { ns: "menuAdmin" })).toBe("Items");
    });
});
