<script lang="ts">
  import type { EstadoPublico, JugadorPublico, PersonaPublica } from '../../shared/protocolo';

  let {
    estado,
    yo,
    soyAnfitrion,
    onSacar,
  }: { estado: EstadoPublico; yo: string; soyAnfitrion: boolean; onSacar: (id: string) => void } = $props();

  const vacios = $derived(Math.max(0, 2 - estado.players.length));

  function texto(p: JugadorPublico) {
    if (!p.online) return 'desconectado';
    if (p.ready) return 'listo';
    return estado.phase === 'won' ? '' : 'pensando…';
  }

  function sacar(p: PersonaPublica) {
    if (confirm(`¿Sacar a ${p.name} de la sala?`)) onSacar(p.id);
  }

  const separador = (i: number, n: number) => (i < n - 2 ? ', ' : i === n - 2 ? ' y ' : '');
</script>

<section class="card">
  <p class="eyebrow">Jugadores {estado.players.length}/{estado.maxPlayers}</p>
  <div class="players">
    {#each estado.players as p (p.id)}
      <div class="player">
        <div class="n">
          <span class={['dot', { on: p.online }]}></span>
          <span class="nombre">{p.name}</span>
          {#if p.id === yo}<span class="tag">vos</span>{/if}
          {#if p.id === estado.host}<span class="tag">anfitrión</span>{/if}
          {#if soyAnfitrion && p.id !== yo}
            <button class="x" onclick={() => sacar(p)} aria-label="Sacar a {p.name}" title="Sacar de la sala">
              ×
            </button>
          {/if}
        </div>
        <div class={['s', { ready: p.online && p.ready }]}>{texto(p) || '\u00a0'}</div>
      </div>
    {/each}
    {#each { length: vacios } as _, i (i)}
      <div class="player">
        <div class="n"><span class="dot"></span>—</div>
        <div class="s">esperando…</div>
      </div>
    {/each}
  </div>

  {#if estado.spectators.length}
    <p class="specs">
      Mirando:
      {#each estado.spectators as s, i (s.id)}
        <span class="spec">
          {s.name}{s.id === yo ? ' (vos)' : ''}{#if s.id === estado.host}
            (anfitrión){/if}{#if soyAnfitrion && s.id !== yo}<button
              class="x"
              onclick={() => sacar(s)}
              aria-label="Sacar a {s.name}"
              title="Sacar de la sala"
            >
              ×
            </button>{/if}
        </span>{separador(i, estado.spectators.length)}
      {/each}
    </p>
  {/if}
</section>

<style>
  .players {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
    gap: 14px 18px;
  }
  .player {
    min-width: 0;
  }
  .n {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    font-weight: 800;
    font-size: 1.1rem;
  }
  .nombre {
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #c9c1b2;
  }
  .dot.on {
    background: var(--ok);
  }
  .tag {
    font-size: 0.68rem;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .s {
    font-size: 0.9rem;
    color: var(--muted);
    margin-top: 2px;
    padding-left: 16px;
  }
  .s.ready {
    color: var(--ink);
    font-weight: 700;
  }
  .specs {
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
    font-size: 0.9rem;
    color: var(--muted);
  }
  .x {
    width: 26px;
    height: 26px;
    margin-left: 2px;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 50%;
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-size: 1rem;
    line-height: 1;
    cursor: pointer;
  }
  .x:hover,
  .x:focus-visible {
    color: var(--danger);
    border-color: var(--danger);
  }
</style>
