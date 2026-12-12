/** Die Plattform des Builds; der Build legt __WEB__ fest, der ungenutzte Teil fällt heraus. */
import { extensionPlatform } from './extension';
import type { Platform } from './types';
import { webPlatform } from './web';


export const platform: Platform = __WEB__ ? webPlatform : extensionPlatform;
export type { Platform, SiteAccess } from './types';
