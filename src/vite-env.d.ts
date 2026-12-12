/// <reference types="svelte" />
/// <reference types="vite/client" />

declare const __DEV_BUILD__: boolean;
/** Build der Webseite statt der Erweiterung (siehe src/platform). */
declare const __WEB__: boolean;
/** Fassung aus version.json; nur die Webseite braucht sie, die Erweiterung liest ihr Manifest. */
declare const __APP_VERSION__: string;
