<script lang="ts">
  import type { Ronda } from '../../shared/protocolo';

  let { historial }: { historial: Ronda[] } = $props();

  const filas = $derived(historial.slice().reverse());
</script>

<section class="card">
  <p class="eyebrow">Historial</p>
  <ul>
    {#each filas as h (h.round)}
      <li class={{ m: h.match }}>
        <span class="r">{h.round}</span>
        <span>{h.words.map((w) => w.word).join(' · ')}</span>
        <span
          class="x"
          aria-label={h.match ? (h.agreed ? 'se pusieron de acuerdo' : 'coincidieron') : 'no coincidieron'}
        >
          {h.match ? (h.agreed ? '≈' : '=') : '≠'}
        </span>
      </li>
    {/each}
  </ul>
</section>

<style>
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    font-variant-numeric: tabular-nums;
  }
  li {
    display: grid;
    grid-template-columns: 2.5ch 1fr 1.5em;
    gap: 8px;
    padding: 9px 0;
    border-top: 1px solid var(--line);
    align-items: baseline;
    overflow-wrap: anywhere;
  }
  li:first-child {
    border-top: 0;
  }
  .r {
    color: var(--muted);
    font-size: 0.85rem;
  }
  .x {
    text-align: right;
    color: var(--muted);
  }
  .m {
    color: var(--ok);
    font-weight: 800;
  }
</style>
