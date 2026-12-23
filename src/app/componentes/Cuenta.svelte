<script lang="ts">
  import { untrack } from 'svelte';
  import { sfx } from '../lib/sonido';

  let { activa, restante }: { activa: boolean; restante: number } = $props();

  let texto = $state('');
  let paso = $state(0); // cambia en cada número, para repetir la animación

  $effect(() => {
    if (!activa) return;
    // La sala manda cuánto falta; el final se fija una sola vez, al empezar
    const fin = Date.now() + untrack(() => restante);
    let ultimo = '';
    const tic = () => {
      const s = Math.ceil((fin - Date.now()) / 1000);
      const t = s > 0 ? String(s) : '¡Ya!';
      if (t === ultimo) return;
      ultimo = t;
      texto = t;
      paso++;
      if (s > 0) sfx.tick();
    };
    untrack(tic);
    const id = setInterval(tic, 40);
    return () => clearInterval(id);
  });
</script>

{#if activa}
  <div class="overlay" role="status">
    {#key paso}
      <span class={['count', { txt: texto === '¡Ya!' }]}>{texto}</span>
    {/key}
  </div>
{/if}

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--accent);
  }
  .count {
    font-size: 60vmin;
    font-weight: 900;
    font-stretch: 80%;
    line-height: 1;
    color: var(--ink);
    animation: latido 0.9s cubic-bezier(0.2, 0.9, 0.3, 1) both;
  }
  .count.txt {
    font-size: 28vmin;
  }
  @keyframes latido {
    from {
      transform: scale(1.35);
      opacity: 0;
    }
    25% {
      opacity: 1;
    }
    to {
      transform: scale(1);
    }
  }
</style>
