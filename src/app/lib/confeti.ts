import confetti from 'canvas-confetti';

const COLORES = ['#ff4d2e', '#161412', '#2f9e44', '#f2c94c', '#fffdf8'];

// Canvas propio y sin worker: el confeti por defecto crea un worker desde un blob, y la CSP lo bloquea
let disparar: confetti.CreateTypes | null = null;
function cañon() {
  if (disparar) return disparar;
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    zIndex: '100',
  });
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  return (disparar = confetti.create(canvas, {
    resize: true,
    useWorker: false,
    disableForReducedMotion: true,
  }));
}

export function festejar() {
  const c = cañon();
  void c({ colors: COLORES, particleCount: 200, spread: 110, origin: { y: 0.6 } });
  const fin = Date.now() + 2200;
  (function cuadro() {
    void c({ colors: COLORES, particleCount: 5, angle: 60, spread: 65, origin: { x: 0 } });
    void c({ colors: COLORES, particleCount: 5, angle: 120, spread: 65, origin: { x: 1 } });
    if (Date.now() < fin) requestAnimationFrame(cuadro);
  })();
}
