/** «a», «a y b», «a, b y c» */
export const lista = (a: string[]) =>
  a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a.at(-1);

/** 75 → «1:15» */
export const minutos = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** En pantallas táctiles el foco automático abre el teclado y tapa lo que hay arriba. */
export const TACTIL = matchMedia('(pointer: coarse)').matches;

export async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}
