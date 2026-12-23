<script lang="ts">
  import { estaSilenciado, sfx, silenciar } from '../lib/sonido';

  let silencio = $state(estaSilenciado());

  function alternar() {
    silencio = !silencio;
    silenciar(silencio);
    sfx.tap();
  }
</script>

<header>
  <div>
    <h1>
      <svg class="mk" viewBox="0 0 80 82" aria-hidden="true">
        <g transform="translate(-10 -9)">
          <path class="a" d="M20 24H80a10 10 0 0 1 0 20H20a10 10 0 0 1 0-20ZM22 24.5 18 9 38 24.5Z" />
          <path class="b" d="M20 56H80a10 10 0 0 1 0 20H20a10 10 0 0 1 0-20ZM78 75.5 82 91 62 75.5Z" />
        </g>
      </svg>
      <span>Misma<br />palabra</span>
    </h1>
    <p class="sub">De 2 a 4 jugadores escriben una palabra a la vez. Ganan cuando todos escriben la misma.</p>
  </div>
  <button
    class="icon-btn"
    onclick={alternar}
    aria-label={silencio ? 'Activar sonido' : 'Silenciar'}
    title={silencio ? 'Activar sonido' : 'Silenciar'}
  >
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M11 5 6 9H3v6h3l5 4z" />
      {#if silencio}
        <path d="m16 9 5 6" /><path d="m21 9-5 6" />
      {:else}
        <path d="M15.5 8.5a5 5 0 0 1 0 7" /><path d="M18.5 5.5a9 9 0 0 1 0 13" />
      {/if}
    </svg>
  </button>
</header>

<style>
  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 28px;
  }
  h1 {
    display: flex;
    align-items: center;
    gap: 0.34em;
    margin: 0 0 14px;
    font-size: clamp(2rem, 10vw, 3rem);
    line-height: 0.9;
    font-weight: 900;
    font-stretch: 115%;
    letter-spacing: -0.04em;
  }
  .mk {
    flex: none;
    width: 1.55em;
    height: 1.59em;
  }
  .mk .a {
    fill: var(--accent);
  }
  .mk .b {
    fill: var(--ink);
  }
  .sub {
    color: var(--muted);
    max-width: 34ch;
  }
</style>
