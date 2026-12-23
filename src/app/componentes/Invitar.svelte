<script lang="ts">
  import { sfx } from '../lib/sonido';
  import { copiar } from '../lib/texto';

  let { enlace, code }: { enlace: string; code: string } = $props();

  let boton = $state('Copiar enlace');

  async function copiarEnlace() {
    sfx.tap();
    boton = (await copiar(enlace)) ? 'Copiado' : 'Copialo de la barra de direcciones';
    setTimeout(() => (boton = 'Copiar enlace'), 2000);
  }
</script>

<section class="card">
  <p>Hacen falta al menos 2 jugadores. Pasá este enlace, o el código <b class="code">{code}</b>:</p>
  <code class="linkbox">{enlace}</code>
  <button class="btn ghost" onclick={copiarEnlace}>{boton}</button>
</section>

<style>
  .code {
    letter-spacing: 0.12em;
  }
</style>
