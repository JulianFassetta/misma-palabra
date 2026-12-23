// Una sala = un Durable Object. Recibe las palabras, las guarda en secreto hasta la revelación
// y le avisa a todos a la vez. Usa WebSockets con hibernación: entre mensajes la sala duerme
// y no gasta duración. Lo que se guarda va a su SQLite; lo efímero (quién está conectado) queda en memoria.

import { DurableObject } from 'cloudflare:workers';
import * as J from '../shared/juego';
import {
  AUDIO,
  CIERRE_SIN_SALA,
  leerMensaje,
  PING,
  PONG,
  type CodigoError,
  type MensajeCliente,
  type MensajeSala,
} from '../shared/protocolo';

const GRACIA_MS = 5_000; // un corte breve (cambiar de wifi a datos) no cuenta como desconexión
const AUSENCIA_MS = 60_000; // pasado un minuto, deja de contar para los votos y el anfitrión
const LATIDO_MS = 75_000; // el cliente late cada 25 s: sin latido en este tiempo, la conexión está muerta
const ESPERA_MS = 80_000; // mientras alguien espera listo, revisar cada tanto si hay conexiones muertas
const VIDA_MS = 24 * 60 * 60_000; // la sala se borra tras 24 horas sin actividad
const MAX_CONEXIONES = 60;
const RITMO = { ventanaMs: 10_000, mensajes: 40, cortar: 120 }; // por conexión

interface Adjunto {
  id: string | null; // a quién representa la conexión (null: todavía en la pantalla de entrada)
  desde: number;
}

/** Lo que se guarda en la fila `meta`: todo menos el historial, que va de a una ronda por fila. */
interface Meta {
  sala: Omit<J.Sala, 'game'> & { game: Omit<J.Partida, 'history'> };
  vence: number;
}

export type RespuestaAudio = { ok: true } | { error: string; status: number };

const aleatorio = (bytes: number) =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

export class Sala extends DurableObject<Env> {
  private sql: SqlStorage;
  private sala: J.Sala | null = null;
  private vence = 0;
  private guardado = { meta: '', rondas: [] as string[] };
  private desconexion = new Map<string, number>(); // id → cuándo se cortó su última conexión
  private alarma: number | null | undefined; // undefined: no se sabe (la sala recién despertó)
  private ritmo = new WeakMap<WebSocket, { desde: number; n: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    // El latido se contesta solo, sin despertar a la sala
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    this.cargar();
  }

  /* ---------- Guardado ---------- */

  private cargar() {
    // Una sala que nunca se creó no tiene tablas: no se crean acá para no dejar rastros por cada código probado
    const hay = this.sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'meta'").toArray();
    if (!hay.length) return;
    const fila = this.sql.exec<{ json: string }>('SELECT json FROM meta WHERE id = 1').toArray()[0];
    if (!fila) return;
    const meta = JSON.parse(fila.json) as Meta;
    const rondas = this.sql
      .exec<{ json: string }>('SELECT json FROM rondas ORDER BY n')
      .toArray()
      .map((r) => r.json);
    this.sala = { ...meta.sala, game: { ...meta.sala.game, history: rondas.map((r) => JSON.parse(r)) } };
    this.vence = meta.vence;
    this.guardado = { meta: fila.json, rondas };
  }

  /** Escribe solo lo que cambió: las filas escritas son el límite gratis más ajustado. */
  private guardar() {
    const s = this.sala;
    if (!s) return;
    const { history, ...game } = s.game;
    const meta = JSON.stringify({ sala: { ...s, game }, vence: this.vence } satisfies Meta);
    if (meta !== this.guardado.meta) {
      this.sql.exec('INSERT OR REPLACE INTO meta (id, json) VALUES (1, ?)', meta);
      this.guardado.meta = meta;
    }
    const prev = this.guardado.rondas;
    if (prev.length > history.length) {
      this.sql.exec('DELETE FROM rondas WHERE n >= ?', history.length);
      prev.length = history.length;
    }
    // Solo la última ronda guardada puede haber cambiado (comentarios, votos); las anteriores quedan fijas
    for (let i = Math.max(0, prev.length - 1); i < history.length; i++) {
      const json = JSON.stringify(history[i]);
      if (json !== prev[i]) {
        this.sql.exec('INSERT OR REPLACE INTO rondas (n, json) VALUES (?, ?)', i, json);
        prev[i] = json;
      }
    }
  }

  private async borrarSala() {
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.sala = null;
    this.guardado = { meta: '', rondas: [] };
    this.alarma = null;
  }

  private borrarAudios() {
    this.sql.exec('DELETE FROM audios');
  }

  /* ---------- Conexiones y presencia ---------- */

  private adjunto(ws: WebSocket): Adjunto {
    return (ws.deserializeAttachment() as Adjunto | null) ?? { id: null, desde: 0 };
  }

  private conexiones(excepto?: WebSocket) {
    return this.ctx.getWebSockets().filter((ws) => ws !== excepto && ws.readyState === 1);
  }

  private presencia(ahora: number, excepto?: WebSocket): J.Presencia {
    const online = new Set<string>();
    const presentes = new Set<string>();
    for (const ws of this.conexiones(excepto)) {
      const { id } = this.adjunto(ws);
      if (id) {
        online.add(id);
        presentes.add(id);
      }
    }
    for (const [id, t] of this.desconexion) {
      if (online.has(id)) this.desconexion.delete(id);
      else {
        if (ahora - t < GRACIA_MS) online.add(id);
        if (ahora - t < AUSENCIA_MS) presentes.add(id);
        else this.desconexion.delete(id);
      }
    }
    return { online, presentes };
  }

  private marcarDesconexion(id: string | null, ahora: number, excepto?: WebSocket) {
    if (id && !this.conexiones(excepto).some((o) => this.adjunto(o).id === id))
      this.desconexion.set(id, ahora);
  }

  /** Cierra las conexiones que dejaron de latir (un celular que perdió la señal sin avisar). */
  private barrerConexionesMuertas(ahora: number) {
    for (const ws of this.conexiones()) {
      const a = this.adjunto(ws);
      const latido = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0;
      if (ahora - Math.max(latido, a.desde) <= LATIDO_MS) continue;
      try {
        ws.close(4000, 'Sin latido');
      } catch {}
      this.marcarDesconexion(a.id, ahora - GRACIA_MS, ws);
    }
  }

  private enviar(ws: WebSocket, m: MensajeSala) {
    try {
      ws.send(JSON.stringify(m));
    } catch {}
  }

  private dentroDelRitmo(ws: WebSocket): boolean {
    const ahora = Date.now();
    let r = this.ritmo.get(ws);
    if (!r || ahora - r.desde > RITMO.ventanaMs) this.ritmo.set(ws, (r = { desde: ahora, n: 0 }));
    r.n++;
    if (r.n > RITMO.cortar) {
      try {
        ws.close(1008, 'Demasiados mensajes');
      } catch {}
      return false;
    }
    if (r.n > RITMO.mensajes) {
      if (r.n === RITMO.mensajes + 1)
        this.enviar(ws, { t: 'error', code: 'rate', msg: 'Más despacio: estás mandando muchos mensajes.' });
      return false;
    }
    return true;
  }

  /** Les manda el aviso a quienes salieron de la sala y suelta sus conexiones, que vuelven a la entrada. */
  private soltar(ids: string[], code: CodigoError, msg: string) {
    for (const ws of this.conexiones()) {
      const a = this.adjunto(ws);
      if (!a.id || !ids.includes(a.id)) continue;
      this.enviar(ws, { t: 'error', code, msg });
      ws.serializeAttachment({ ...a, id: null } satisfies Adjunto);
    }
    for (const id of ids) this.desconexion.delete(id);
  }

  /* ---------- Después de cada cambio ---------- */

  /** Reglas que dependen de quién está: anfitrión, votos y arranque de la cuenta regresiva. */
  private revisar(ahora: number, excepto?: WebSocket): J.Presencia {
    const s = this.sala!;
    const p = this.presencia(ahora, excepto);
    J.revisarAnfitrion(s, p);
    J.revisarAcuerdo(s, p);
    J.intentarArrancar(s, p, ahora);
    return p;
  }

  private async terminar(ahora: number, p: J.Presencia) {
    const s = this.sala;
    if (!s) return;
    // El vencimiento se corre de a una hora como mucho, para no escribir en cada mensaje
    if (ahora + VIDA_MS - this.vence > 60 * 60_000) this.vence = ahora + VIDA_MS;
    this.guardar();
    for (const ws of this.conexiones())
      this.enviar(ws, { t: 'state', state: J.estadoPublico(s, this.adjunto(ws).id, p, ahora) });
    await this.programarAlarma(ahora);
  }

  /** Un Durable Object tiene una sola alarma: se programa para el vencimiento más cercano. */
  private async programarAlarma(ahora: number) {
    const s = this.sala;
    if (!s) return;
    let t = this.vence;
    if (s.game.phase === 'countdown') t = Math.min(t, s.game.countdownEnd);
    // Cortes recientes: a los 5 s dejan de contar como conectados y al minuto, como presentes
    for (const d of this.desconexion.values())
      for (const lim of [d + GRACIA_MS, d + AUSENCIA_MS]) if (lim > ahora) t = Math.min(t, lim + 50);
    if (s.game.phase === 'writing' && s.players.some((j) => j.ready)) t = Math.min(t, ahora + ESPERA_MS);
    if (t === this.alarma) return;
    await this.ctx.storage.setAlarm(t);
    this.alarma = t;
  }

  async alarm() {
    this.alarma = null;
    const s = this.sala;
    if (!s) return;
    const ahora = Date.now();
    if (s.game.phase === 'countdown' && ahora >= s.game.countdownEnd - 20) J.revelar(s);
    if (ahora >= this.vence) {
      if (!this.conexiones().length) return this.borrarSala();
      this.vence = ahora + VIDA_MS;
    }
    this.barrerConexionesMuertas(ahora);
    await this.terminar(ahora, this.revisar(ahora));
  }

  /* ---------- Llamadas desde el Worker ---------- */

  /** Crea la sala si el código está libre. */
  async crear(code: string): Promise<boolean> {
    if (this.sala) return false;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS meta (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS rondas (n INTEGER PRIMARY KEY, json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS audios (
        id TEXT PRIMARY KEY, autor TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL, datos BLOB NOT NULL
      );`);
    this.sala = J.crearSala(code);
    this.vence = Date.now() + VIDA_MS;
    this.guardar();
    await this.programarAlarma(Date.now());
    return true;
  }

  /** WebSocket de un jugador o espectador. Antes de entrar ya recibe el estado, para la pantalla de entrada. */
  async fetch(req: Request): Promise<Response> {
    if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return new Response('Se esperaba un WebSocket', { status: 426 });
    const { 0: cliente, 1: servidor } = new WebSocketPair();
    if (!this.sala || this.ctx.getWebSockets().length >= MAX_CONEXIONES) {
      servidor.accept();
      this.enviar(
        servidor,
        this.sala
          ? { t: 'error', code: 'full', msg: 'Hay demasiada gente en esta sala.' }
          : { t: 'error', code: 'room', msg: 'Esa sala no existe o ya venció.' },
      );
      servidor.close(this.sala ? 1013 : CIERRE_SIN_SALA, this.sala ? 'Llena' : 'No existe');
      return new Response(null, { status: 101, webSocket: cliente });
    }
    const ahora = Date.now();
    this.ctx.acceptWebSocket(servidor);
    servidor.serializeAttachment({ id: null, desde: ahora } satisfies Adjunto);
    this.enviar(servidor, {
      t: 'state',
      state: J.estadoPublico(this.sala, null, this.presencia(ahora), ahora),
    });
    return new Response(null, { status: 101, webSocket: cliente });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const s = this.sala;
    if (!s || typeof data !== 'string' || data.length > 4096 || !this.dentroDelRitmo(ws)) return;
    const m = leerMensaje(data);
    if (!m) return;
    const ahora = Date.now();
    const p = this.presencia(ahora);
    const yo = J.persona(s, this.adjunto(ws).id);
    let r: J.Falla | void = undefined;

    if (m.t === 'join') r = this.unir(ws, m, p);
    else if (!yo) {
      this.enviar(ws, { t: 'error', code: 'token', msg: 'Ya no estás en esta sala. Volvé a entrar.' });
      return;
    } else
      switch (m.t) {
        case 'ready':
          r = J.listo(s, yo.id, m.word, p, ahora);
          break;
        case 'unready':
          J.noListo(s, yo.id);
          break;
        case 'agree':
          J.votar(s, yo.id, p);
          break;
        case 'comment':
          r = J.comentar(s, yo.id, m.text);
          break;
        case 'again':
          if (J.otraPartida(s, yo.id)) this.borrarAudios();
          break;
        case 'kick': {
          const k = J.sacar(s, yo.id, m.playerId);
          if (J.esFalla(k)) r = k;
          else if (k) this.soltar([k.sacado], 'kicked', 'El anfitrión te sacó de la sala.');
          break;
        }
        case 'reset': {
          const k = J.reiniciar(s, yo.id);
          if (J.esFalla(k)) r = k;
          else {
            this.borrarAudios();
            this.soltar(k.sacados, 'reset', 'El anfitrión reinició la sala. Podés volver a entrar.');
          }
          break;
        }
      }

    if (J.esFalla(r)) this.enviar(ws, { t: 'error', ...r.error });
    await this.terminar(ahora, this.revisar(ahora));
  }

  /** Entrar: con token se recupera el lugar; con `seat`, se toma el de un jugador desconectado; si no, entra alguien nuevo. */
  private unir(ws: WebSocket, m: Extract<MensajeCliente, { t: 'join' }>, p: J.Presencia): J.Falla | void {
    const s = this.sala!;
    let id: string;
    let token: string;
    if (m.token) {
      const q = J.porToken(s, m.token);
      if (!q) return { error: { code: 'token', msg: 'Tu lugar en esta sala ya no existe.' } };
      ({ id, token } = q);
      if (m.role === 'player') {
        const r = J.pasarAJugar(s, id, p);
        if (r) return r;
      }
    } else if (m.seat) {
      token = aleatorio(16);
      const r = J.volverAlLugar(s, m.seat, p, token);
      if (r) return r;
      id = m.seat;
    } else {
      token = aleatorio(16);
      const r = J.unirse(s, { name: m.name, role: m.role }, p, { id: aleatorio(8), token });
      if (J.esFalla(r)) return r;
      id = r.id;
    }
    ws.serializeAttachment({ ...this.adjunto(ws), id } satisfies Adjunto);
    this.desconexion.delete(id);
    this.enviar(ws, { t: 'joined', playerId: id, token });
  }

  async webSocketClose(ws: WebSocket, code: number) {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'Chau');
    } catch {}
    await this.alCerrar(ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.alCerrar(ws);
  }

  private async alCerrar(ws: WebSocket) {
    if (!this.sala) return;
    const ahora = Date.now();
    this.marcarDesconexion(this.adjunto(ws).id, ahora, ws);
    await this.terminar(ahora, this.revisar(ahora, ws));
  }

  /* ---------- Notas de voz ---------- */

  async subirAudio(token: string, mime: string, dur: number, datos: ArrayBuffer): Promise<RespuestaAudio> {
    const s = this.sala;
    if (!s) return { error: 'Esa sala no existe o ya venció.', status: 404 };
    const yo = J.porToken(s, token);
    if (!yo) return { error: 'No estás en esta sala.', status: 403 };
    const no = J.puedeComentar(s, yo.id);
    if (no) return { error: no.error.msg, status: 409 };
    const mios = this.sql
      .exec<{ n: number }>('SELECT COUNT(*) AS n FROM audios WHERE autor = ?', yo.id)
      .one().n;
    if (mios >= AUDIO.maxPorPersona)
      return { error: 'Ya mandaste muchos audios en esta partida.', status: 429 };
    const total = this.sql.exec<{ b: number }>('SELECT COALESCE(SUM(bytes), 0) AS b FROM audios').one().b;
    if (total + datos.byteLength > AUDIO.maxBytesSala)
      return { error: 'No entran más audios en esta partida.', status: 413 };

    const id = aleatorio(12);
    this.sql.exec(
      'INSERT INTO audios (id, autor, mime, bytes, datos) VALUES (?, ?, ?, ?, ?)',
      id,
      yo.id,
      mime,
      datos.byteLength,
      datos,
    );
    J.comentarAudio(s, yo.id, id, dur);
    const ahora = Date.now();
    await this.terminar(ahora, this.revisar(ahora));
    return { ok: true };
  }

  async leerAudio(token: string, id: string): Promise<{ mime: string; datos: ArrayBuffer } | null> {
    if (!this.sala || !J.porToken(this.sala, token)) return null;
    const fila = this.sql
      .exec<{ mime: string; datos: ArrayBuffer }>('SELECT mime, datos FROM audios WHERE id = ?', id)
      .toArray()[0];
    return fila ? { mime: fila.mime, datos: fila.datos } : null;
  }
}
