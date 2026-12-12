/**
 * Übersetzung. Texte stehen in messages.ts (Deutsch ist die Schlüsselquelle, Englisch muss
 * dieselben Schlüssel haben). Im Betrieb liest chrome.i18n die daraus erzeugten
 * _locales-Dateien; ohne Erweiterungsumgebung (Tests) gilt der deutsche Text.
 */
import { de, en } from './messages';

export type MessageKey = keyof typeof de;

function substitute(text: string, subs: string[]): string {
  return text.replace(/\$(\d)/g, (_, n: string) => subs[Number(n) - 1] ?? '');
}

export function t(key: MessageKey, ...subs: (string | number)[]): string {
  const values = subs.map(String);
  const fromBrowser = typeof chrome !== 'undefined' && chrome.i18n?.getMessage ? chrome.i18n.getMessage(key, values) : '';
  return fromBrowser || substitute(table()[key], values);
}

export function uiLanguage(): string {
  if (typeof chrome !== 'undefined' && chrome.i18n?.getUILanguage) return chrome.i18n.getUILanguage();
  // Webseite: Sprache des Browsers; Tests laufen deutsch.
  return __WEB__ && typeof navigator !== 'undefined' ? navigator.language : 'de';
}

/** Texte ohne Erweiterungsumgebung: Deutsch, sonst Englisch. */
function table(): Record<MessageKey, string> {
  return uiLanguage().toLowerCase().startsWith('de') ? de : en;
}

export function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString(uiLanguage(), { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatNumber(value: number): string {
  return value.toLocaleString(uiLanguage());
}

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/**
 * Größe mit höchstens drei Ziffern vor dem Komma: 0,98 MB, 31,10 MB, 447,0 MB. Ab 1000 die nächste
 * Einheit (nie "1.024 MB"); Bytes ganz.
 */
export function formatBytes(bytes: number): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1000 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 ? 0 : value < 100 ? 2 : 1;
  const text = value.toLocaleString(uiLanguage(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${text} ${BYTE_UNITS[unit]}`;
}
