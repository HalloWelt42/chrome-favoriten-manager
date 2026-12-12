<script lang="ts">
  /**
   * Aufräumen: Vorschläge als Karten mit den echten Zahlen. Jede Aktion zeigt vorher, was sich
   * ändert, und legt einen Sicherungsstand an; Löschen geht nur über den Papierkorb.
   */
  import * as commands from '../../app/commands';
  import { ipOrigins, longNames, missingIcons, neverOpened } from '../../domain/cleanup';
  import { favoriteName, findDuplicates } from '../../domain/views';
  import { formatNumber, t } from '../../i18n';
  import Button from '../../ui/Button.svelte';
  import FavIcon from '../../ui/FavIcon.svelte';
  import { toasts } from '../../ui/toasts.svelte';
  import { app } from '../state.svelte';

  const EXAMPLES = 3;

  const lib = $derived(app.library!);
  const summary = $derived(app.cleanup!);
  const total = $derived(lib.favorites.length);
  const percent = (n: number): string => formatNumber(total ? Math.round((n / total) * 100) : 0);
  const duplicateExamples = $derived(summary.duplicates > 0 ? findDuplicates(lib).slice(0, EXAMPLES) : []);
  const origins = $derived(summary.ipFavorites > 0 ? ipOrigins(lib).slice(0, 4) : []);
  const longExamples = $derived(summary.longNames > 0 ? longNames(lib).slice(0, EXAMPLES) : []);
  const splitGroup = $derived(summary.split ? app.groups.find((g) => g.id === summary.split!.groupId) : undefined);

  function shortUrl(url: string): string {
    return url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  }

  function archiveNever(): void {
    const favs = neverOpened(lib);
    const perGroup = new Map<string, number>();
    for (const f of favs) perGroup.set(f.groupId, (perGroup.get(f.groupId) ?? 0) + 1);
    const lines = app.groups
      .filter((g) => perGroup.has(g.id))
      .map((g) => `${g.icon} ${g.name}: ${formatNumber(perGroup.get(g.id)!)}`)
      .join('\n');
    app.confirm({
      title: t('cleanupNeverConfirmTitle'),
      message: t('cleanupNeverConfirm', formatNumber(favs.length), lines),
      confirmLabel: t('actionArchive'),
      danger: false,
      onConfirm: async () => {
        const ids = favs.map((f) => f.id);
        await app.run(() => commands.archiveMany(ids), t('toastArchived', formatNumber(ids.length)));
      }
    });
  }

  function searchIcons(): void {
    const favs = missingIcons(lib);
    app.autoIcons.enqueue(favs, true);
    toasts.show(t('toastIconSearchMany', formatNumber(favs.length)), 'info');
  }
</script>

<section class="cleanup" aria-label={t('cleanup')}>
  <h1>{t('cleanup')} <small>{t('cleanupIntro', formatNumber(total))}</small></h1>

  {#if summary.open === 0}
    <p class="nothing"><i class="fa-regular fa-circle-check" aria-hidden="true"></i> {t('cleanupNothing')}</p>
  {/if}

  <div class="cards">
    {#if summary.duplicates > 0}
      <article class="card">
        <div class="head"><span class="symbol"><i class="fa-regular fa-clone" aria-hidden="true"></i></span><b>{t('cleanupDuplicates')}</b><span class="big">{formatNumber(summary.duplicates)}</span></div>
        <p>{t('cleanupDuplicatesText')}</p>
        <div class="chips">
          {#each duplicateExamples as set (set.key)}
            <span class="chip"><b>{set.favorites.length}×</b>{shortUrl(set.favorites[0]!.url)}</span>
          {/each}
        </div>
        <div class="actions">
          <Button variant="primary" onclick={() => (app.dialog = { kind: 'duplicates' })}>{t('cleanupDuplicatesAction')}</Button>
          <Button onclick={() => app.selectLibrary('duplicate')}>{t('cleanupView')}</Button>
        </div>
      </article>
    {/if}

    {#if summary.never > 0}
      <article class="card">
        <div class="head"><span class="symbol"><i class="fa-solid fa-moon" aria-hidden="true"></i></span><b>{t('cleanupNever')}</b><span class="big">{formatNumber(summary.never)}</span></div>
        <p>{t('cleanupNeverText', percent(summary.never))}</p>
        <div class="chips">
          <span class="chip"><b>{formatNumber(app.smartCounts.recent)}</b>{t('smartRecent')}</span>
          <span class="chip"><b>{formatNumber(total - summary.never)}</b>{t('cleanupNeverUsed')}</span>
        </div>
        <div class="actions">
          <Button variant="primary" onclick={archiveNever}>{t('cleanupNeverAction')}</Button>
          <Button onclick={() => app.selectLibrary('never')}>{t('cleanupView')}</Button>
        </div>
      </article>
    {/if}

    {#if summary.icons > 0}
      <article class="card">
        <div class="head"><span class="symbol"><i class="fa-regular fa-image" aria-hidden="true"></i></span><b>{t('cleanupIcons')}</b><span class="big">{formatNumber(summary.icons)}</span></div>
        <p>{app.siteAccess ? t('cleanupIconsText') : t('cleanupIconsNeedAccess')}</p>
        <div class="chips"><span class="chip"><b>{formatNumber(total - summary.icons)}</b>{t('cleanupIconsWithIcon')}</span></div>
        <div class="actions">
          <Button variant="primary" busy={app.autoIconPending > 0} onclick={searchIcons}>{t('cleanupIconsAction')}</Button>
          <Button onclick={() => app.selectLibrary('noIcon')}>{t('cleanupView')}</Button>
        </div>
      </article>
    {/if}

    {#if summary.ipFavorites > 0}
      <article class="card wide">
        <div class="head"><span class="symbol"><i class="fa-solid fa-house-signal" aria-hidden="true"></i></span><b>{t('cleanupHome')}</b><span class="big">{formatNumber(summary.ipFavorites)}</span></div>
        <p>{t('cleanupHomeText', formatNumber(summary.ipFavorites))}</p>
        <div class="pairs">
          {#each origins as use (use.origin)}
            <span class="thumb"><FavIcon iconRef={use.favorites[0]!.icon.ref} name={favoriteName(use.favorites[0]!)} seed={use.origin} /></span>
            <span class="mono">{shortUrl(use.origin)}</span>
            <span class="faint">{t('splitFavorites', formatNumber(use.favorites.length))}</span>
          {/each}
        </div>
        <div class="actions">
          <Button variant="primary" onclick={() => (app.dialog = { kind: 'moveOrigins' })}>{t('cleanupHomeAction')}</Button>
          <Button onclick={() => app.selectLibrary('home')}>{t('cleanupView')}</Button>
        </div>
      </article>
    {/if}

    {#if summary.longNames > 0}
      <article class="card">
        <div class="head"><span class="symbol"><i class="fa-solid fa-text-width" aria-hidden="true"></i></span><b>{t('cleanupLong')}</b><span class="big">{formatNumber(summary.longNames)}</span></div>
        <p>{t('cleanupLongText')}</p>
        <div class="pairs names">
          {#each longExamples as change (change.favorite.id)}
            <span class="faint ellipsis" title={favoriteName(change.favorite)}>{favoriteName(change.favorite)}</span>
            <i class="fa-solid fa-arrow-right faint" aria-hidden="true"></i>
            <b class="ellipsis">{change.name}</b>
          {/each}
        </div>
        <div class="actions">
          <Button variant="primary" onclick={() => (app.dialog = { kind: 'shortNames' })}>{t('cleanupLongAction')}</Button>
        </div>
      </article>
    {/if}

    {#if summary.split && splitGroup}
      <article class="card wide">
        <div class="head"><span class="symbol"><i class="fa-solid fa-box-open" aria-hidden="true"></i></span><b>{t('cleanupSplit')}</b><span class="big">{formatNumber(summary.split.count)}</span></div>
        <p>{t('cleanupSplitText', `${splitGroup.icon} ${splitGroup.name}`, percent(summary.split.count))}</p>
        <div class="chips">
          {#each summary.split.suggestions.slice(0, 6) as part (part.site)}
            <span class="chip"><b>{formatNumber(part.favorites.length)}</b>{part.site}</span>
          {/each}
        </div>
        <div class="actions">
          <Button variant="primary" onclick={() => (app.dialog = { kind: 'split', groupId: splitGroup.id })}>{t('cleanupSplitAction')}</Button>
          <Button onclick={() => app.selectGroup(splitGroup.id)}>{t('cleanupView')}</Button>
        </div>
      </article>
    {/if}
  </div>
</section>

<style>
  .cleanup {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 6px 0 24px;
    display: grid;
    align-content: start;
    gap: 16px;
  }

  h1 {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px 14px;
    font-size: var(--fs-title);
  }

  h1 small {
    font-size: var(--fs-base);
    font-weight: 500;
    color: var(--text-muted);
  }

  .nothing {
    margin: 0;
    padding: 18px;
    border-radius: var(--radius-m);
    background: var(--surface-raised);
    backdrop-filter: var(--glass);
    color: var(--text-muted);
  }

  .nothing i {
    color: var(--success);
    margin-right: 6px;
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(18em, 100%), 1fr));
    grid-auto-flow: dense;
    gap: 12px;
  }

  .card {
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr) auto;
    gap: 10px;
    padding: 14px 16px;
    border-radius: var(--radius-m);
    background: var(--surface-raised);
    backdrop-filter: var(--glass);
    border: 1px solid var(--line);
    min-width: 0;
  }

  .card.wide {
    grid-column: span 2;
  }

  @media (max-width: 1200px) {
    .card.wide {
      grid-column: auto;
    }
  }

  .head {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
  }

  .head b {
    font-size: var(--fs-large);
  }

  .symbol {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 9px;
    background: var(--surface-hover);
    color: var(--text-muted);
  }

  .big {
    font-size: calc(var(--fs-title) + 4px);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  p {
    margin: 0;
    color: var(--text-muted);
    font-size: var(--fs-small);
    line-height: 1.4;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    align-content: start;
    gap: 6px;
  }

  .chip {
    display: inline-flex;
    gap: 6px;
    max-width: 100%;
    padding: 5px 9px;
    border-radius: 6px;
    background: var(--surface-hover);
    color: var(--text-muted);
    font-size: var(--fs-small);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chip b {
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }

  .pairs {
    display: grid;
    grid-template-columns: 24px minmax(0, 1fr) auto;
    align-items: center;
    align-content: start;
    gap: 6px 10px;
    font-size: var(--fs-small);
  }

  .pairs.names {
    grid-template-columns: minmax(0, 1.4fr) 16px minmax(0, 1fr);
  }

  .thumb {
    display: flex;
    width: 22px;
    height: 22px;
    --fav-icon-size: 22px;
  }

  .mono {
    font-family: ui-monospace, Menlo, monospace;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .faint {
    color: var(--text-faint);
  }

  .ellipsis {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
