<script lang="ts">
  /** Rückfrage am Telefon als ganze Seite: Später, Übernehmen oben, Verwerfen unten. */
  import { t } from '../i18n';
  import { toasts } from '../ui/toasts.svelte';
  import ReviewList from '../newtab/components/ReviewList.svelte';
  import { app } from '../newtab/state.svelte';
  import { syncView } from '../newtab/syncState.svelte';
  import { reviewSize } from '../sync/review';

  // svelte-ignore state_referenced_locally
  const review = syncView.review;

  $effect(() => {
    if (!review) app.closeDialog();
  });

  async function settle(decision: 'accept' | 'discard'): Promise<void> {
    if (!review) return;
    app.closeDialog();
    const result = await syncView.settle(decision);
    if (result === 'done') toasts.show(decision === 'accept' ? t('reviewAccepted', reviewSize(review)) : t('reviewDiscarded'));
  }
</script>

{#if review}
  <div class="page" role="dialog" aria-modal="true" aria-label={t('reviewTitle')}>
    <header>
      <button type="button" class="link" onclick={() => app.closeDialog()}>{t('reviewLater')}</button>
      <b>{t('reviewTitleShort')}</b>
      <button type="button" class="link strong" data-action="review-accept" onclick={() => settle('accept')}>{t('reviewAccept')}</button>
    </header>
    <div class="body">
      <ReviewList {review} />
      <button type="button" class="discard" data-action="review-discard" onclick={() => settle('discard')}>{t('reviewDiscard')}</button>
      <p class="note">{t('reviewDiscardHint')}</p>
    </div>
  </div>
{/if}

<style>
  .page {
    position: fixed;
    inset: 0;
    z-index: 90;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    background: var(--bg-page);
  }

  header {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    padding: max(8px, env(safe-area-inset-top)) 8px 8px;
    border-bottom: 1px solid var(--line);
    background: var(--panel);
  }

  header b {
    font-size: var(--fs-large);
  }

  .link {
    justify-self: start;
    min-height: 44px;
    padding: 0 10px;
    border: none;
    background: none;
    color: var(--accent);
    font: inherit;
  }

  .link.strong {
    justify-self: end;
    min-height: 38px;
    padding: 0 14px;
    border-radius: var(--radius-s);
    background: var(--accent);
    color: var(--accent-contrast);
    font-weight: 700;
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 14px 14px max(24px, env(safe-area-inset-bottom));
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .discard {
    min-height: 46px;
    margin-top: 4px;
    border: none;
    border-radius: var(--radius-s);
    background: var(--surface);
    color: var(--danger);
    font: inherit;
    font-weight: 600;
  }

  .note {
    margin: -4px 0 0;
    color: var(--text-faint);
    font-size: var(--fs-small);
    text-align: center;
  }
</style>
