// Mensajes entre el navegador y la sala. Lo comparten el cliente y el Worker,
// así que un error de forma salta al compilar y no en plena partida.

export const MAX_JUGADORES = 4;
export const MAX_PUBLICO = 30;
export const LARGO = { nombre: 20, palabra: 40, comentario: 200 } as const;
export const MAX_COMENTARIOS_POR_RONDA = 200;
export const CUENTA_MS = 3000;

/** Notas de voz: 30 s a 32 kbps son unos 120 KB; el tope deja margen para códecs menos eficientes. */
export const AUDIO = {
  maxSegundos: 30,
  maxBytes: 600_000,
  maxPorPersona: 20, // por partida
  maxBytesSala: 20 * 1024 * 1024, // por partida
  tipos: ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac'],
} as const;

/** Código de sala: 4 letras, sin las que se confunden con números (O/0, I/1). */
export const LETRAS_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const RE_CODIGO = /^[ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;

export type Rol = 'player' | 'spectator';
export type Fase = 'writing' | 'countdown' | 'won';

export interface PalabraRevelada {
  id: string;
  name: string;
  word: string;
}

export interface Comentario {
  id: string; // quién lo escribió
  name: string;
  spec: boolean; // lo escribió alguien del público
  text?: string;
  audio?: string; // id de la nota de voz
  dur?: number; // segundos
}

export interface Ronda {
  round: number;
  match: boolean;
  agreed?: boolean; // ganada por "para mí es lo mismo"
  words: PalabraRevelada[];
  comments: Comentario[];
}

export interface JugadorPublico {
  id: string;
  name: string;
  ready: boolean;
  online: boolean;
}

export interface PersonaPublica {
  id: string;
  name: string;
}

export interface Acuerdo {
  yes: PersonaPublica[];
  missing: PersonaPublica[];
  canVote: boolean;
  voted: boolean;
}

/** Lo que solo ve cada uno: nunca se difunde a los demás. */
export interface Yo {
  id: string;
  role: Rol;
  word: string;
  ready: boolean;
}

export interface EstadoPublico {
  code: string;
  phase: Fase;
  round: number;
  maxPlayers: number;
  countdownLeft: number;
  host: string | null;
  players: JugadorPublico[];
  spectators: PersonaPublica[]; // solo los conectados
  history: Ronda[];
  agree: Acuerdo | null;
  me: Yo | null;
}

/* ---------- Del cliente a la sala ---------- */

export type MensajeCliente =
  | { t: 'join'; token?: string; name?: string; role?: Rol; seat?: string }
  | { t: 'ready'; word: string }
  | { t: 'unready' }
  | { t: 'agree' }
  | { t: 'comment'; text: string }
  | { t: 'again' }
  | { t: 'kick'; playerId: string }
  | { t: 'reset' };

/* ---------- De la sala al cliente ---------- */

export type CodigoError =
  | 'room' // la sala no existe o venció
  | 'token' // el token ya no vale: olvidarlo y volver a la entrada
  | 'kicked'
  | 'reset'
  | 'full'
  | 'seat'
  | 'word'
  | 'comment'
  | 'host'
  | 'rate';

export type MensajeSala =
  | { t: 'joined'; playerId: string; token: string } // el token es secreto: va a localStorage
  | { t: 'state'; state: EstadoPublico }
  | { t: 'error'; code: CodigoError; msg: string };

/** El cierre con este código significa que la sala no existe: no hay que reintentar. */
export const CIERRE_SIN_SALA = 4404;

/** Mensaje de latido: la sala lo contesta sola, sin despertarse. */
export const PING = 'ping';
export const PONG = 'pong';

/* ---------- Validación de lo que llega ---------- */

const texto = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max * 4 ? v : undefined);

/** Convierte un mensaje crudo en uno válido, o null si tiene otra forma. Los largos se recortan después. */
export function leerMensaje(raw: string): MensajeCliente | null {
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case 'join': {
      const role = o.role === 'player' || o.role === 'spectator' ? o.role : undefined;
      return {
        t: 'join',
        token: texto(o.token, 64),
        name: texto(o.name, LARGO.nombre),
        role,
        seat: texto(o.seat, 32),
      };
    }
    case 'ready': {
      const word = texto(o.word, LARGO.palabra);
      return word === undefined ? null : { t: 'ready', word };
    }
    case 'comment': {
      const text = texto(o.text, LARGO.comentario);
      return text === undefined ? null : { t: 'comment', text };
    }
    case 'kick': {
      const playerId = texto(o.playerId, 32);
      return playerId === undefined ? null : { t: 'kick', playerId };
    }
    case 'unready':
    case 'agree':
    case 'again':
    case 'reset':
      return { t: o.t };
    default:
      return null;
  }
}
