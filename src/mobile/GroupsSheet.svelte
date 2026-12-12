<script lang="ts">
  /** Alle Gruppen und die automatischen Gruppen; Tippen wechselt, Plus legt eine Gruppe an. */
  import { SMART_VIEWS } from '../domain/smartViews';
  import { formatNumber, t } from '../i18n';
  import { groupMenu } from '../newtab/menus';
  import { SMART_META } from '../newtab/smartMeta';
  import { app } from '../newtab/state.svelte';
  import { longpress } from './longPress';
  import Row from './Row.svelte';
  import Sheet from './Sheet.svelte';
  import { mobile } from './ui.svelte';

  function pickGroup(id: string): void {
    app.selectGroup(id);
    mobile.closeSheet();
  }

  function pickSmart(smart: (typeof SMART_VIEWS)[number]): void {
    app.selectSmart(smart);
    mobile.closeSheet();
  }

  function addGroup(): void {
    mobile.closeSheet();
    app.dialog = { kind: 'group', groupId: null };
  }
</script>

<Sheet title={t('sectionGroups')} onclose={() => mobile.closeSheet()}>
  {#snippet action()}
    <button type="button" class="add" aria-label={t('newGroup')} title={t('newGroup')} onclick={addGroup}><i class="fa-solid fa-plus" aria-hidden="true"></i></button>
  {/snippet}
  {#each app.groups as group (group.id)}
    <div use:longpress={{ onlong: () => mobile.openSheet({ kind: 'actions', title: `${group.icon} ${group.name}`, items: groupMenu(group) }) }}>
      <Row
        emoji={group.icon}
        label={group.name}
        value={formatNumber(app.counts.get(group.id) ?? 0)}
        active={app.view.kind === 'group' && app.currentGroup?.id === group.id}
        onclick={() => pickGroup(group.id)}
      />
    </div>
  {/each}
  <h4>{t('sectionSmart')}</h4>
  {#each SMART_VIEWS as smart (smart)}
    <Row
      icon={SMART_META[smart].icon}
      label={SMART_META[smart].label()}
      value={formatNumber(app.smartCounts[smart])}
      active={app.view.kind === 'smart' && app.view.smart === smart}
      onclick={() => pickSmart(smart)}
    />
  {/each}
</Sheet>

<style>
  .add {
    width: 40px;
    height: 36px;
    border: 1px solid var(--line);
    border-radius: var(--radius-s);
    background: var(--surface);
    color: var(--text);
  }

  h4 {
    margin: 14px 10px 4px;
    color: var(--text-faint);
    font-size: var(--fs-small);
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
</style>
