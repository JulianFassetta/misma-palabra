<script lang="ts">
  // (4) «Reconectando…»: aparece si la conexión lleva más de un segundo caída, para no parpadear en cortes cortitos
  let { activo, mensaje = '' }: { activo: boolean; mensaje?: string } = $props();

  let visible = $state(false);

  $effect(() => {
    if (!activo) return;
    const t = setTimeout(() => (visible = true), 1000);
    return () => {
      clearTimeout(t);
      visible = false;
    };
  });
</script>

<div role="status" aria-live="polite">
  {#if visible}
    <span class="pildora">Reconectando…</span>
  {:else if mensaje}
    <span class="pildora abajo">{mensaje}</span>
  {/if}
</div>

<style>
  .pildora {
    position: fixed;
    top: max(12px, env(safe-area-inset-top));
    left: 50%;
    transform: translateX(-50%);
    z-index: 20;
    padding: 8px 16px;
    border-radius: 999px;
    background: var(--ink);
    color: var(--paper);
    font-weight: 700;
    font-size: 0.92rem;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
    max-width: calc(100vw - 32px);
    text-align: center;
  }
  .abajo {
    top: auto;
    bottom: max(16px, env(safe-area-inset-bottom));
  }
</style>
