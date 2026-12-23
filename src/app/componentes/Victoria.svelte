<script lang="ts">
  import type { Ronda } from '../../shared/protocolo';

  let { historial, puedeSeguir, onOtra }: { historial: Ronda[]; puedeSeguir: boolean; onOtra: () => void } =
    $props();

  const mensaje = $derived.by(() => {
    const n = historial.length;
    const enRondas = n === 1 ? 'en la primera ronda' : `en ${n} rondas`;
    return historial.at(-1)?.agreed ? `Se pusieron de acuerdo ${enRondas}.` : `Coincidieron ${enRondas}.`;
  });
</script>

<section class="card">
  <h2>¡Lo lograron!</h2>
  <p class="muted">{mensaje}</p>
  {#if puedeSeguir}
    <button class="btn primary" onclick={onOtra}>Jugar de nuevo</button>
  {/if}
</section>

<style>
  h2 {
    font-size: 2.2rem;
    font-weight: 900;
    font-stretch: 110%;
    letter-spacing: -0.035em;
    line-height: 1;
    margin: 0 0 6px;
  }
</style>
