// Pins the web-only `learning` namespace registration: both locale bundles, the `ns` list, identical key
// trees, plural forms and matching {{placeholders}}. A namespace missing from `ns` silently 404s every lookup.
import { describe, it, expect } from "@jest/globals";
import i18n, { resources } from "./index";
import enLearning from "./locales/en/learning.json";
import arLearning from "./locales/ar/learning.json";

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;

function leaves(value: unknown, prefix = ""): Array<[string, string]> {
    if (typeof value === "string") return [[prefix, value]];
    if (typeof value !== "object" || value === null) return [];
    return Object.entries(value).flatMap(([key, child]) => leaves(child, prefix ? `${prefix}.${key}` : key));
}

function baseKeys(value: unknown): string[] {
    return Array.from(new Set(leaves(value).map(([key]) => key.replace(PLURAL_SUFFIX, "")))).sort();
}

function pluralForms(value: unknown): Map<string, Map<string, string>> {
    const forms = new Map<string, Map<string, string>>();
    leaves(value).forEach(([key, text]) => {
        const match = PLURAL_SUFFIX.exec(key);
        if (match === null) return;
        const base = key.replace(PLURAL_SUFFIX, "");
        forms.set(base, (forms.get(base) ?? new Map<string, string>()).set(match[1], text));
    });
    return forms;
}

function placeholders(text: string): string[] {
    return (text.match(/{{\s*\w+\s*}}/g) ?? []).map((p) => p.replace(/\s/g, "")).sort();
}

describe("i18n learning namespace registration", () => {
    it("registers the learning namespace in both resource bundles", () => {
        expect(resources.en.learning).toEqual(enLearning);
        expect(resources.ar.learning).toEqual(arLearning);
    });

    it("includes learning in the list of namespaces i18next loads", () => {
        expect(i18n.options.ns).toContain("learning");
    });

    it("keeps identical key trees in English and Arabic", () => {
        expect(baseKeys(arLearning)).toEqual(baseKeys(enLearning));
    });

    it("keeps the same placeholders in every non-plural English and Arabic string", () => {
        const arabic = new Map(leaves(arLearning));
        leaves(enLearning)
            .filter(([key]) => !PLURAL_SUFFIX.test(key))
            .forEach(([key, english]) => {
                expect([key, placeholders(arabic.get(key) ?? "")]).toEqual([key, placeholders(english)]);
            });
    });

    it("gives every plural key English _one and _other and all six Arabic forms, with compatible placeholders", () => {
        const english = pluralForms(enLearning);
        const arabic = pluralForms(arLearning);
        expect(english.size).toBeGreaterThan(0);
        expect(Array.from(arabic.keys()).sort()).toEqual(Array.from(english.keys()).sort());
        english.forEach((forms, base) => {
            expect([base, Array.from(forms.keys()).sort()]).toEqual([base, ["one", "other"]]);
            const allowed = placeholders(forms.get("other") ?? "");
            const arForms = arabic.get(base) ?? new Map<string, string>();
            expect([base, Array.from(arForms.keys()).sort()]).toEqual([
                base,
                ["few", "many", "one", "other", "two", "zero"],
            ]);
            arForms.forEach((text, form) => {
                expect([base, form, placeholders(text).every((p) => allowed.includes(p))]).toEqual([base, form, true]);
            });
        });
    });

    it("has no empty string in either language", () => {
        [...leaves(enLearning), ...leaves(arLearning)].forEach(([key, text]) => {
            expect([key, text.trim().length > 0]).toEqual([key, true]);
        });
    });
});
