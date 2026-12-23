<script module lang="ts">
  // Suena una sola nota a la vez: al empezar otra, la anterior se detiene
  let detenerActual: (() => void) | null = null;
</script>

<script lang="ts">
  import { onDestroy } from 'svelte';
  import { minutos } from '../lib/texto';
  import { bajarAudio } from '../lib/voz';

  let { code, id, dur, token }: { code: string; id: string; dur: number; token: string | null } = $props();

  let url: string | null = null;
  let audio: HTMLAudioElement | null = null;
  let cargando = false;
  let sonando = $state(false);
  let tiempo = $state(0);
  let error = $state(false);

  function detener() {
    audio?.pause();
    if (audio) audio.currentTime = 0;
    sonando = false;
    tiempo = 0;
  }

  function tomarTurno() {
    if (detenerActual !== detener) detenerActual?.();
    detenerActual = detener;
  }

  async function alternar() {
    if (audio) {
      if (sonando) audio.pause();
      else {
        tomarTurno();
        audio.play().catch(detener);
      }
      return;
    }
    if (cargando || !token) return;
    cargando = true;
    tomarTurno();
    try {
      url = await bajarAudio(code, token, id);
    } catch {
      error = true;
      return;
    } finally {
      cargando = false;
    }
    if (detenerActual !== detener) return; // empezó otra nota mientras cargaba
    const a = (audio = new Audio(url));
    a.ontimeupdate = () => (tiempo = a.currentTime);
    a.onplay = () => (sonando = true);
    a.onpause = () => (sonando = false);
    a.onended = detener;
    a.play().catch(detener);
  }

  onDestroy(() => {
    if (detenerActual === detener) detenerActual = null;
    audio?.pause();
    if (url) URL.revokeObjectURL(url);
  });
</script>

<button
  class={['vn', { playing: sonando }]}
  onclick={alternar}
  disabled={error}
  style:--p={Math.min(1, tiempo / dur)}
  aria-label={error
    ? 'Este audio ya no está disponible'
    : sonando
      ? 'Pausar nota de voz'
      : `Escuchar nota de voz de ${minutos(dur)}`}
>
  <span class="ic">
    {#if sonando}
      <svg viewBox="0 0 12 12" aria-hidden="true">
        <path d="M2.5 1.5h2.5v9H2.5zM7 1.5h2.5v9H7z" fill="currentColor" />
      </svg>
    {:else}
      <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.5v9l7.5-4.5z" fill="currentColor" /></svg>
    {/if}
  </span>
  <span class="bar"><i></i></span>
  <span class="t">{error ? 'no disponible' : minutos(tiempo || dur)}</span>
</button>

<style>
  .vn {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    vertical-align: middle;
    width: min(240px, 100%);
    padding: 5px 12px 5px 5px;
    margin: 2px 0;
    font: inherit;
    color: var(--ink);
    background: var(--field);
    cursor: pointer;
    border: 1.5px solid var(--ink);
    border-radius: 999px;
  }
  .vn:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .ic {
    flex: none;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--ink);
    color: var(--paper);
    display: grid;
    place-items: center;
  }
  .ic svg {
    width: 12px;
    height: 12px;
  }
  .bar {
    flex: 1;
    height: 4px;
    border-radius: 2px;
    background: var(--line);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--accent);
    transform-origin: left;
    transform: scaleX(var(--p, 0));
  }
  .t {
    font-size: 0.82rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
</style>
