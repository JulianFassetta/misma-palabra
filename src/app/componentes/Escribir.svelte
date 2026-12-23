<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { normalizar } from '../../shared/juego';
  import type { EstadoPublico, Yo } from '../../shared/protocolo';
  import type { SalaCliente } from '../lib/sala.svelte';
  import { sfx } from '../lib/sonido';
  import { lista, TACTIL } from '../lib/texto';

  let {
    sala,
    estado,
    yo,
    teEsperan,
  }: { sala: SalaCliente; estado: EstadoPublico; yo: Yo; teEsperan: boolean } = $props();

  let palabra = $state('');
  let error = $state('');
  let input: HTMLInputElement | undefined = $state();

  const ultima = $derived(estado.history.at(-1));
  const pista = $derived.by(() => {
    if (!ultima || ultima.match) return 'Escribí cualquier palabra.';
    const unicas = [...new Map(ultima.words.map((w) => [normalizar(w.word), w.word])).values()];
    return `Buscá una palabra que conecte ${lista(unicas.map((w) => `«${w}»`))}.`;
  });
  const esperando = $derived(
    estado.players.filter((p) => p.online && p.id !== yo.id && !p.ready).map((p) => p.name),
  );
  const clave = $derived(`${estado.round}:${estado.history.length}`);

  // Ronda nueva: campo vacío y, en escritorio, foco cuando terminan de girar las fichas (0,5 s cada una,
  // 0,13 s de separación). En pantallas táctiles no, para que el teclado no tape el resultado.
  $effect(() => {
    void clave;
    const fichas = untrack(() => ultima?.words.length ?? 0);
    untrack(() => {
      palabra = '';
      error = '';
    });
    if (TACTIL) return;
    const t = setTimeout(enfocar, (fichas ? 500 + (fichas - 1) * 130 : 0) + 150);
    return () => clearTimeout(t);
  });

  /** No le roba el foco a otro campo (un comentario a medio escribir) ni mueve la página. */
  function enfocar() {
    const a = document.activeElement;
    if (a instanceof HTMLInputElement && a !== input) return;
    input?.focus({ preventScroll: true });
  }

  // Errores de la sala sobre la palabra (por ejemplo, una que ya salió)
  let visto = untrack(() => sala.error?.n ?? 0);
  $effect(() => {
    const e = sala.error;
    if (!e || e.n <= visto) return;
    visto = e.n;
    if (e.code === 'word') {
      error = e.msg;
      sfx.error();
    }
  });

  function enviar() {
    const w = palabra.trim();
    if (!w) return input?.focus();
    if (estado.history.some((h) => h.words.some((x) => normalizar(x.word) === normalizar(w)))) {
      error = 'Esa palabra ya salió. Probá con otra.';
      sfx.error();
      return;
    }
    error = '';
    if (sala.listo(w)) sfx.ready();
    else {
      error = 'Sin conexión. Probá de nuevo en un momento.';
      sfx.error();
    }
  }

  async function cambiar() {
    sfx.tap();
    if (!palabra) palabra = yo.word;
    sala.noListo();
    await tick();
    input?.focus();
  }
</script>

<section class="card">
  {#if !yo.ready}
    <p class="eyebrow">Ronda {estado.round}</p>
    {#if teEsperan}
      <p class="waitme"><span class="pulso"></span>Solo faltás vos.</p>
    {/if}
    <label for="palabra">{pista}</label>
    <input
      id="palabra"
      bind:this={input}
      bind:value={palabra}
      maxlength="40"
      placeholder="Tu palabra"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      autocorrect="off"
      enterkeyhint="done"
      onkeydown={(e) => e.key === 'Enter' && enviar()}
    />
    <button class="btn primary" onclick={enviar}>Listo</button>
    <p class="err" role="alert">{error}</p>
  {:else}
    <p class="eyebrow">Tu palabra: {yo.word}</p>
    <p class="big">{esperando.length ? `Esperando a ${lista(esperando)}…` : 'Todos listos.'}</p>
    <button class="btn ghost" onclick={cambiar}>Cambiar palabra</button>
  {/if}
</section>

<style>
  .waitme {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: -2px 0 10px;
    font-weight: 800;
    color: var(--accent);
  }
  .waitme .pulso {
    width: 10px;
    height: 10px;
  }
</style>
