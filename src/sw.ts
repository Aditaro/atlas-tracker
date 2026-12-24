import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  // Atlas pages and API responses are authenticated personal data. Keep only
  // build assets in the precache; never retain rendered pages, RSC payloads or
  // /api responses in Cache Storage where they could outlive a logout.
  runtimeCaching: [],
});

serwist.addEventListeners();
