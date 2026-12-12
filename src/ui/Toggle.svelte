<script lang="ts">
  interface Props {
    checked: boolean;
    label: string;
    title?: string;
    onchange: (checked: boolean) => void;
  }

  let { checked, label, title, onchange }: Props = $props();
</script>

<label class="toggle" {title}>
  <span class="label">{label}</span>
  <input type="checkbox" role="switch" {checked} onchange={(e) => onchange(e.currentTarget.checked)} />
  <span class="track" aria-hidden="true"><span class="thumb"></span></span>
</label>

<style>
  .toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 10px 0;
    cursor: pointer;
  }

  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .track {
    position: relative;
    flex: none;
    width: 46px;
    height: 26px;
    border-radius: 13px;
    background: var(--line-strong);
    transition: background var(--t-fast);
  }

  .thumb {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
    transition: transform var(--t-fast);
  }

  input:checked + .track {
    background: var(--accent);
  }

  input:checked + .track .thumb {
    transform: translateX(20px);
  }

  /* Fokus über die Fläche der Spur, ohne Rahmen. */
  input:focus-visible:not(:checked) + .track {
    background: var(--text-faint);
  }

  input:focus-visible:checked + .track {
    background: color-mix(in srgb, var(--accent) 75%, var(--text));
  }
</style>
