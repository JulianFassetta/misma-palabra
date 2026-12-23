// El estado de una sala en el navegador: la conexión, la última foto que mandó la sala y las acciones.

import type { CodigoError, EstadoPublico, MensajeSala, Rol } from '../../shared/protocolo';
import { conectar, type Conexion } from './conexion';
import { reaccionar } from './efectos';

export type Red = 'conectando' | 'abierta' | 'reconectando' | 'sin-sala';

const claveToken = (code: string) => `mp-token:${code}`;

export class SalaCliente {
  readonly code: string;
  estado = $state.raw<EstadoPublico | null>(null);
  red = $state<Red>('conectando');
  /** Último error de la sala; `n` cambia en cada uno para poder mostrar el mismo mensaje dos veces. */
  error = $state<{ code: CodigoError; msg: string; n: number } | null>(null);
  /** Por qué saliste de la sala (te sacaron o se reinició), para mostrarlo en la entrada. */
  salida = $state('');
  /** Hay un token guardado y se está recuperando el lugar: no mostrar la entrada mientras tanto. */
  reanudando = $state(false);

  private con: Conexion;
  private n = 0;

  constructor(code: string) {
    this.code = code;
    this.reanudando = !!this.token;
    this.con = conectar(code, {
      abierta: () => {
        this.red = 'abierta';
        const token = this.token;
        this.reanudando = !!token;
        if (token) this.con.enviar({ t: 'join', token });
      },
      caida: () => (this.red = 'reconectando'),
      sinSala: () => (this.red = 'sin-sala'),
      mensaje: (m) => this.recibir(m),
    });
  }

  /** El token es secreto y vale solo para esta sala. Queda en localStorage: cerrar la pestaña no te hace perder el lugar. */
  get token(): string | null {
    return localStorage.getItem(claveToken(this.code));
  }

  private recibir(m: MensajeSala) {
    switch (m.t) {
      case 'joined':
        localStorage.setItem(claveToken(this.code), m.token);
        this.reanudando = false;
        this.salida = '';
        break;
      case 'state': {
        const antes = this.estado;
        this.estado = m.state;
        reaccionar(antes, m.state);
        break;
      }
      case 'error':
        if (m.code === 'token' || m.code === 'kicked' || m.code === 'reset') {
          localStorage.removeItem(claveToken(this.code));
          this.reanudando = false;
        }
        if (m.code === 'kicked' || m.code === 'reset') this.salida = m.msg;
        if (m.code === 'room') this.red = 'sin-sala';
        this.error = { code: m.code, msg: m.msg, n: ++this.n };
        break;
    }
  }

  entrar(name: string, role: Rol) {
    localStorage.setItem('mp-nombre', name);
    return this.con.enviar({ t: 'join', name, role });
  }
  volverAlLugar(seat: string) {
    return this.con.enviar({ t: 'join', seat });
  }
  pasarAJugar() {
    const token = this.token;
    return !!token && this.con.enviar({ t: 'join', token, role: 'player' });
  }
  listo(word: string) {
    return this.con.enviar({ t: 'ready', word });
  }
  noListo() {
    return this.con.enviar({ t: 'unready' });
  }
  votar() {
    return this.con.enviar({ t: 'agree' });
  }
  comentar(text: string) {
    return this.con.enviar({ t: 'comment', text });
  }
  otraPartida() {
    return this.con.enviar({ t: 'again' });
  }
  sacar(playerId: string) {
    return this.con.enviar({ t: 'kick', playerId });
  }
  reiniciar() {
    return this.con.enviar({ t: 'reset' });
  }
  cerrar() {
    this.con.cerrar();
  }
}
