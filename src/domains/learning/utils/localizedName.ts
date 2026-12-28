/** The Arabic text when the screen is in Arabic and one was written, else the English one. */
export function localizedName(name: string, nameAr: string | null, language: string): string {
    return language.startsWith("ar") && nameAr !== null && nameAr.trim().length > 0 ? nameAr : name;
}
