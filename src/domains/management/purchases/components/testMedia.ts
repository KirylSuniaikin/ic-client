/** Makes MUI's useMediaQuery report a phone (or desktop) in jsdom, which has no matchMedia. */
export function setPhone(phone: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: (query: string) => ({
            // breakpoints.down("sm") is a max-width query; everything else (up) is false on a phone
            matches: phone ? /max-width/.test(query) : !/max-width/.test(query) ? false : false,
            media: query,
            onchange: null,
            addListener: () => undefined,
            removeListener: () => undefined,
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
            dispatchEvent: () => false,
        }),
    });
}
