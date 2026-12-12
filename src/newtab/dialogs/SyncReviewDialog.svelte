<script lang="ts">
  /** Rückfrage im Browser: ein großer Schub von einem anderen Gerät wartet auf Zustimmung. */
  import { t } from '../../i18n';
  import Button from '../../ui/Button.svelte';
  import Dialog from '../../ui/Dialog.svelte';
  import { toasts } from '../../ui/toasts.svelte';
  import ReviewList from '../components/ReviewList.svelte';
  import { reviewSize } from '../../sync/review';
  import { app } from '../state.svelte';
  import { syncView } from '../syncState.svelte';

  // Beim Öffnen festhalten: Die Antwort leert den Zustand, der Dialog schließt danach.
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
  <Dialog title={t('reviewTitle')} icon="fa-solid fa-rotate" width="m" onclose={() => app.closeDialog()}>
    <div class="body">
      <ReviewList {review} />
    </div>

    {#snippet footer()}
      <Button title={t('reviewDiscardHint')} onclick={() => settle('discard')}>{t('reviewDiscard')}</Button>
      <span class="spacer"></span>
      <Button onclick={() => app.closeDialog()}>{t('reviewLater')}</Button>
      <Button variant="primary" icon="fa-solid fa-check" onclick={() => settle('accept')}>{t('reviewAccept')}</Button>
    {/snippet}
  </Dialog>
{/if}

<style>
  .body {
    display: grid;
    gap: 12px;
  }

  .spacer {
    flex: 1;
  }
</style>
