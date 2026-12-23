<script lang="ts">
  import { untrack } from 'svelte';
  import type { SalaCliente } from '../lib/sala.svelte';
  import { sfx } from '../lib/sonido';
  import { copiar } from '../lib/texto';
  import Aviso from './Aviso.svelte';
  import Cuenta from './Cuenta.svelte';
  import Entrada from './Entrada.svelte';
  import Escribir from './Escribir.svelte';
  import Historial from './Historial.svelte';
  import Invitar from './Invitar.svelte';
  import Jugadores from './Jugadores.svelte';
  import Resultado from './Resultado.svelte';
  import Victoria from './Victoria.svelte';

  let { sala }: { sala: SalaCliente } = $props();

  const enlace = $derived(`${location.origin}/s/${sala.code}`);
  const e = $derived(sala.estado);
  const yo = $derived(e?.me ?? null);
  const juego = $derived(yo?.role === 'player');
  const anfitrion = $derived(!!yo && e?.host === yo.id);
  const conectados = $derived(e ? e.players.filter((p) => p.online) : []);
  const alcanza = $derived(conectados.length >= 2);
  const hayLugar = $derived(!!e && conectados.length < e.maxPlayers);
  const ultima = $derived(e?.history.at(-1));

  // (5) «Solo faltás vos»: todos los demás jugadores conectados ya están listos
  const teEsperan = $derived(
    !!e &&
      !!yo &&
      juego &&
      e.phase === 'writing' &&
      alcanza &&
      !yo.ready &&
      conectados.every((p) => p.id === yo.id || p.ready),
  );
  $effect(() => {
    document.title = teEsperan ? '(¡Te esperan!) Misma palabra' : 'Misma palabra';
  });

  // Avisos sueltos de la sala (moderación, límites): se muestran un momento abajo
  let aviso = $state('');
  let visto = untrack(() => sala.error?.n ?? 0);
  $effect(() => {
    const err = sala.error;
    if (!err || err.n <= visto) return;
    visto = err.n;
    if (!['host', 'rate', 'full'].includes(err.code) || !untrack(() => sala.estado?.me)) return;
    aviso = err.msg;
    sfx.error();
    const t = setTimeout(() => (aviso = ''), 4000);
    return () => clearTimeout(t);
  });

  let textoCopiar = $state('Copiar enlace');
  async function copiarEnlace() {
    sfx.tap();
    textoCopiar = (await copiar(enlace)) ? 'Copiado' : 'Copialo de la barra de direcciones';
    setTimeout(() => (textoCopiar = 'Copiar enlace'), 2000);
  }

  function reiniciar() {
    if (confirm('¿Reiniciar la sala? Empieza una partida nueva y salen todos menos vos.')) sala.reiniciar();
  }

  function sacar(id: string) {
    sala.sacar(id);
  }
</script>

{#if sala.red === 'sin-sala'}
  <section class="card">
    <p class="big">Esa sala no existe o ya venció.</p>
    <p class="muted">Las salas se borran solas después de 24 horas sin jugar.</p>
    <a class="btn primary" href="/">Crear una sala nueva</a>
  </section>
{:else if !e || (sala.reanudando && !yo)}
  <section class="card">
    <p class="muted">Conectando con la sala {sala.code}…</p>
  </section>
{:else if !yo}
  <Entrada {sala} estado={e} />
{:else}
  {#if !juego}
    <section class="card specbar">
      <p><b>Estás mirando.</b> <span class="muted">Podés comentar cada intento.</span></p>
      {#if hayLugar && e.phase !== 'countdown'}
        <button class="btn" onclick={() => sala.pasarAJugar() && sfx.tap()}>Unirme a jugar</button>
      {/if}
    </section>
  {/if}

  <Jugadores estado={e} yo={yo.id} soyAnfitrion={anfitrion} onSacar={sacar} />

  {#if !alcanza}
    <Invitar {enlace} code={sala.code} />
  {/if}

  {#if ultima}
    <Resultado {sala} estado={e} ronda={ultima} yo={yo.id} />
  {/if}

  {#if e.phase === 'won'}
    <Victoria
      historial={e.history}
      puedeSeguir={juego}
      onOtra={() => {
        sfx.tap();
        sala.otraPartida();
      }}
    />
  {/if}

  {#if juego && alcanza && e.phase === 'writing'}
    <Escribir {sala} estado={e} {yo} {teEsperan} />
  {/if}

  {#if e.history.length >= 2}
    <Historial historial={e.history} />
  {/if}
{/if}

<p class="foot">
  Sala <b>{sala.code}</b> · <button class="link" onclick={copiarEnlace}>{textoCopiar}</button>
  {#if anfitrion}
    · <button class="link" onclick={reiniciar}>Reiniciar sala</button>
  {/if}
  · <a href="/">Nueva sala</a>
</p>

<Cuenta activa={e?.phase === 'countdown'} restante={e?.countdownLeft ?? 0} />
<Aviso activo={sala.red === 'reconectando'} mensaje={aviso} />

<style>
  .specbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .specbar .btn {
    width: auto;
    margin-top: 0;
    padding: 10px 16px;
    font-size: 0.95rem;
    flex: none;
  }
  .foot {
    margin-top: 28px;
    text-align: center;
    font-size: 0.82rem;
    color: var(--muted);
  }
  .foot b {
    letter-spacing: 0.08em;
    color: var(--ink);
  }
</style>
