/**
 * Neue Fassung der Webseite erkennen (HELF-487, Hausregel wie in den Appkern-Apps): Der Server liefert nach dem
 * Ausrollen eine andere index.html mit anderem Hauptskript. Kurz nach dem Start wird sofort neu geladen; danach bietet
 * ein Band das Neuladen an und lädt beim nächsten Wechsel zurück in die App von selbst, nie mitten in der Arbeit.
 */

/** So lange nach dem Start gilt ein Neuladen noch als Teil des Starts. */
const START_MS = 10_000;
/** So oft fragt die Seite nach einer neuen Fassung, solange sie sichtbar ist. */
const CHECK_MS = 5 * 60_000;

class Fassung {
  /** Eine neue Fassung liegt bereit. */
  neu = $state(false);
  private started = 0;

  start(): void {
    if (this.started) return;
    this.started = Date.now();
    const current = scriptOf(document);
    if (!current) return;
    const check = async (): Promise<void> => {
      const latest = await fetch('/', { cache: 'no-store', credentials: 'omit' })
        .then((r) => (r.ok ? r.text() : ''))
        .then((html) => scriptOf(new DOMParser().parseFromString(html, 'text/html')))
        .catch(() => null);
      if (!latest || latest === current) return;
      if (Date.now() - this.started < START_MS) location.reload();
      else this.neu = true;
    };
    void check();
    setInterval(() => document.visibilityState === 'visible' && void check(), CHECK_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      // Zurück in die App: eine bereitliegende Fassung jetzt laden, sonst nachsehen.
      if (this.neu) location.reload();
      else void check();
    });
  }

  reload(): void {
    location.reload();
  }
}

/** Das Hauptskript der Seite: ändert sich mit jedem Bau. */
function scriptOf(doc: Document): string | null {
  return doc.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src') ?? null;
}

export const fassung = new Fassung();
