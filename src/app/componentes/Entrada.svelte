<script lang="ts">
  import { onMount } from 'svelte';
  import type { EstadoPublico, Rol } from '../../shared/protocolo';
  import type { SalaCliente } from '../lib/sala.svelte';
  import { sfx } from '../lib/sonido';
  import { TACTIL } from '../lib/texto';

  let { sala, estado }: { sala: SalaCliente; estado: EstadoPublico } = $props();

  let nombre = $state(localStorage.getItem('mp-nombre') ?? '');
  let input: HTMLInputElement | undefined = $state();

  const conectados = $derived(estado.players.filter((p) => p.online));
  const hayLugar = $derived(conectados.length < estado.maxPlayers);
  // (18) Lugares de jugadores desconectados, para volver desde otro dispositivo
  const libres = $derived(estado.players.filter((p) => !p.online));
  const error = $derived(
    sala.error && ['full', 'seat', 'token'].includes(sala.error.code) ? sala.error.msg : '',
  );

  onMount(() => {
    if (!TACTIL) input?.focus();
  });

  function entrar(role: Rol) {
    const n = nombre.trim();
    if (!n) return input?.focus();
    if (sala.entrar(n, role)) sfx.tap();
    else sfx.error();
  }

  function volver(id: string) {
    if (sala.volverAlLugar(id)) sfx.tap();
  }
</script>

<section class="card">
  {#if sala.salida}
    <p class="salida">{sala.salida}</p>
  {/if}
  <label for="nombre">¿Cómo te llamás?</label>
  <input
    id="nombre"
    bind:this={input}
    bind:value={nombre}
    maxlength="20"
    placeholder="Tu nombre"
    autocomplete="off"
    autocapitalize="words"
    spellcheck="false"
    autocorrect="off"
    enterkeyhint="go"
    onkeydown={(e) => e.key === 'Enter' && entrar(hayLugar ? 'player' : 'spectator')}
  />
  <div class="row">
    <button class="btn primary" disabled={!hayLugar} onclick={() => entrar('player')}>Jugar</button>
    <button class="btn ghost" onclick={() => entrar('spectator')}>Solo mirar</button>
  </div>
  <p class="info">
    {conectados.length} de {estado.maxPlayers} jugando{estado.spectators.length
      ? ` · ${estado.spectators.length} mirando`
      : ''}{hayLugar ? '' : '. La partida está llena, pero podés mirar.'}
  </p>
  <p class="err" role="alert">{error}</p>

  {#if libres.length}
    <div class="volver">
      <p class="eyebrow">¿Ya estabas jugando desde otro lado?</p>
      {#each libres as p (p.id)}
        <button class="btn ghost" onclick={() => volver(p.id)}>¿Sos {p.name}? Volver a tu lugar</button>
      {/each}
    </div>
  {/if}
</section>

<style>
  .salida {
    font-weight: 700;
    margin-bottom: 14px;
    color: var(--danger);
  }
  .volver {
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px solid var(--line);
  }
  .volver .btn {
    margin-top: 8px;
  }
</style>
