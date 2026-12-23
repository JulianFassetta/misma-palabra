// Lógica pura del juego: sin APIs de Cloudflare ni del navegador, y con la hora y la presencia
// recibidas como parámetros. Así se prueba sola y, si algún día el juego va a Otium, este archivo
// se convierte en su GameDefinition.

import {
  CUENTA_MS,
  LARGO,
  MAX_COMENTARIOS_POR_RONDA,
  MAX_JUGADORES,
  MAX_PUBLICO,
  type Acuerdo,
  type CodigoError,
  type EstadoPublico,
  type Fase,
  type PalabraRevelada,
  type Rol,
  type Ronda,
} from './protocolo';

export interface Persona {
  id: string; // público: se ve en el estado
  token: string; // secreto: solo lo tiene su dueño
  name: string;
}

export interface Jugador extends Persona {
  word: string;
  ready: boolean;
}

export interface Partida {
  phase: Fase;
  round: number;
  history: Ronda[];
  pending: PalabraRevelada[]; // las palabras en secreto durante la cuenta regresiva
  voters: string[]; // quienes jugaron la última ronda fallida
  votes: string[]; // los que dicen "para mí es lo mismo"
  countdownEnd: number;
}

export interface Sala {
  code: string;
  host: string | null;
  players: Jugador[];
  spectators: Persona[];
  game: Partida;
}

/**
 * Quién está, según la sala.
 * - `online`: tiene la conexión abierta, o se le cortó hace un instante (para que un corte breve no arranque la ronda sin él).
 * - `presentes`: los online más los que se fueron hace menos de un minuto (cuentan para los votos y el anfitrión).
 */
export interface Presencia {
  online: ReadonlySet<string>;
  presentes: ReadonlySet<string>;
}

export interface Falla {
  error: { code: CodigoError; msg: string };
}

const falla = (code: CodigoError, msg: string): Falla => ({ error: { code, msg } });
export const esFalla = (r: unknown): r is Falla => !!r && typeof r === 'object' && 'error' in r;

/* ---------- Texto ---------- */

/** Mayúsculas, acentos y espacios de más no importan: «Playa», «playa» y «pláya» son la misma. */
export const normalizar = (s: string) =>
  String(s || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ');

/** Saca caracteres de control y de dirección de texto (que sirven para disfrazar nombres), y recorta por caracteres, no por bytes. */
export function limpiar(s: unknown, max: number): string {
  const t = String(s ?? '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(t).slice(0, max).join('').trim();
}

export const limpiarNombre = (s: unknown) => limpiar(s, LARGO.nombre) || 'Anónimo';

export const coinciden = (palabras: string[]) =>
  palabras.length > 0 && new Set(palabras.map(normalizar)).size === 1;

/* ---------- Sala ---------- */

export function nuevaPartida(): Partida {
  return { phase: 'writing', round: 1, history: [], pending: [], voters: [], votes: [], countdownEnd: 0 };
}

export function crearSala(code: string): Sala {
  return { code, host: null, players: [], spectators: [], game: nuevaPartida() };
}

export const ultimaRonda = (s: Sala): Ronda | undefined => s.game.history[s.game.history.length - 1];
export const jugador = (s: Sala, id: string | null | undefined) =>
  id ? s.players.find((j) => j.id === id) : undefined;
export const persona = (s: Sala, id: string | null | undefined): Persona | undefined =>
  id ? (jugador(s, id) ?? s.spectators.find((p) => p.id === id)) : undefined;
export const porToken = (s: Sala, token: string | undefined): Persona | undefined =>
  token
    ? (s.players.find((j) => j.token === token) ?? s.spectators.find((p) => p.token === token))
    : undefined;

function limpiarPalabras(s: Sala) {
  for (const j of s.players) {
    j.word = '';
    j.ready = false;
  }
}

/** Si la sala está llena, libera los lugares de quienes no están conectados. */
function hacerLugar(s: Sala, p: Presencia): boolean {
  if (s.players.length >= MAX_JUGADORES) s.players = s.players.filter((j) => p.online.has(j.id));
  return s.players.length < MAX_JUGADORES;
}

/** Alguien nuevo entra a la sala. */
export function unirse(
  s: Sala,
  datos: { name?: string; role?: Rol },
  p: Presencia,
  nuevo: { id: string; token: string },
): { id: string } | Falla {
  const base: Persona = { id: nuevo.id, token: nuevo.token, name: limpiarNombre(datos.name) };
  if (datos.role === 'spectator') {
    if (s.spectators.length >= MAX_PUBLICO) s.spectators = s.spectators.filter((x) => p.online.has(x.id));
    if (s.spectators.length >= MAX_PUBLICO) return falla('full', 'Hay demasiada gente mirando.');
    s.spectators.push(base);
  } else {
    if (!hacerLugar(s, p)) return falla('full', 'La partida está llena. Podés entrar a mirar.');
    s.players.push({ ...base, word: '', ready: false });
  }
  if (!s.host) s.host = base.id;
  return { id: base.id };
}

/** Alguien del público pasa a jugar, con el mismo id y token. */
export function pasarAJugar(s: Sala, id: string, p: Presencia): Falla | void {
  const i = s.spectators.findIndex((x) => x.id === id);
  if (i < 0 || s.game.phase === 'countdown') return;
  if (!hacerLugar(s, p)) return falla('full', 'La partida está llena.');
  const [x] = s.spectators.splice(i, 1);
  s.players.push({ ...x!, word: '', ready: false });
}

/** Volver al lugar de un jugador desconectado desde otro dispositivo: el token viejo deja de valer. */
export function volverAlLugar(s: Sala, id: string, p: Presencia, token: string): Falla | void {
  const j = jugador(s, id);
  if (!j || p.online.has(j.id)) return falla('seat', 'Ese lugar ya no está libre.');
  j.token = token;
}

export const palabraYaSalio = (s: Sala, palabra: string) =>
  s.game.history.some((h) => h.words.some((w) => normalizar(w.word) === normalizar(palabra)));

/* ---------- Rondas ---------- */

export function listo(s: Sala, id: string, palabra: string, p: Presencia, ahora: number): Falla | void {
  const j = jugador(s, id);
  const w = limpiar(palabra, LARGO.palabra);
  if (!j || s.game.phase !== 'writing' || !w) return;
  if (palabraYaSalio(s, w)) return falla('word', 'Esa palabra ya salió. Probá con otra.');
  j.word = w;
  j.ready = true;
  intentarArrancar(s, p, ahora);
}

export function noListo(s: Sala, id: string) {
  const j = jugador(s, id);
  if (!j || s.game.phase !== 'writing') return;
  j.ready = false;
  j.word = '';
}

/** Arranca la cuenta regresiva cuando todos los jugadores conectados (mínimo 2) están listos. */
export function intentarArrancar(s: Sala, p: Presencia, ahora: number): boolean {
  const g = s.game;
  if (g.phase !== 'writing') return false;
  const on = s.players.filter((j) => p.online.has(j.id));
  if (on.length < 2 || !on.every((j) => j.ready)) return false;
  g.phase = 'countdown';
  g.pending = on.map((j) => ({ id: j.id, name: j.name, word: j.word }));
  g.voters = [];
  g.votes = [];
  g.countdownEnd = ahora + CUENTA_MS;
  return true;
}

/** Fin de la cuenta regresiva: se revelan las palabras guardadas, aunque alguien se haya desconectado. */
export function revelar(s: Sala): boolean {
  const g = s.game;
  if (g.phase !== 'countdown') return false;
  const words = g.pending;
  const match = coinciden(words.map((w) => w.word));
  g.history.push({ round: g.round, match, words, comments: [] });
  g.voters = match ? [] : words.map((w) => w.id);
  g.votes = [];
  g.pending = [];
  g.countdownEnd = 0;
  limpiarPalabras(s);
  if (match) g.phase = 'won';
  else {
    g.phase = 'writing';
    g.round++;
  }
  return true;
}

/* ---------- "Para mí es lo mismo" ---------- */

/** Votan quienes jugaron la última ronda fallida y siguen presentes. */
export function acuerdo(s: Sala, id: string | null, p: Presencia): Acuerdo | null {
  const g = s.game;
  const last = ultimaRonda(s);
  if (g.phase !== 'writing' || !last || last.match) return null;
  const votantes = g.voters
    .map((v) => jugador(s, v))
    .filter((j) => !!j && p.presentes.has(j.id)) as Jugador[];
  const pub = (j: Jugador) => ({ id: j.id, name: j.name });
  return {
    yes: votantes.filter((j) => g.votes.includes(j.id)).map(pub),
    missing: votantes.filter((j) => !g.votes.includes(j.id)).map(pub),
    canVote: votantes.some((j) => j.id === id),
    voted: !!id && g.votes.includes(id),
  };
}

export function votar(s: Sala, id: string, p: Presencia) {
  const a = acuerdo(s, id, p);
  if (!a || !a.canVote) return;
  s.game.votes = a.voted ? s.game.votes.filter((x) => x !== id) : [...s.game.votes, id];
  revisarAcuerdo(s, p);
}

/** Si todos los que jugaron esa ronda (mínimo 2) dicen que es lo mismo, cuenta como ganada. */
export function revisarAcuerdo(s: Sala, p: Presencia): boolean {
  const a = acuerdo(s, null, p);
  const last = ultimaRonda(s);
  if (!a || !last || a.missing.length || a.yes.length < 2) return false;
  last.match = true;
  last.agreed = true;
  limpiarPalabras(s);
  s.game.phase = 'won';
  s.game.round = last.round;
  s.game.voters = [];
  s.game.votes = [];
  return true;
}

/* ---------- Comentarios ---------- */

export function puedeComentar(s: Sala, id: string): Falla | void {
  const last = ultimaRonda(s);
  if (!persona(s, id) || !last) return falla('comment', 'Todavía no hay nada para comentar.');
  if (last.comments.length >= MAX_COMENTARIOS_POR_RONDA)
    return falla('comment', 'Ya hay demasiados comentarios en esta ronda.');
}

export function comentar(s: Sala, id: string, texto: string): Falla | void {
  const text = limpiar(texto, LARGO.comentario);
  if (!text) return;
  const no = puedeComentar(s, id);
  if (no) return no;
  ultimaRonda(s)!.comments.push({ id, name: persona(s, id)!.name, spec: !jugador(s, id), text });
}

export function comentarAudio(s: Sala, id: string, audio: string, dur: number): Falla | void {
  const no = puedeComentar(s, id);
  if (no) return no;
  ultimaRonda(s)!.comments.push({
    id,
    name: persona(s, id)!.name,
    spec: !jugador(s, id),
    audio,
    dur: Math.max(1, Math.min(60, Math.round(dur) || 1)),
  });
}

/* ---------- Partidas y anfitrión ---------- */

/** "Jugar de nuevo" después de ganar. Devuelve true si empezó otra partida (hay que borrar los audios). */
export function otraPartida(s: Sala, id: string): boolean {
  if (s.game.phase !== 'won' || !jugador(s, id)) return false;
  s.game = nuevaPartida();
  limpiarPalabras(s);
  return true;
}

const soloAnfitrion = (s: Sala, id: string) =>
  s.host === id ? undefined : falla('host', 'Solo el anfitrión puede hacer eso.');

/** El anfitrión saca a alguien. Devuelve el id sacado. */
export function sacar(s: Sala, quien: string, a: string): Falla | { sacado: string } | void {
  const no = soloAnfitrion(s, quien);
  if (no) return no;
  if (a === quien || !persona(s, a)) return;
  s.players = s.players.filter((j) => j.id !== a);
  s.spectators = s.spectators.filter((x) => x.id !== a);
  s.game.voters = s.game.voters.filter((x) => x !== a);
  s.game.votes = s.game.votes.filter((x) => x !== a);
  return { sacado: a };
}

/** El anfitrión reinicia la sala: partida nueva y salen todos menos él. Devuelve los ids sacados. */
export function reiniciar(s: Sala, quien: string): Falla | { sacados: string[] } {
  const no = soloAnfitrion(s, quien);
  if (no) return no;
  const sacados = [...s.players, ...s.spectators].map((x) => x.id).filter((x) => x !== quien);
  s.players = s.players.filter((j) => j.id === quien);
  s.spectators = s.spectators.filter((x) => x.id === quien);
  s.game = nuevaPartida();
  limpiarPalabras(s);
  return { sacados };
}

/** Si el anfitrión ya no está, el rol pasa al siguiente jugador conectado (o, si no hay, a alguien del público). */
export function revisarAnfitrion(s: Sala, p: Presencia): boolean {
  if (s.host && persona(s, s.host) && p.presentes.has(s.host)) return false;
  const nuevo = s.players.find((j) => p.online.has(j.id)) ?? s.spectators.find((x) => p.online.has(x.id));
  const antes = s.host;
  if (nuevo) s.host = nuevo.id;
  else if (s.host && !persona(s, s.host)) s.host = null;
  return s.host !== antes;
}

/* ---------- Lo que ve cada uno ---------- */

/** La foto de la sala para una persona. Nunca incluye tokens ni las palabras sin revelar de los demás. */
export function estadoPublico(s: Sala, id: string | null, p: Presencia, ahora: number): EstadoPublico {
  const g = s.game;
  const yo = persona(s, id);
  const j = jugador(s, id);
  return {
    code: s.code,
    phase: g.phase,
    round: g.round,
    maxPlayers: MAX_JUGADORES,
    countdownLeft: g.phase === 'countdown' ? Math.max(0, g.countdownEnd - ahora) : 0,
    host: s.host,
    players: s.players.map((x) => ({ id: x.id, name: x.name, ready: x.ready, online: p.online.has(x.id) })),
    spectators: s.spectators.filter((x) => p.online.has(x.id)).map((x) => ({ id: x.id, name: x.name })),
    history: g.history,
    agree: acuerdo(s, id, p),
    me: yo ? { id: yo.id, role: j ? 'player' : 'spectator', word: j?.word ?? '', ready: !!j?.ready } : null,
  };
}
