import { Injectable, signal } from '@angular/core';
import { Motion } from '@capacitor/motion';
import type { PluginListenerHandle } from '@capacitor/core';

export interface DatosAcelerometro {
  x: number;
  y: number;
  z: number;
}

@Injectable({
  providedIn: 'root',
})
export class SensoresService {
  readonly aceleracion = signal<DatosAcelerometro | null>(null);
  readonly activo = signal(false);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  private listener: PluginListenerHandle | null = null;
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private detenerPendiente = false;

  private cancelarTemporizador(): void {
    if (this.temporizador !== null) {
      clearTimeout(this.temporizador);
      this.temporizador = null;
    }
  }

  private vigilarLecturas(): void {
    this.cancelarTemporizador();

    this.temporizador = setTimeout(() => {
      this.aceleracion.set(null);
      this.error.set(
        'No se reciben lecturas del acelerómetro. Comprueba que el dispositivo dispone de este sensor.'
      );
    }, 5000);
  }

  async iniciar(): Promise<void> {
    if (this.activo() || this.cargando()) return;

    this.cargando.set(true);
    this.detenerPendiente = false;
    this.error.set(null);
    this.aceleracion.set(null);

    try {
      this.vigilarLecturas();

      this.listener = await Motion.addListener('accel', (evento) => {
        if (this.detenerPendiente) return;

        const datos = evento.accelerationIncludingGravity;

        if (
          !datos ||
          !Number.isFinite(datos.x) ||
          !Number.isFinite(datos.y) ||
          !Number.isFinite(datos.z)
        ) {
          this.aceleracion.set(null);
          this.error.set('No se recibieron datos válidos del sensor.');
          return;
        }

        this.aceleracion.set({
          x: datos.x,
          y: datos.y,
          z: datos.z,
        });

        this.error.set(null);
        this.vigilarLecturas();
      });

      this.activo.set(true);
    } catch {
      this.cancelarTemporizador();
      this.aceleracion.set(null);
      this.error.set('No fue posible iniciar el acelerómetro.');
      this.activo.set(false);
    } finally {
      this.cargando.set(false);

      if (this.detenerPendiente) {
        await this.detener();
      }
    }
  }

  async detener(): Promise<void> {
    if (this.cargando()) {
      this.detenerPendiente = true;
      return;
    }

    this.cargando.set(true);
    this.detenerPendiente = true;
    this.cancelarTemporizador();

    try {
      if (this.listener) {
        await this.listener.remove();
        this.listener = null;
      }

      this.activo.set(false);
      this.error.set(null);
      this.aceleracion.set(null);
    } catch {
      this.detenerPendiente = false;
      this.error.set('No fue posible detener el acelerómetro.');

      if (this.activo()) {
        this.vigilarLecturas();
      }
    } finally {
      this.cargando.set(false);
    }
  }
}