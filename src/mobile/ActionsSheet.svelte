<script lang="ts">
  /** Auswahl als Blatt (Sortierung, Verschieben nach): dieselben Einträge wie im Kontextmenü. */
  import type { MenuItem } from '../ui/menu.svelte';
  import Row from './Row.svelte';
  import Sheet from './Sheet.svelte';
  import { mobile } from './ui.svelte';

  interface Props {
    title: string;
    items: MenuItem[];
  }

  let { title, items }: Props = $props();

  function choose(item: MenuItem): void {
    if (item.submenu) {
      mobile.openSheet({ kind: 'actions', title: item.label, items: item.submenu });
      return;
    }
    mobile.closeSheet();
    void item.run?.();
  }
</script>

<Sheet {title} onclose={() => mobile.closeSheet()}>
  {#each items as item (item.label)}
    <Row icon={item.icon} label={item.label} danger={item.danger} disabled={item.disabled} title={item.title} chevron={!!item.submenu} onclick={() => choose(item)} />
  {/each}
</Sheet>
