<script lang="ts">
  /** Doppelte zusammenführen: wählen, welcher Eintrag bleibt; die anderen gehen in den Papierkorb. */
  import { t } from '../../i18n';
  import Button from '../../ui/Button.svelte';
  import Dialog from '../../ui/Dialog.svelte';
  import { app } from '../state.svelte';
  import DuplicatesView from './DuplicatesView.svelte';
</script>

<Dialog title={t('cleanupDuplicates')} icon="fa-regular fa-clone" width="xl" onclose={() => app.closeDialog()}>
  <DuplicatesView />
  {#snippet footer()}
    <Button variant="primary" onclick={() => app.closeDialog()}>{t('close')}</Button>
  {/snippet}
</Dialog>
