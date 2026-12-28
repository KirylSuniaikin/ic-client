/**
 * Where the site's own pictures and videos are served from: our media storage behind a CDN, not this
 * repository. A file is replaced there (same name) and the site shows the new one; no deploy needed.
 *
 * REACT_APP_MEDIA_BASE_URL overrides the address, e.g. to test against another bucket. Set to an empty
 * string it means "this site itself": paths stay as they are (`/menuImages/...`), which is what the unit
 * tests run with (src/setupTests.ts).
 */
const DEFAULT_MEDIA_BASE_URL = 'https://media.ic-pizza.com/ic-pizza/site';

function mediaBase(): string {
    const override = process.env.REACT_APP_MEDIA_BASE_URL;
    const base = override !== undefined ? override : DEFAULT_MEDIA_BASE_URL;
    return base.endsWith('/') ? base.slice(0, -1) : base;
}

/** The full address of a site media file, from its path such as `/menuImages/Pepperoni-Pizza.webp`. */
export function mediaUrl(path: string): string {
    return mediaBase() + (path.startsWith('/') ? path : `/${path}`);
}
