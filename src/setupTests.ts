// Site media (menu pictures, videos) is served by the media CDN in production (shared/config/media.ts).
// Tests run with the media base set to "this site itself", so the paths they assert stay plain
// (`/menuImages/...`) and no test depends on the CDN address.
process.env.REACT_APP_MEDIA_BASE_URL = '';

export {};
