// Sonidos y confeti según lo que cambió entre una foto de la sala y la siguiente.

import type { EstadoPublico } from '../../shared/protocolo';
import { festejar } from './confeti';
import { sfx } from './sonido';

export function reaccionar(antes: EstadoPublico | null, ahora: EstadoPublico) {
  const yo = ahora.me;
  // Recién al entrar no suena nada: solo los cambios posteriores
  if (!yo || !antes?.me) return;

  const previos = new Map(antes.players.map((p) => [p.id, p]));
  for (const p of ahora.players) {
    if (p.id === yo.id) continue;
    const q = previos.get(p.id);
    if (p.online && !q?.online) sfx.join();
    else if (q && p.ready && !q.ready) sfx.other();
  }

  const ultAntes = antes.history.at(-1);
  const ult = ahora.history.at(-1);
  if (ult && ahora.history.length > antes.history.length) {
    if (ult.match) win();
    else setTimeout(sfx.miss, 250);
  } else if (ult && ultAntes && ahora.history.length === antes.history.length) {
    if (ult.match && !ultAntes.match) win(); // se pusieron de acuerdo
    const nuevo = ult.comments.length > ultAntes.comments.length ? ult.comments.at(-1) : undefined;
    if (nuevo && nuevo.id !== yo.id) sfx.ping();
  }

  const si = ahora.agree?.yes.length ?? 0;
  if (si > (antes.agree?.yes.length ?? 0) && !(ahora.agree?.voted && !antes.agree?.voted)) sfx.other();
}

function win() {
  sfx.win();
  festejar();
}
