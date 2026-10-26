import { ruleFor } from "../../utils/menuRules";

/** A category as the owner reads it; one the web does not know shows as the server spelled it. */
export function categoryLabel(category: string, translate: (key: string) => string): string {
    const { labelKey } = ruleFor(category);
    return labelKey === null ? category : translate(labelKey);
}
