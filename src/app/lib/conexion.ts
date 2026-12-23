// WebSocket con la sala: reconexión automática con espera creciente y un latido que detecta
// conexiones muertas (por ejemplo, un celular que se bloqueó o cambió de red).

import { CIERRE_SIN_SALA, PING, PONG, type MensajeCliente, type MensajeSala } from '../../shared/protocolo';

export interface Conexion {
  enviar(m: MensajeCliente): boolean;
  cerrar(): void;
}

interface Avisos {
  abierta(): void;
  caida(): void;
  sinSala(): void;
  mensaje(m: MensajeSala): void;
}

const LATIDO_MS = 25_000;
const RESPUESTA_MS = 10_000;
const CONEXION_MS = 10_000;

export function conectar(code: string, avisos: Avisos): Conexion {
  const url = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/api/s/${code}/ws`;
  let ws: WebSocket | null = null;
  let intentos = 0;
  let terminada = false;
  let tReconexion: ReturnType<typeof setTimeout> | undefined;
  let tConexion: ReturnType<typeof setTimeout> | undefined;
  let tRespuesta: ReturnType<typeof setTimeout> | undefined;
  let tLatido: ReturnType<typeof setInterval> | undefined;

  function abrir() {
    clearTimeout(tReconexion);
    if (terminada) return;
    const s = new WebSocket(url);
    ws = s;
    tConexion = setTimeout(() => ws === s && caer(), CONEXION_MS);
    s.onopen = () => {
      if (ws !== s) return;
      clearTimeout(tConexion);
      intentos = 0;
      tLatido = setInterval(() => latir(RESPUESTA_MS), LATIDO_MS);
      avisos.abierta();
    };
    s.onmessage = (e) => {
      if (ws !== s || typeof e.data !== 'string') return;
      if (e.data === PONG) return clearTimeout(tRespuesta);
      try {
        avisos.mensaje(JSON.parse(e.data) as MensajeSala);
      } catch {}
    };
    s.onclose = (e) => ws === s && caer(e.code);
  }

  /** Suelta la conexión actual sin esperar el cierre (que en una red muerta puede tardar minutos) y reintenta. */
  function caer(code?: number) {
    const s = ws;
    ws = null;
    clearTimeout(tConexion);
    clearTimeout(tRespuesta);
    clearInterval(tLatido);
    if (s) {
      s.onopen = s.onmessage = s.onclose = null;
      try {
        s.close();
      } catch {}
    }
    if (terminada) return;
    if (code === CIERRE_SIN_SALA) {
      terminada = true;
      return avisos.sinSala();
    }
    avisos.caida();
    const espera = Math.min(10_000, 500 * 2 ** intentos) * (0.75 + Math.random() * 0.5);
    intentos++;
    tReconexion = setTimeout(abrir, espera);
  }

  function latir(espera: number) {
    if (ws?.readyState !== WebSocket.OPEN) return;
    ws.send(PING);
    clearTimeout(tRespuesta);
    tRespuesta = setTimeout(() => caer(), espera);
  }

  // Al volver a la pestaña o recuperar la red, se comprueba enseguida en lugar de esperar el próximo latido
  function despertar() {
    if (terminada || document.visibilityState !== 'visible') return;
    if (!ws) {
      intentos = 0;
      abrir();
    } else if (ws.readyState === WebSocket.OPEN) latir(4000);
  }
  document.addEventListener('visibilitychange', despertar);
  window.addEventListener('online', despertar);

  abrir();

  return {
    enviar(m) {
      if (ws?.readyState !== WebSocket.OPEN) return false;
      ws.send(JSON.stringify(m));
      return true;
    },
    cerrar() {
      terminada = true;
      document.removeEventListener('visibilitychange', despertar);
      window.removeEventListener('online', despertar);
      clearTimeout(tReconexion);
      caer();
    },
  };
}
