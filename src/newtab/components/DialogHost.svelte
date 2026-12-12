<script lang="ts">
  import ConfirmDialog from '../dialogs/ConfirmDialog.svelte';
  import FavoriteDialog from '../dialogs/FavoriteDialog.svelte';
  import GroupDialog from '../dialogs/GroupDialog.svelte';
  import InfoDialog from '../dialogs/InfoDialog.svelte';
  import DuplicatesDialog from '../dialogs/DuplicatesDialog.svelte';
  import MoveOriginsDialog from '../dialogs/MoveOriginsDialog.svelte';
  import ShortNamesDialog from '../dialogs/ShortNamesDialog.svelte';
  import SplitGroupDialog from '../dialogs/SplitGroupDialog.svelte';
  import SnapshotsDialog from '../dialogs/SnapshotsDialog.svelte';
  import TrashDialog from '../dialogs/TrashDialog.svelte';
  import SyncSetupDialog from '../dialogs/SyncSetupDialog.svelte';
  import SyncReviewDialog from '../dialogs/SyncReviewDialog.svelte';
  import { app, type Dialog } from '../state.svelte';

  interface Props {
    /** Arten, die der Aufrufer selbst zeigt (das Telefon bearbeitet Favoriten als eigene Seite). */
    exclude?: Dialog['kind'][];
  }

  let { exclude = [] }: Props = $props();
</script>

{#if app.dialog && !exclude.includes(app.dialog.kind)}
  {@const d = app.dialog}
  {#key d}
    {#if d.kind === 'favorite'}
      <FavoriteDialog favoriteId={d.favoriteId} groupId={d.groupId} focusIcons={d.focusIcons} index={d.index} />
    {:else if d.kind === 'group'}
      <GroupDialog groupId={d.groupId} />
    {:else if d.kind === 'confirm'}
      <ConfirmDialog title={d.title} message={d.message} confirmLabel={d.confirmLabel} danger={d.danger} onConfirm={d.onConfirm} />
    {:else if d.kind === 'info'}
      <InfoDialog favoriteId={d.favoriteId} />
    {:else if d.kind === 'trash'}
      <TrashDialog />
    {:else if d.kind === 'snapshots'}
      <SnapshotsDialog />
    {:else if d.kind === 'duplicates'}
      <DuplicatesDialog />
    {:else if d.kind === 'moveOrigins'}
      <MoveOriginsDialog />
    {:else if d.kind === 'shortNames'}
      <ShortNamesDialog />
    {:else if d.kind === 'split'}
      <SplitGroupDialog groupId={d.groupId} />
    {:else if d.kind === 'syncSetup'}
      <SyncSetupDialog />
    {:else if d.kind === 'syncReview'}
      <SyncReviewDialog />
    {/if}
  {/key}
{/if}
