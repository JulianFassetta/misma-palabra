// Efectos de sonido generados con Web Audio, sin archivos. Los mismos del prototipo.

let actx: AudioContext | null = null;
let silencio = localStorage.getItem('mp-mute') === '1';

/** El navegador solo deja sonar audio después de un toque o una tecla. */
function desbloquear() {
  if (!actx) {
    try {
      actx = new AudioContext();
    } catch {
      return;
    }
  }
  if (actx.state === 'suspended') void actx.resume();
}
document.addEventListener('pointerdown', desbloquear, { passive: true });
document.addEventListener('keydown', desbloquear);

export const estaSilenciado = () => silencio;
export function silenciar(v: boolean) {
  silencio = v;
  localStorage.setItem('mp-mute', v ? '1' : '0');
}

function tono(freq: number, at = 0, dur = 0.12, type: OscillatorType = 'sine', vol = 0.2, hasta = 0) {
  if (silencio || !actx) return;
  const t = actx.currentTime + at;
  const o = actx.createOscillator();
  const g = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(actx.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}

export const sfx = {
  tap: () => tono(520, 0, 0.06, 'triangle', 0.14),
  ready: () => {
    tono(660, 0, 0.08, 'triangle', 0.18);
    tono(990, 0.07, 0.14, 'triangle', 0.18);
  },
  other: () => tono(784, 0, 0.12, 'sine', 0.14),
  join: () => {
    tono(440, 0, 0.1, 'sine', 0.16);
    tono(660, 0.1, 0.16, 'sine', 0.16);
  },
  tick: () => tono(440, 0, 0.16, 'square', 0.07),
  miss: () => {
    tono(392, 0, 0.18, 'triangle', 0.2);
    tono(330, 0.2, 0.5, 'triangle', 0.2, 220);
  },
  win: () => {
    [523, 659, 784, 1047].forEach((f, i) => tono(f, i * 0.1, 0.25, 'triangle', 0.2));
    [523, 659, 784, 1047].forEach((f) => tono(f, 0.45, 1, 'triangle', 0.09));
  },
  ping: () => {
    tono(1320, 0, 0.07, 'sine', 0.1);
    tono(1760, 0.06, 0.1, 'sine', 0.08);
  },
  error: () => tono(160, 0, 0.16, 'square', 0.07),
};
