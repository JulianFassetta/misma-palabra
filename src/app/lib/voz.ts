// Notas de voz: grabar con MediaRecorder y subirlas o bajarlas en binario, con el token de la sala.

import { AUDIO } from '../../shared/protocolo';

export interface Grabacion {
  inicio: number;
  /** Termina y devuelve el audio, o null si se canceló o duró menos de 0,7 s. */
  terminar(cancelar: boolean): Promise<{ blob: Blob; dur: number } | null>;
}

const FORMATOS = [
  'audio/mp4;codecs=mp4a.40.2',
  'audio/webm;codecs=opus',
  'audio/mp4',
  'audio/ogg;codecs=opus',
];

export const puedeGrabar = () => !!navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window;

/** Pide el micrófono y empieza a grabar. Tira un Error con un mensaje para mostrar si no se puede. */
export async function grabar(): Promise<Grabacion> {
  if (!puedeGrabar()) throw new Error('Este navegador no permite grabar audio.');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    throw new Error('No se pudo usar el micrófono. Revisá el permiso del navegador.');
  }
  const mimeType = FORMATOS.find((t) => MediaRecorder.isTypeSupported(t));
  const mr = new MediaRecorder(stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: 32_000 });
  const partes: Blob[] = [];
  mr.ondataavailable = (e) => e.data.size && partes.push(e.data);
  const inicio = Date.now();
  mr.start();

  return {
    inicio,
    terminar(cancelar) {
      return new Promise((ok) => {
        const fin = () => {
          stream.getTracks().forEach((t) => t.stop());
          const dur = (Date.now() - inicio) / 1000;
          if (cancelar || dur < 0.7) return ok(null);
          const tipo = (mr.mimeType || 'audio/webm').split(';')[0]!;
          ok({ blob: new Blob(partes, { type: tipo }), dur: Math.min(AUDIO.maxSegundos, Math.round(dur)) });
        };
        if (mr.state === 'inactive') return fin();
        mr.onstop = fin;
        mr.stop();
      });
    },
  };
}

async function errorDe(r: Response, porDefecto: string) {
  try {
    return ((await r.json()) as { error?: string }).error || porDefecto;
  } catch {
    return porDefecto;
  }
}

/** Devuelve un mensaje de error, o null si salió bien. */
export async function subirAudio(
  code: string,
  token: string,
  blob: Blob,
  dur: number,
): Promise<string | null> {
  try {
    const r = await fetch(`/api/s/${code}/audio`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': blob.type, 'X-Duracion': String(dur) },
      body: blob,
    });
    return r.ok ? null : await errorDe(r, 'No se pudo mandar el audio.');
  } catch {
    return 'No se pudo mandar el audio. Revisá la conexión.';
  }
}

/** Se baja entero como blob: así funciona también en Safari, que pide los audios por partes. */
export async function bajarAudio(code: string, token: string, id: string): Promise<string> {
  const r = await fetch(`/api/s/${code}/audio/${id}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(await errorDe(r, 'No se pudo cargar el audio.'));
  return URL.createObjectURL(await r.blob());
}
