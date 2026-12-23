<script lang="ts">
  import { RE_CODIGO } from '../shared/protocolo';
  import Encabezado from './componentes/Encabezado.svelte';
  import Inicio from './componentes/Inicio.svelte';
  import Sala from './componentes/Sala.svelte';
  import { SalaCliente } from './lib/sala.svelte';

  // Una sola pantalla y una ruta: /s/ABCD es una sala; cualquier otra cosa, la portada
  const ruta = location.pathname.match(/^\/s\/([^/]{1,12})\/?$/);
  const pedido = ruta ? ruta[1]!.toUpperCase() : '';
  const code = RE_CODIGO.test(pedido) ? pedido : null;
  if (code && location.pathname !== `/s/${code}`) history.replaceState(null, '', `/s/${code}`);
  const sala = code ? new SalaCliente(code) : null;
</script>

<Encabezado />
{#if sala}
  <Sala {sala} />
{:else}
  <Inicio codigoInvalido={ruta ? pedido : ''} />
{/if}
