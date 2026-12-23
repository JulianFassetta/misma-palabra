// Mismo Tiempo — servidor mínimo sin dependencias. Uso: node server.js
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const STATE_FILE = path.join(__dirname, 'estado.json'); // la partida se guarda acá para sobrevivir reinicios
const MAX_PLAYERS = 4;
const COUNTDOWN_MS = 3000;
const ONLINE_MS = 4000;   // sin pedir estado en 4s = desconectado
const DROP_MS = 60000;    // desconectado 60s = fuera de la sala

let players = [];     // { id, name, word, ready, lastSeen }
let spectators = [];  // { id, name, lastSeen }
const audios = new Map(); // audioId -> { mime, buf }  (solo en memoria, se borra con cada partida)
const MAX_AUDIO_B64 = 1_500_000;
const MAX_AUDIO_TOTAL = 100 * 1024 * 1024;
let audioBytes = 0;
let g = newGame();

function newGame() {
  players.forEach(p => { p.word = ''; p.ready = false; });
  audios.clear();
  audioBytes = 0;
  // voters: ids de quienes jugaron la última ronda fallida; votes: los que dicen que igual ganaron
  return { phase: 'writing', round: 1, history: [], pending: [], pendingIds: [], voters: [], votes: [], countdownEnd: 0 };
}

const norm = s => String(s || '').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ');
const online = p => Date.now() - p.lastSeen < ONLINE_MS;
const findPlayer = id => players.find(p => p.id === id);
const findSpec = id => spectators.find(p => p.id === id);
const cleanName = n => String(n || '').trim().slice(0, 20) || 'Anónimo';
const lastRound = () => g.history[g.history.length - 1];

/* ---------- Guardado en disco ---------- */
// Se guarda todo menos los audios y la hora de última conexión. Solo escribe si algo cambió.
let saved = '';
function save() {
  const snap = JSON.stringify({
    players: players.map(({ lastSeen, ...p }) => p),
    spectators: spectators.map(({ lastSeen, ...p }) => p),
    game: g,
  });
  if (snap === saved) return;
  try {
    fs.writeFileSync(STATE_FILE + '.tmp', snap);
    fs.renameSync(STATE_FILE + '.tmp', STATE_FILE);
    saved = snap;
  } catch (e) { console.error('No se pudo guardar la partida:', e.message); }
}

function load() {
  let d;
  try { d = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return; }
  const now = Date.now();
  g = Object.assign(newGame(), d.game);
  players = (d.players || []).map(p => ({ ...p, lastSeen: now }));
  spectators = (d.spectators || []).map(p => ({ ...p, lastSeen: now }));
  if (g.phase === 'countdown') setTimeout(reveal, Math.max(0, g.countdownEnd - now));
  console.log(`Partida retomada: ronda ${g.round}, ${players.length} jugadores.`);
}

/* ---------- Consenso: "para mí es lo mismo" ---------- */
// Cuenta quienes jugaron la última ronda y siguen en la sala (aunque estén desconectados un rato)
function agreeState(id) {
  const last = lastRound();
  if (g.phase !== 'writing' || !last || last.match) return null;
  const inRoom = g.voters.map(findPlayer).filter(Boolean);
  const pub = p => ({ id: p.id, name: p.name });
  return {
    yes: inRoom.filter(p => g.votes.includes(p.id)).map(pub),
    missing: inRoom.filter(p => !g.votes.includes(p.id)).map(pub),
    canVote: inRoom.some(p => p.id === id),
    voted: g.votes.includes(id),
  };
}

// Si todos los que jugaron esa ronda (mínimo 2) dicen que es lo mismo, la ronda cuenta como ganada
function checkAgree() {
  const a = agreeState();
  if (!a || a.missing.length || a.yes.length < 2) return;
  const last = lastRound();
  last.match = true;
  last.agreed = true;
  players.forEach(p => { p.word = ''; p.ready = false; });
  g.phase = 'won';
  g.round = last.round;
  g.voters = [];
  g.votes = [];
}

function publicState(id) {
  const me = findPlayer(id) || findSpec(id);
  if (me) me.lastSeen = Date.now();
  return {
    phase: g.phase,
    round: g.round,
    maxPlayers: MAX_PLAYERS,
    countdownLeft: g.phase === 'countdown' ? Math.max(0, g.countdownEnd - Date.now()) : 0,
    players: players.map(p => ({ id: p.id, name: p.name, ready: p.ready, online: online(p) })),
    spectators: spectators.filter(online).map(p => ({ id: p.id, name: p.name })),
    history: g.history,
    agree: agreeState(id),
  };
}

// Arranca la cuenta atrás cuando todos los jugadores conectados (mínimo 2) están listos
function maybeStart() {
  if (g.phase !== 'writing') return;
  const on = players.filter(online);
  if (on.length < 2 || !on.every(p => p.ready)) return;
  g.phase = 'countdown';
  g.pending = on.map(p => ({ name: p.name, word: p.word }));
  g.pendingIds = on.map(p => p.id);
  g.voters = [];
  g.votes = [];
  g.countdownEnd = Date.now() + COUNTDOWN_MS;
  setTimeout(reveal, COUNTDOWN_MS);
}

function reveal() {
  if (g.phase !== 'countdown') return;
  const words = g.pending;
  const match = new Set(words.map(w => norm(w.word))).size === 1;
  g.history.push({ round: g.round, match, words, comments: [] });
  g.voters = match ? [] : g.pendingIds;
  g.votes = [];
  players.forEach(p => { p.word = ''; p.ready = false; });
  if (match) g.phase = 'won';
  else { g.phase = 'writing'; g.round++; }
  save();
}

const actions = {
  join({ id, name, role }) {
    if (!id) return { error: 'Falta id' };
    name = cleanName(name);
    const p = findPlayer(id);
    if (p) { p.name = name; p.lastSeen = Date.now(); return; }
    const sp = findSpec(id);

    if (role === 'spectator') {
      if (sp) { sp.name = name; sp.lastSeen = Date.now(); }
      else spectators.push({ id, name, lastSeen: Date.now() });
      return;
    }

    if (!players.some(online)) { players = []; g = newGame(); } // sala vacía: partida nueva
    if (players.length >= MAX_PLAYERS) players = players.filter(online);
    if (players.length >= MAX_PLAYERS) return { error: 'La partida está llena.' };
    if (sp) spectators = spectators.filter(x => x.id !== id);
    players.push({ id, name, word: '', ready: false, lastSeen: Date.now() });
  },
  ready({ id, word }) {
    const p = findPlayer(id);
    word = String(word || '').trim().slice(0, 40);
    if (!p || g.phase !== 'writing' || !word) return;
    p.word = word;
    p.ready = true;
    maybeStart();
  },
  unready({ id }) {
    const p = findPlayer(id);
    if (p && g.phase === 'writing') { p.ready = false; p.word = ''; }
  },
  agree({ id }) {
    const a = agreeState(id);
    if (!a || !a.canVote) return;
    g.votes = a.voted ? g.votes.filter(x => x !== id) : [...g.votes, id];
    checkAgree();
  },
  comment({ id, text, audio, mime, dur }) {
    const author = findPlayer(id) || findSpec(id);
    const last = lastRound();
    if (!author || !last || last.comments.length >= 200) return;
    const c = { id, name: author.name, spec: !findPlayer(id) };

    if (audio) {
      if (typeof audio !== 'string' || audio.length > MAX_AUDIO_B64) return { error: 'El audio es demasiado largo.' };
      const buf = Buffer.from(audio, 'base64');
      if (!buf.length) return;
      if (audioBytes + buf.length > MAX_AUDIO_TOTAL) return { error: 'No entran más audios en esta partida.' };
      const audioId = Math.random().toString(36).slice(2, 12);
      mime = String(mime || '').startsWith('audio/') ? String(mime).replace(/[^\w\/;=.,+ -]/g, '').slice(0, 60) : 'audio/webm';
      audios.set(audioId, { mime, buf });
      audioBytes += buf.length;
      c.audio = audioId;
      c.dur = Math.max(1, Math.min(60, Math.round(+dur || 1)));
    } else {
      c.text = String(text || '').trim().slice(0, 200);
      if (!c.text) return;
    }
    last.comments.push(c);
  },
  again({ id }) {
    if (g.phase === 'won' && findPlayer(id)) g = newGame();
  },
  reset() {
    players = [];
    spectators = [];
    g = newGame();
  },
};

load();

// Limpieza: saca a quien lleva mucho desconectado, revisa si ya se puede arrancar y guarda
setInterval(() => {
  const now = Date.now();
  players = players.filter(p => now - p.lastSeen < DROP_MS);
  spectators = spectators.filter(p => now - p.lastSeen < DROP_MS);
  checkAgree();
  maybeStart();
  save();
}, 1000);

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const send = (code, obj) => {
    res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(obj));
  };

  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(fs.readFileSync(path.join(__dirname, 'index.html')));
  }
  if (req.method === 'GET' && url.pathname === '/state') {
    return send(200, publicState(url.searchParams.get('id')));
  }
  if (req.method === 'GET' && url.pathname.startsWith('/audio/')) {
    const a = audios.get(url.pathname.slice(7));
    if (!a) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': a.mime, 'Content-Length': a.buf.length, 'Cache-Control': 'private, max-age=3600' });
    return res.end(a.buf);
  }
  if (req.method === 'POST' && Object.hasOwn(actions, url.pathname.slice(1))) {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 2e6) req.destroy(); });
    req.on('end', () => {
      let d = {};
      try { d = JSON.parse(body || '{}'); } catch {}
      const r = actions[url.pathname.slice(1)](d) || {};
      save();
      send(r.error ? 400 : 200, { ...r, state: publicState(d.id) });
    });
    return;
  }
  res.writeHead(404);
  res.end('404');
}).listen(PORT, () => console.log(`Mismo Tiempo en http://localhost:${PORT}`));
