/** Optionale Erlaubnis, Webseiten nach ihren Icons zu fragen; wo die Plattform sie nicht kennt, nie erteilt. */
import { platform } from '../platform';

export const siteAccessAvailable = platform.siteAccess !== null;

export async function hasSiteAccess(): Promise<boolean> {
  return (await platform.siteAccess?.has()) ?? false;
}

/** Muss direkt aus einem Klick heraus aufgerufen werden. */
export async function requestSiteAccess(): Promise<boolean> {
  return (await platform.siteAccess?.request()) ?? false;
}

export async function revokeSiteAccess(): Promise<void> {
  await platform.siteAccess?.revoke();
}

export function onSiteAccessChange(listener: (granted: boolean) => void): () => void {
  return platform.siteAccess?.onChange(listener) ?? (() => undefined);
}
