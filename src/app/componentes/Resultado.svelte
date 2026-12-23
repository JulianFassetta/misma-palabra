<script lang="ts">
  import { normalizar } from '../../shared/juego';
  import type { EstadoPublico, PalabraRevelada, PersonaPublica, Ronda } from '../../shared/protocolo';
  import type { SalaCliente } from '../lib/sala.svelte';
  import { sfx } from '../lib/sonido';
  import { lista } from '../lib/texto';
  import Comentarios from './Comentarios.svelte';

  let { sala, estado, ronda, yo }: { sala: SalaCliente; estado: EstadoPublico; ronda: Ronda; yo: string } =
    $props();

  const cuentas = $derived.by(() => {
    const c = new Map<string, number>();
    for (const w of ronda.words) c.set(normalizar(w.word), (c.get(normalizar(w.word)) ?? 0) + 1);
    return c;
  });
  const mejor = $derived(Math.max(...cuentas.values()));
  const signo = $derived(ronda.match ? (ronda.agreed ? '≈' : '=') : '≠');
  const nota = $derived(
    ronda.agreed
      ? 'Cuenta como ganada: se pusieron de acuerdo.'
      : !ronda.match && mejor > 1
        ? `Casi: coincidieron ${mejor} de ${ronda.words.length}.`
        : '',
  );

  // "Para mí es lo mismo"
  const ag = $derived(estado.agree);
  const nombre = (p: PersonaPublica) => (p.id === yo ? 'vos' : p.name);
  const mensajeAcuerdo = $derived.by(() => {
    if (!ag) return '';
    if (!ag.yes.length)
      return '¿Escribieron lo mismo de otra forma? Si todos lo confirman, cuenta como ganada.';
    const faltan = ag.missing.map(nombre);
    const falta = !faltan.length
      ? ''
      : faltan.length > 1
        ? ` Falta que confirmen ${lista(faltan)}.`
        : ag.missing[0]!.id === yo
          ? ' Falta que confirmes vos.'
          : ` Falta que confirme ${faltan[0]}.`;
    const dicen =
      ag.yes.length === 1 && ag.voted
        ? 'Dijiste que es lo mismo.'
        : `${lista(ag.yes.map(nombre))} ${ag.yes.length > 1 ? 'dicen' : 'dice'} que es lo mismo.`;
    return dicen + falta;
  });

  function votar() {
    sfx.tap();
    sala.votar();
  }
</script>

{#snippet ficha(w: PalabraRevelada, i: number)}
  <div
    class={['tile', { pair: !ronda.match && (cuentas.get(normalizar(w.word)) ?? 0) > 1 }]}
    style:animation-delay="{i * 0.13}s"
  >
    <div class="w">{w.word}</div>
    <div class="who">{w.name}</div>
  </div>
{/snippet}

<section class="card">
  <p class="eyebrow">Ronda {ronda.round}</p>
  <!-- Las fichas se vuelven a girar solo con una ronda nueva o cuando se ponen de acuerdo -->
  {#key `${ronda.round}${ronda.match ? '=' : ''}`}
    <div class={['reveal', { multi: ronda.words.length !== 2, match: ronda.match }]}>
      {#if ronda.words.length === 2}
        {@render ficha(ronda.words[0]!, 0)}
        <span class="sign" aria-label={ronda.match ? 'igual a' : 'distinto de'}>{signo}</span>
        {@render ficha(ronda.words[1]!, 1)}
      {:else}
        {#each ronda.words as w, i (w.id)}{@render ficha(w, i)}{/each}
      {/if}
    </div>
  {/key}
  {#if nota}<p class="note">{nota}</p>{/if}

  {#if ag && (ag.canVote || ag.yes.length)}
    <div class="agree">
      <p>{mensajeAcuerdo}</p>
      {#if ag.canVote}
        <button class="btn ghost" onclick={votar}>
          {ag.voted ? 'Retirar mi voto' : 'Para mí es lo mismo'}
        </button>
      {/if}
    </div>
  {/if}

  <Comentarios {sala} {ronda} />
</section>

<style>
  .reveal {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 10px;
    perspective: 600px;
  }
  .reveal.multi {
    grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  }
  .tile {
    background: var(--ink);
    color: var(--paper);
    border-radius: 10px;
    padding: 22px 10px 14px;
    text-align: center;
    animation: flip 0.5s cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
    transform-origin: 50% 100%;
  }
  .w {
    font-size: 1.75rem;
    font-weight: 900;
    font-stretch: 85%;
    text-transform: uppercase;
    line-height: 1.05;
    overflow-wrap: anywhere;
  }
  .multi .w {
    font-size: 1.45rem;
  }
  .who {
    font-size: 0.78rem;
    opacity: 0.65;
    margin-top: 8px;
  }
  .tile.pair {
    background: var(--accent);
    color: #fff;
  }
  .sign {
    font-size: 1.7rem;
    font-weight: 900;
    color: var(--muted);
  }
  .match .tile {
    background: var(--ok);
    color: #fff;
  }
  .match .sign {
    color: var(--ok);
  }
  .note {
    margin-top: 12px;
    font-weight: 700;
  }
  .agree {
    margin-top: 16px;
    padding-top: 12px;
    border-top: 1px solid var(--line);
  }
  .agree p {
    font-size: 0.92rem;
    color: var(--muted);
  }
  .agree .btn {
    margin-top: 10px;
  }
  @keyframes flip {
    from {
      transform: rotateX(-90deg);
      opacity: 0;
    }
    to {
      transform: none;
      opacity: 1;
    }
  }
</style>
