/**
 * Vorübergehende Messung für HELF-488: meldet die echten Maße der Telefonansicht einmal an den eigenen Server
 * (nur Zahlen, im Zugriffsprotokoll als GET /messung lesbar). Wird nach der Auswertung wieder entfernt.
 */
function probe(css: string): number {
  const el = document.createElement('div');
  el.style.cssText = `position:fixed;left:-9999px;top:0;width:1px;visibility:hidden;${css}`;
  document.body.append(el);
  const h = el.getBoundingClientRect().height;
  el.remove();
  return Math.round(h * 10) / 10;
}

function rect(selector: string): string {
  const r = document.querySelector(selector)?.getBoundingClientRect();
  return r ? `${Math.round(r.top)}_${Math.round(r.bottom)}` : '-';
}

function send(anlass: string): void {
  const vv = window.visualViewport;
  const werte: Record<string, string | number | boolean> = {
    anlass,
    app: window.matchMedia('(display-mode: standalone)').matches,
    schirm: `${screen.width}x${screen.height}`,
    inner: window.innerHeight,
    client: document.documentElement.clientHeight,
    vv: vv ? `${Math.round(vv.height)}_${Math.round(vv.offsetTop)}` : '-',
    scroll: Math.round(window.scrollY),
    oben: probe('height:env(safe-area-inset-top)'),
    unten: probe('height:env(safe-area-inset-bottom)'),
    vh: probe('height:100vh'),
    dvh: probe('height:100dvh'),
    svh: probe('height:100svh'),
    lvh: probe('height:100lvh'),
    pct: probe('height:100%'),
    body: rect('body'),
    rahmen: rect('[data-rahmen="app"]'),
    kopf: rect('[data-rahmen="kopf"]'),
    fuss: rect('[data-rahmen="fuss"]'),
    viewport: document.querySelector<HTMLMetaElement>('meta[name="viewport"]')?.content.includes('cover') ? 'cover' : 'ohne'
  };
  const query = new URLSearchParams(Object.entries(werte).map(([k, v]) => [k, String(v)]));
  void fetch(`/messung?${query}`, { cache: 'no-store' }).catch(() => undefined);
}

export function startMessung(): void {
  if (!window.matchMedia('(display-mode: standalone)').matches) return;
  setTimeout(() => send('start'), 800);
  setTimeout(() => send('spaeter'), 4000);
  window.addEventListener('resize', () => send('groesse'));
}
