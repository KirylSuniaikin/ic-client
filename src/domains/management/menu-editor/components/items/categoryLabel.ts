import { builtInLabelKey } from "../../utils/menuRules";

/** A category as the owner reads it: a built-in by its label, any other (custom or legacy) as the server spelled it. */
export function categoryLabel(category: string, translate: (key: string) => string): string {
    const labelKey = builtInLabelKey(category);
    return labelKey === null ? category : translate(labelKey);
}
