<script lang="ts">
  import { RE_CODIGO } from '../../shared/protocolo';
  import { sfx } from '../lib/sonido';

  let { codigoInvalido = '' }: { codigoInvalido?: string } = $props();

  let creando = $state(false);
  let error = $state('');
  let codigo = $state('');
  // svelte-ignore state_referenced_locally
  let errorCodigo = $state(codigoInvalido ? `«${codigoInvalido}» no es un código de sala.` : '');

  async function crear() {
    if (creando) return;
    creando = true;
    error = '';
    sfx.tap();
    let msg = 'No se pudo crear la sala. Probá de nuevo.';
    try {
      const r = await fetch('/api/salas', { method: 'POST' });
      const j = (await r.json().catch(() => ({}))) as { code?: string; error?: string };
      if (r.ok && j.code) return location.assign(`/s/${j.code}`);
      if (j.error) msg = j.error;
    } catch {}
    error = msg;
    creando = false;
    sfx.error();
  }

  function entrar(ev: SubmitEvent) {
    ev.preventDefault();
    const c = codigo.trim().toUpperCase();
    if (!RE_CODIGO.test(c)) {
      errorCodigo = 'El código tiene 4 letras, como QWER.';
      sfx.error();
      return;
    }
    location.assign(`/s/${c}`);
  }
</script>

<section class="card">
  <p class="big">Creá una sala y pasá el enlace.</p>
  <p class="muted">Cada sala es una partida aparte. No hace falta cuenta ni instalar nada.</p>
  <button class="btn primary" onclick={crear} disabled={creando}>
    {creando ? 'Creando…' : 'Crear sala'}
  </button>
  <p class="err" role="alert">{error}</p>
</section>

<section class="card">
  <form onsubmit={entrar}>
    <label for="codigo">¿Te pasaron un código?</label>
    <div class="inline">
      <input
        id="codigo"
        class="codigo"
        bind:value={codigo}
        maxlength="4"
        placeholder="ABCD"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        autocorrect="off"
        enterkeyhint="go"
      />
      <button class="btn" type="submit">Entrar</button>
    </div>
    <p class="err" role="alert">{errorCodigo}</p>
  </form>
</section>

<section class="card">
  <p class="eyebrow">Cómo se juega</p>
  <ol>
    <li>Cada jugador escribe una palabra cualquiera, sin ver las de los demás.</li>
    <li>Cuando todos están listos, se revelan juntas.</li>
    <li>Si no coinciden, cada uno busca una palabra que conecte las que salieron.</li>
    <li>Ganan cuando todos escriben la misma. Cuantas menos rondas, mejor.</li>
  </ol>
</section>

<style>
  .codigo {
    text-transform: uppercase;
    letter-spacing: 0.2em;
    font-weight: 800;
  }
  ol {
    margin: 0;
    padding-left: 1.3em;
    display: grid;
    gap: 6px;
  }
</style>
