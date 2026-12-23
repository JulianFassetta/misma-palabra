<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import { AUDIO, type Ronda } from '../../shared/protocolo';
  import type { SalaCliente } from '../lib/sala.svelte';
  import { sfx } from '../lib/sonido';
  import { minutos } from '../lib/texto';
  import { grabar, subirAudio, type Grabacion } from '../lib/voz';
  import NotaDeVoz from './NotaDeVoz.svelte';

  let { sala, ronda }: { sala: SalaCliente; ronda: Ronda } = $props();

  let texto = $state('');
  let error = $state('');
  let grabacion = $state<Grabacion | null>(null);
  let segundos = $state(0);
  let caja: HTMLDivElement | undefined = $state();

  // Al llegar un comentario, la lista baja hasta el último
  $effect(() => {
    void ronda.comments.length;
    if (caja) caja.scrollTop = caja.scrollHeight;
  });

  let visto = untrack(() => sala.error?.n ?? 0);
  $effect(() => {
    const e = sala.error;
    if (!e || e.n <= visto) return;
    visto = e.n;
    if (e.code === 'comment') error = e.msg;
  });

  function enviar() {
    const t = texto.trim();
    if (!t) return;
    if (!sala.comentar(t)) {
      error = 'Sin conexión. Probá de nuevo en un momento.';
      return;
    }
    texto = '';
    error = '';
    sfx.tap();
  }

  async function empezar() {
    error = '';
    if (grabacion) return;
    let g: Grabacion;
    try {
      g = await grabar();
    } catch (e) {
      error = (e as Error).message;
      sfx.error();
      return;
    }
    grabacion = g;
    segundos = 0;
    sfx.tap();
    const t = setInterval(() => {
      if (grabacion !== g) return clearInterval(t);
      segundos = (Date.now() - g.inicio) / 1000;
      if (segundos >= AUDIO.maxSegundos) void terminar(false);
    }, 200);
  }

  async function terminar(cancelar: boolean) {
    const g = grabacion;
    if (!g) return;
    grabacion = null;
    if (!cancelar) sfx.tap();
    const audio = await g.terminar(cancelar);
    const token = sala.token;
    if (!audio || !token) return;
    const err = await subirAudio(sala.code, token, audio.blob, audio.dur);
    if (err) {
      error = err;
      sfx.error();
    }
  }

  onDestroy(() => void terminar(true));
</script>

{#if ronda.comments.length}
  <div class="comments" bind:this={caja}>
    {#each ronda.comments as c, i (`${ronda.round}:${i}`)}
      <div class="cmt">
        <b>{c.name}</b>{#if c.spec}<span class="tag">mirando</span>{/if}
        {#if c.audio}
          <NotaDeVoz code={sala.code} id={c.audio} dur={c.dur ?? 1} token={sala.token} />
        {:else}
          {c.text}
        {/if}
      </div>
    {/each}
  </div>
{/if}

{#if !grabacion}
  <div class="inline caja">
    <input
      bind:value={texto}
      maxlength="200"
      placeholder="Comentá este intento"
      aria-label="Comentario"
      autocomplete="off"
      enterkeyhint="send"
      onkeydown={(e) => e.key === 'Enter' && enviar()}
    />
    <button class="btn mic" onclick={empezar} title="Grabar audio" aria-label="Grabar audio">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0" /><path
          d="M12 18v3"
        />
      </svg>
    </button>
    <button class="btn" onclick={enviar}>Enviar</button>
  </div>
{:else}
  <div class="inline caja grabando">
    <div class="rt">
      <span class="pulso"></span><span>{minutos(segundos)}</span><span class="muted">Grabando…</span>
    </div>
    <button class="btn ghost" onclick={() => terminar(true)}>Cancelar</button>
    <button class="btn primary" onclick={() => terminar(false)}>Enviar</button>
  </div>
{/if}
<p class="err" role="alert">{error}</p>

<style>
  .comments {
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 240px;
    overflow-y: auto;
  }
  .cmt {
    font-size: 0.95rem;
    overflow-wrap: anywhere;
  }
  .cmt b {
    font-weight: 800;
    margin-right: 6px;
  }
  .tag {
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
    margin-right: 6px;
  }
  .caja {
    margin-top: 14px;
  }
  .mic {
    flex: none;
    width: 46px;
    padding: 0;
    display: grid;
    place-items: center;
    background: transparent;
    color: var(--ink);
  }
  .mic svg {
    width: 20px;
    height: 20px;
  }
  .grabando {
    align-items: center;
  }
  .rt {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
</style>
