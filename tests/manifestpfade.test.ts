import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../src/icons/net', async (original) => {
  const echt = await original<typeof import('../src/icons/net')>();
  return { ...echt, fetchRemote: vi.fn() };
});

import { fetchRemote } from '../src/icons/net';
import { pageSource } from '../src/icons/sources/pageSource';

const antwort = (ok: boolean, text = '', contentType = 'application/json', finalUrl = '') => ({
  ok, status: ok ? 200 : 401, contentType, finalUrl, exceeded: false, body: new TextEncoder().encode(text)
});

describe('Seite hinter einer Anmeldung', () => {
  afterEach(() => vi.mocked(fetchRemote).mockReset());

  it('liest das Manifest am üblichen Ort, wenn die Seite 401 liefert', async () => {
    const manifest = JSON.stringify({ icons: [{ src: '/icon-frei-512.png', sizes: '512x512', purpose: 'any' }] });
    vi.mocked(fetchRemote).mockImplementation(async ({ url }) =>
      url.endsWith('/site.webmanifest') ? antwort(true, manifest, 'application/manifest+json', url) as never : antwort(false) as never);
    const icons = await pageSource.discover({ pageUrl: 'https://app.test/library', signal: new AbortController().signal } as never);
    expect(icons.map((i) => i.url)).toEqual(['https://app.test/icon-frei-512.png']);
  });
});
