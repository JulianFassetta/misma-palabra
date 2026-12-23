// Rutas del Worker. Solo atiende /api: la página y los íconos se sirven como archivos estáticos.
//   POST /api/salas                 crea una sala y devuelve el código
//   GET  /api/s/ABCD/ws             WebSocket de la sala
//   POST /api/s/ABCD/audio          sube una nota de voz (binario, con token)
//   GET  /api/s/ABCD/audio/ID       la descarga (con token)

import { AUDIO, LETRAS_CODIGO, RE_CODIGO } from '../shared/protocolo';

export { Sala } from './sala';

const SEGURIDAD = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...SEGURIDAD, 'Content-Type': 'application/json; charset=utf-8' },
  });

/** 4 letras al azar, sin sesgo: se descartan los bytes que no reparten parejo entre las 24 letras. */
function codigoNuevo(): string {
  let code = '';
  while (code.length < 4) {
    for (const b of crypto.getRandomValues(new Uint8Array(8))) {
      if (b < 240 && code.length < 4) code += LETRAS_CODIGO[b % LETRAS_CODIGO.length];
    }
  }
  return code;
}

/** Lee el cuerpo cortando apenas supera el máximo, para que nadie pueda mandar un archivo enorme. */
async function leerConLimite(req: Request, max: number): Promise<ArrayBuffer | null> {
  if (Number(req.headers.get('Content-Length') ?? 0) > max) return null;
  if (!req.body) return new ArrayBuffer(0);
  const partes: Uint8Array[] = [];
  let total = 0;
  const lector = req.body.getReader();
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await lector.cancel();
      return null;
    }
    partes.push(value);
  }
  const datos = new Uint8Array(total);
  let i = 0;
  for (const p of partes) {
    datos.set(p, i);
    i += p.byteLength;
  }
  return datos.buffer;
}

async function subirAudio(req: Request, sala: DurableObjectStub<import('./sala').Sala>, token: string) {
  const tipo = (req.headers.get('Content-Type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (!(AUDIO.tipos as readonly string[]).includes(tipo))
    return json({ error: 'Este formato de audio no está permitido.' }, 415);
  const datos = await leerConLimite(req, AUDIO.maxBytes);
  if (!datos) return json({ error: 'El audio es demasiado largo.' }, 413);
  if (!datos.byteLength) return json({ error: 'El audio está vacío.' }, 400);
  const dur = Math.min(AUDIO.maxSegundos + 1, Math.max(1, Number(req.headers.get('X-Duracion')) || 1));
  const r = await sala.subirAudio(token, tipo, dur, datos);
  return 'error' in r ? json({ error: r.error }, r.status) : json({ ok: true }, 201);
}

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url);

    // Solo la propia página puede usar la API (otra web no puede crear salas ni conectarse en nombre de sus visitantes)
    const origen = req.headers.get('Origin');
    if (origen && origen !== url.origin) return json({ error: 'Origen no permitido.' }, 403);

    if (url.pathname === '/api/salas') {
      if (req.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);
      for (let i = 0; i < 8; i++) {
        const code = codigoNuevo();
        if (await env.SALAS.getByName(code).crear(code)) return json({ code }, 201);
      }
      return json({ error: 'No se pudo crear la sala. Probá de nuevo.' }, 503);
    }

    const m = url.pathname.match(/^\/api\/s\/([A-Z]{4})\/(ws|audio)(?:\/([\w-]{8,32}))?$/);
    if (!m || !RE_CODIGO.test(m[1]!)) return json({ error: 'No existe.' }, 404);
    const sala = env.SALAS.getByName(m[1]!);

    if (m[2] === 'ws' && !m[3]) {
      if (req.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
        return json({ error: 'Se esperaba un WebSocket.' }, 426);
      return sala.fetch(req);
    }

    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
    if (!token || token.length > 64) return json({ error: 'Falta el token de la sala.' }, 401);
    if (req.method === 'POST' && !m[3]) return subirAudio(req, sala, token);
    if (req.method === 'GET' && m[3]) {
      const a = await sala.leerAudio(token, m[3]);
      if (!a) return json({ error: 'Ese audio ya no existe.' }, 404);
      // Vary: un audio guardado en la caché del navegador no se reusa en un pedido sin el token
      return new Response(a.datos, {
        headers: {
          ...SEGURIDAD,
          'Content-Type': a.mime,
          'Cache-Control': 'private, max-age=3600',
          Vary: 'Authorization',
        },
      });
    }
    return json({ error: 'No existe.' }, 404);
  },
} satisfies ExportedHandler<Env>;
