/**
 * Was die Oberfläche vom Ort braucht, an dem sie läuft: Erweiterung im Browser oder Webseite
 * im Sync-Dienst. Alles Browser-Eigene steht hinter dieser Schnittstelle; die übrigen Schichten
 * kennen nur sie.
 */
import type { KeyValueStore } from '../data/keyValue';

/** Erlaubnis, Webseiten nach Icons und Titeln zu fragen. */
export interface SiteAccess {
  has(): Promise<boolean>;
  /** Muss direkt aus einem Klick heraus aufgerufen werden. */
  request(): Promise<boolean>;
  revoke(): Promise<void>;
  onChange(listener: (granted: boolean) => void): () => void;
}

export interface Platform {
  readonly kind: 'extension' | 'web';
  /** Speicher für Bibliothek, Sync-Zustand und Einstellungen des Geräts. */
  readonly kv: KeyValueStore;
  appVersion(): string;
  /** Öffnet eine Adresse in einem neuen Tab (im Hintergrund, wenn möglich). */
  openInNewTab(url: string, active: boolean): void;
  /** Neue Tabs lassen sich im Hintergrund öffnen (auf einer Webseite nicht). */
  readonly backgroundTabs: boolean;
  /** Websuche mit der Suchmaschine des Browsers; null, wo es keine gibt. */
  readonly webSearch: ((text: string) => void) | null;
  /** Icons und Titel von Webseiten holen; null, wo das nicht geht (Webseite: fremde Herkunft). */
  readonly siteAccess: SiteAccess | null;
  /** Zugriff auf die Adresse eines Sync-Servers. */
  readonly syncAccess: { has(url: string): Promise<boolean>; request(url: string): Promise<boolean> };
  /** Fester Sync-Server (Webseite: der Server, der sie ausliefert); null, wo man die Adresse selbst wählt. */
  readonly syncServer: string | null;
  /** Seite "Unterstützen"; null, wo es sie nicht gibt. */
  readonly donate: (() => void) | null;
}
