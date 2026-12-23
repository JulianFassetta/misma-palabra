import { describe, expect, it } from 'vitest';
import {
  acuerdo,
  coinciden,
  comentar,
  crearSala,
  esFalla,
  estadoPublico,
  intentarArrancar,
  limpiar,
  listo,
  noListo,
  normalizar,
  otraPartida,
  pasarAJugar,
  porToken,
  reiniciar,
  revelar,
  revisarAnfitrion,
  sacar,
  unirse,
  volverAlLugar,
  votar,
  type Presencia,
  type Sala,
} from '../src/shared/juego';
import { CUENTA_MS, leerMensaje, MAX_JUGADORES } from '../src/shared/protocolo';

const T0 = 1_000_000;

/** Presencia con todos conectados, menos los que se indiquen. */
function presencia(s: Sala, { fuera = [] as string[], ausentes = [] as string[] } = {}): Presencia {
  const todos = [...s.players, ...s.spectators].map((x) => x.id);
  const online = new Set(todos.filter((id) => !fuera.includes(id) && !ausentes.includes(id)));
  const presentes = new Set(todos.filter((id) => !ausentes.includes(id)));
  return { online, presentes };
}

/** Sala con jugadores a, b, c… ya adentro. */
function sala(n: number): Sala {
  const s = crearSala('ABCD');
  for (let i = 0; i < n; i++) {
    const id = 'abcd'[i]!;
    unirse(s, { name: id.toUpperCase(), role: 'player' }, presencia(s), { id, token: 'tok-' + id });
  }
  return s;
}

/** Todos escriben su palabra y se revela la ronda. */
function jugarRonda(s: Sala, palabras: Record<string, string>) {
  for (const [id, w] of Object.entries(palabras)) listo(s, id, w, presencia(s), T0);
  expect(s.game.phase).toBe('countdown');
  revelar(s);
  return s.game.history[s.game.history.length - 1]!;
}

describe('normalizar', () => {
  it('«Playa», «playa» y «pláya» coinciden', () => {
    expect(coinciden(['Playa', 'playa', 'pláya'])).toBe(true);
    expect(coinciden(['  PLAYA ', 'playa'])).toBe(true);
    expect(normalizar('Ñandú  Azul')).toBe('nandu azul');
  });
  it('palabras distintas no coinciden', () => {
    expect(coinciden(['playa', 'nieve'])).toBe(false);
    expect(coinciden(['cacho01', 'cacho'])).toBe(false);
  });
  it('limpia caracteres de control y recorta por caracteres', () => {
    expect(limpiar('a\u202eb\u0000c', 10)).toBe('abc');
    expect(limpiar('😀😀😀', 2)).toBe('😀😀');
    expect(limpiar('  hola   che  ', 20)).toBe('hola che');
  });
});

describe('revelados', () => {
  it('con 2 jugadores que coinciden, ganan en la primera ronda', () => {
    const s = sala(2);
    const r = jugarRonda(s, { a: 'Playa', b: 'pláya' });
    expect(r.match).toBe(true);
    expect(s.game.phase).toBe('won');
    expect(s.game.round).toBe(1);
  });
  it('con 3 jugadores, dos iguales no alcanzan', () => {
    const s = sala(3);
    const r = jugarRonda(s, { a: 'mar', b: 'mar', c: 'sol' });
    expect(r.match).toBe(false);
    expect(s.game.phase).toBe('writing');
    expect(s.game.round).toBe(2);
    expect(s.players.every((j) => !j.ready && !j.word)).toBe(true);
  });
  it('con 4 jugadores, ganan cuando escriben la misma', () => {
    const s = sala(4);
    jugarRonda(s, { a: 'perro', b: 'gato', c: 'loro', d: 'pez' });
    const r = jugarRonda(s, { a: 'mascota', b: 'Mascota', c: 'mascóta', d: 'MASCOTA' });
    expect(r.match).toBe(true);
    expect(r.round).toBe(2);
    expect(s.game.history).toHaveLength(2);
  });
  it('no arranca hasta que todos los conectados están listos', () => {
    const s = sala(3);
    listo(s, 'a', 'uno', presencia(s), T0);
    listo(s, 'b', 'dos', presencia(s), T0);
    expect(s.game.phase).toBe('writing');
    // c se desconecta: los dos que quedan ya están listos
    expect(intentarArrancar(s, presencia(s, { fuera: ['c'] }), T0)).toBe(true);
    expect(s.game.countdownEnd).toBe(T0 + CUENTA_MS);
    expect(s.game.pending.map((w) => w.id)).toEqual(['a', 'b']);
  });
  it('si alguien se desconecta en plena cuenta regresiva, su palabra se revela igual', () => {
    const s = sala(2);
    listo(s, 'a', 'río', presencia(s), T0);
    listo(s, 'b', 'mar', presencia(s), T0);
    expect(s.game.phase).toBe('countdown');
    // b cierra la pestaña antes de la revelación
    noListo(s, 'b'); // no tiene efecto en la cuenta regresiva
    const r = (revelar(s), s.game.history[0]!);
    expect(r.words).toEqual([
      { id: 'a', name: 'A', word: 'río' },
      { id: 'b', name: 'B', word: 'mar' },
    ]);
  });
  it('no deja repetir una palabra que ya salió', () => {
    const s = sala(2);
    jugarRonda(s, { a: 'playa', b: 'nieve' });
    const r = listo(s, 'a', 'Pláya', presencia(s), T0);
    expect(esFalla(r) && r.error.code).toBe('word');
    expect(s.players[0]!.ready).toBe(false);
  });
  it('ignora palabras vacías o fuera de tiempo', () => {
    const s = sala(2);
    listo(s, 'a', '   ', presencia(s), T0);
    expect(s.players[0]!.ready).toBe(false);
    listo(s, 'x', 'hola', presencia(s), T0);
    expect(s.game.phase).toBe('writing');
  });
});

describe('«para mí es lo mismo»', () => {
  function rondaFallida() {
    const s = sala(3);
    jugarRonda(s, { a: 'cacho01', b: 'cacho', c: 'Cacho' });
    return s;
  }
  it('si todos los que jugaron votan, cuenta como ganada', () => {
    const s = rondaFallida();
    votar(s, 'a', presencia(s));
    votar(s, 'b', presencia(s));
    expect(s.game.phase).toBe('writing');
    expect(acuerdo(s, 'c', presencia(s))!.missing.map((x) => x.id)).toEqual(['c']);
    votar(s, 'c', presencia(s));
    expect(s.game.phase).toBe('won');
    expect(s.game.history[0]).toMatchObject({ match: true, agreed: true });
    expect(s.game.round).toBe(1);
  });
  it('se puede retirar el voto', () => {
    const s = rondaFallida();
    votar(s, 'a', presencia(s));
    votar(s, 'a', presencia(s));
    expect(acuerdo(s, 'a', presencia(s))).toMatchObject({ yes: [], voted: false });
  });
  it('quien se fue hace rato no bloquea el acuerdo; quien se cortó recién, sí', () => {
    const s = rondaFallida();
    votar(s, 'a', presencia(s));
    votar(s, 'b', presencia(s, { fuera: ['c'] }));
    expect(s.game.phase).toBe('writing'); // c se cortó hace poco: falta su voto
    votar(s, 'b', presencia(s)); // b retira el voto…
    votar(s, 'b', presencia(s, { ausentes: ['c'] })); // …y lo vuelve a dar cuando c ya se fue
    expect(s.game.phase).toBe('won');
  });
  it('hacen falta al menos dos votos', () => {
    const s = sala(2);
    jugarRonda(s, { a: 'uno', b: 'dos' });
    votar(s, 'a', presencia(s, { ausentes: ['b'] }));
    expect(s.game.phase).toBe('writing');
  });
  it('el público no vota', () => {
    const s = rondaFallida();
    unirse(s, { name: 'Mira', role: 'spectator' }, presencia(s), { id: 'm', token: 'tok-m' });
    expect(acuerdo(s, 'm', presencia(s))!.canVote).toBe(false);
    votar(s, 'm', presencia(s));
    expect(s.game.votes).toEqual([]);
  });
});

describe('lugares, tokens y anfitrión', () => {
  it('quien entra primero es el anfitrión', () => {
    expect(sala(3).host).toBe('a');
  });
  it('la partida llena rechaza jugadores, pero libera lugares desconectados', () => {
    const s = sala(MAX_JUGADORES);
    const r = unirse(s, { name: 'E', role: 'player' }, presencia(s), { id: 'e', token: 'tok-e' });
    expect(esFalla(r) && r.error.code).toBe('full');
    const r2 = unirse(s, { name: 'E', role: 'player' }, presencia(s, { fuera: ['d'] }), {
      id: 'e',
      token: 'tok-e',
    });
    expect(esFalla(r2)).toBe(false);
    expect(s.players.map((j) => j.id)).toEqual(['a', 'b', 'c', 'e']);
  });
  it('el token identifica a cada uno', () => {
    const s = sala(2);
    expect(porToken(s, 'tok-b')?.id).toBe('b');
    expect(porToken(s, 'otro')).toBeUndefined();
    expect(porToken(s, '')).toBeUndefined();
  });
  it('volver a tu lugar desde otro dispositivo cambia el token, solo si el lugar está libre', () => {
    const s = sala(2);
    expect(esFalla(volverAlLugar(s, 'b', presencia(s), 'nuevo'))).toBe(true);
    volverAlLugar(s, 'b', presencia(s, { fuera: ['b'] }), 'nuevo');
    expect(porToken(s, 'nuevo')?.id).toBe('b');
    expect(porToken(s, 'tok-b')).toBeUndefined();
  });
  it('el público puede pasar a jugar con el mismo id', () => {
    const s = sala(1);
    unirse(s, { name: 'M', role: 'spectator' }, presencia(s), { id: 'm', token: 'tok-m' });
    pasarAJugar(s, 'm', presencia(s));
    expect(s.players.map((j) => j.id)).toEqual(['a', 'm']);
    expect(porToken(s, 'tok-m')?.id).toBe('m');
  });
  it('solo el anfitrión saca gente o reinicia', () => {
    const s = sala(3);
    expect(esFalla(sacar(s, 'b', 'c'))).toBe(true);
    expect(sacar(s, 'a', 'a')).toBeUndefined();
    expect(sacar(s, 'a', 'c')).toEqual({ sacado: 'c' });
    expect(s.players.map((j) => j.id)).toEqual(['a', 'b']);
    expect(esFalla(reiniciar(s, 'b'))).toBe(true);
    jugarRonda(s, { a: 'x', b: 'y' });
    expect(reiniciar(s, 'a')).toEqual({ sacados: ['b'] });
    expect(s.players.map((j) => j.id)).toEqual(['a']);
    expect(s.game.history).toEqual([]);
  });
  it('si el anfitrión se va, el rol pasa al siguiente jugador conectado', () => {
    const s = sala(3);
    expect(revisarAnfitrion(s, presencia(s, { fuera: ['a'] }))).toBe(false); // se cortó recién: lo conserva
    expect(revisarAnfitrion(s, presencia(s, { ausentes: ['a', 'b'] }))).toBe(true);
    expect(s.host).toBe('c');
  });
  it('«jugar de nuevo» solo después de ganar', () => {
    const s = sala(2);
    expect(otraPartida(s, 'a')).toBe(false);
    jugarRonda(s, { a: 'sí', b: 'si' });
    expect(otraPartida(s, 'a')).toBe(true);
    expect(s.game.history).toEqual([]);
    expect(s.game.phase).toBe('writing');
  });
});

describe('comentarios', () => {
  it('se comenta la última ronda, con aviso si es del público', () => {
    const s = sala(2);
    expect(esFalla(comentar(s, 'a', 'hola'))).toBe(true); // no hay ronda todavía
    jugarRonda(s, { a: 'uno', b: 'dos' });
    unirse(s, { name: 'M', role: 'spectator' }, presencia(s), { id: 'm', token: 'tok-m' });
    comentar(s, 'a', ' casi! ');
    comentar(s, 'm', 'jaja');
    comentar(s, 'a', '   ');
    expect(s.game.history[0]!.comments).toEqual([
      { id: 'a', name: 'A', spec: false, text: 'casi!' },
      { id: 'm', name: 'M', spec: true, text: 'jaja' },
    ]);
  });
});

describe('estado público', () => {
  it('no filtra tokens ni palabras sin revelar', () => {
    const s = sala(3);
    listo(s, 'a', 'secreta', presencia(s), T0);
    listo(s, 'b', 'oculta', presencia(s), T0);
    const paraB = JSON.stringify(estadoPublico(s, 'b', presencia(s), T0));
    expect(paraB).not.toMatch(/tok-|secreta/);
    expect(estadoPublico(s, 'b', presencia(s), T0).me).toEqual({
      id: 'b',
      role: 'player',
      word: 'oculta',
      ready: true,
    });
    listo(s, 'c', 'escondida', presencia(s), T0);
    expect(s.game.phase).toBe('countdown');
    const enCuenta = JSON.stringify(estadoPublico(s, null, presencia(s), T0 + 1000));
    expect(enCuenta).not.toMatch(/secreta|oculta|escondida|tok-/);
  });
  it('solo muestra al público conectado', () => {
    const s = sala(2);
    unirse(s, { name: 'M', role: 'spectator' }, presencia(s), { id: 'm', token: 'tok-m' });
    expect(estadoPublico(s, null, presencia(s, { fuera: ['m'] }), T0).spectators).toEqual([]);
  });
});

describe('mensajes', () => {
  it('rechaza lo que no tiene la forma esperada', () => {
    expect(leerMensaje('no es json')).toBeNull();
    expect(leerMensaje('{"t":"borrarTodo"}')).toBeNull();
    expect(leerMensaje('{"t":"ready","word":5}')).toBeNull();
    expect(leerMensaje('{"t":"ready","word":"' + 'a'.repeat(1000) + '"}')).toBeNull();
    expect(leerMensaje('{"t":"join","role":"admin","name":"X"}')).toEqual({
      t: 'join',
      name: 'X',
      role: undefined,
      token: undefined,
      seat: undefined,
    });
    expect(leerMensaje('{"t":"reset","extra":1}')).toEqual({ t: 'reset' });
  });
});
