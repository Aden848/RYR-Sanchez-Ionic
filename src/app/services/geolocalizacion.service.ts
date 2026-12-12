import type { OnDestroy } from '@angular/core';
import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import type { PermissionState } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import type { CallbackID, PermissionStatus, Position, PositionOptions } from '@capacitor/geolocation';

/**
 * Coordenadas geográficas obtenidas por el dispositivo.
 */
export interface UbicacionActual {
  latitud: number;
  longitud: number;
  precision: number;
  timestamp: number;
}

/**
 * Estado normalizado de los permisos de ubicación en la aplicación.
 */
export type EstadoPermisoUbicacion = 'concedido' | 'denegado' | 'pendiente' | 'desconocido';

/**
 * Opciones configurables para consultas puntuales o rastreo continuo de GPS.
 */
export interface OpcionesGeolocalizacion {
  enableHighAccuracy?: boolean;
  timeout?: number;
  maximumAge?: number;
}

const OPCIONES_POR_DEFECTO: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 0,
};

/**
 * Servicio centralizado para la obtención de ubicación actual,
 * rastreo continuo mediante GPS y gestión de permisos y errores.
 */
@Injectable({
  providedIn: 'root',
})
export class GeolocalizacionService implements OnDestroy {
  /** Última ubicación conocida (latitud, longitud, precisión y marca de tiempo). */
  readonly ubicacion = signal<UbicacionActual | null>(null);

  /** Indica si existe una sesión de rastreo continuo activa. */
  readonly rastreando = signal(false);

  /** Estado actual del permiso de ubicación. */
  readonly permiso = signal<EstadoPermisoUbicacion>('desconocido');

  /** Último mensaje de error descriptivo o `null` si no hay errores. */
  readonly error = signal<string | null>(null);

  private watchId: CallbackID | null = null;
  private iniciandoRastreo = false;
  private cancelacionPendiente = false;

  /**
   * Consulta el estado actual de los permisos de ubicación sin solicitarlos al usuario.
   *
   * @returns Estado normalizado del permiso (`concedido`, `denegado`, `pendiente` o `desconocido`).
   */
  async verificarPermisos(): Promise<EstadoPermisoUbicacion> {
    if (!Capacitor.isNativePlatform()) {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        this.permiso.set('denegado');
        this.error.set('La geolocalización no está soportada en este navegador.');
        return 'denegado';
      }

      try {
        if (navigator.permissions?.query) {
          const resultado = await navigator.permissions.query({ name: 'geolocation' });
          const estado = this.mapearEstadoPermiso(resultado.state);
          this.permiso.set(estado);
          return estado;
        }
      } catch {
        // Algunos navegadores no permiten consultar el permiso 'geolocation' vía Permissions API.
      }

      this.permiso.set('pendiente');
      return 'pendiente';
    }

    try {
      const estadoNativo = await Geolocation.checkPermissions();
      const estado = this.mapearPermisosNativos(estadoNativo);
      this.permiso.set(estado);
      return estado;
    } catch (err) {
      this.error.set(this.traducirErrorGps(err));
      return this.permiso();
    }
  }

  /**
   * Solicita al usuario los permisos de ubicación necesarios cuando la plataforma lo requiere.
   *
   * @returns `true` si el permiso está concedido o puede solicitarse al usar el GPS; `false` si fue denegado.
   */
  async solicitarPermisos(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) {
      const estadoWeb = await this.verificarPermisos();
      if (estadoWeb === 'denegado') {
        if (!this.error()) {
          this.error.set('Permiso de ubicación denegado por el usuario o no disponible.');
        }
        return false;
      }
      return true;
    }

    try {
      const estadoActual = await this.verificarPermisos();
      if (estadoActual === 'concedido') {
        return true;
      }

      const resultado = await Geolocation.requestPermissions();
      const nuevoEstado = this.mapearPermisosNativos(resultado);
      this.permiso.set(nuevoEstado);

      if (nuevoEstado === 'denegado') {
        this.error.set('Permiso de ubicación denegado. Habilítalo en los ajustes del dispositivo.');
        return false;
      }

      return nuevoEstado === 'concedido';
    } catch (err) {
      this.error.set(this.traducirErrorGps(err));
      return false;
    }
  }

  /**
   * Obtiene la posición geográfica actual (latitud, longitud y precisión en metros).
   *
   * @param opciones Opciones opcionales de precisión, tiempo de espera y caché.
   * @returns Objeto `UbicacionActual` o `null` si ocurre un error o falta permiso.
   */
  async obtenerUbicacionActual(opciones?: OpcionesGeolocalizacion): Promise<UbicacionActual | null> {
    this.error.set(null);

    const autorizado = await this.solicitarPermisos();
    if (!autorizado) {
      return null;
    }

    try {
      const posicion = await Geolocation.getCurrentPosition({
        ...OPCIONES_POR_DEFECTO,
        ...opciones,
      });

      const ubicacion = this.mapearPosicion(posicion);
      this.permiso.set('concedido');
      this.ubicacion.set(ubicacion);
      return ubicacion;
    } catch (err) {
      this.error.set(this.traducirErrorGps(err));
      return null;
    }
  }

  /**
   * Inicia el rastreo continuo de ubicación mediante `Geolocation.watchPosition()`.
   * Si ya existe un rastreo activo, no crea un observador duplicado.
   *
   * @param opciones Opciones opcionales de precisión, tiempo de espera y caché.
   * @returns `true` si el rastreo quedó activo; `false` si no pudo iniciarse o se canceló.
   */
  async iniciarRastreo(opciones?: OpcionesGeolocalizacion): Promise<boolean> {
    if (this.watchId !== null || this.iniciandoRastreo) {
      return true;
    }

    this.error.set(null);

    const autorizado = await this.solicitarPermisos();
    if (!autorizado) {
      return false;
    }

    this.iniciandoRastreo = true;
    this.cancelacionPendiente = false;

    try {
      const id = await Geolocation.watchPosition(
        {
          ...OPCIONES_POR_DEFECTO,
          ...opciones,
        },
        (posicion, err) => {
          if (err) {
            this.error.set(this.traducirErrorGps(err));
            return;
          }

          if (posicion) {
            this.error.set(null);
            this.permiso.set('concedido');
            this.ubicacion.set(this.mapearPosicion(posicion));
          }
        },
      );

      if (this.cancelacionPendiente) {
        await Geolocation.clearWatch({ id });
        this.rastreando.set(false);
        return false;
      }

      this.watchId = id;
      this.rastreando.set(true);
      return true;
    } catch (err) {
      this.error.set(this.traducirErrorGps(err));
      this.rastreando.set(false);
      return false;
    } finally {
      this.iniciandoRastreo = false;
      this.cancelacionPendiente = false;
    }
  }

  /**
   * Detiene el rastreo continuo activo liberando el observador de `watchPosition()`.
   */
  async detenerRastreo(): Promise<void> {
    if (this.iniciandoRastreo) {
      this.cancelacionPendiente = true;
    }

    const id = this.watchId;
    if (id === null) {
      this.rastreando.set(false);
      return;
    }

    this.watchId = null;
    this.rastreando.set(false);

    try {
      await Geolocation.clearWatch({ id });
    } catch (err) {
      this.error.set(this.traducirErrorGps(err));
    }
  }

  /**
   * Libera el rastreo continuo si el servicio es destruido.
   */
  ngOnDestroy(): void {
    void this.detenerRastreo();
  }

  private mapearPosicion(posicion: Position): UbicacionActual {
    return {
      latitud: posicion.coords.latitude,
      longitud: posicion.coords.longitude,
      precision: posicion.coords.accuracy,
      timestamp: posicion.timestamp,
    };
  }

  private mapearPermisosNativos(estado: PermissionStatus): EstadoPermisoUbicacion {
    if (estado.location === 'granted' || estado.coarseLocation === 'granted') {
      return 'concedido';
    }
    if (estado.location === 'denied' && estado.coarseLocation === 'denied') {
      return 'denegado';
    }
    return this.mapearEstadoPermiso(estado.location);
  }

  private mapearEstadoPermiso(estado: PermissionState): EstadoPermisoUbicacion {
    switch (estado) {
      case 'granted':
        return 'concedido';
      case 'denied':
        return 'denegado';
      case 'prompt':
      case 'prompt-with-rationale':
        return 'pendiente';
      default:
        return 'desconocido';
    }
  }

  private traducirErrorGps(err: unknown): string {
    const codigo = this.extraerCodigoError(err);
    const mensaje = this.extraerMensajeError(err).toLowerCase();

    if (codigo === 1 || mensaje.includes('denied') || mensaje.includes('permission')) {
      this.permiso.set('denegado');
      return 'Permiso de ubicación denegado. Autoriza el acceso al GPS para continuar.';
    }

    if (
      codigo === 2 ||
      mensaje.includes('unavailable') ||
      mensaje.includes('disabled') ||
      mensaje.includes('location services')
    ) {
      return 'Ubicación no disponible. Verifica que el GPS del dispositivo esté activado.';
    }

    if (codigo === 3 || mensaje.includes('timeout') || mensaje.includes('timed out')) {
      return 'Tiempo de espera agotado al intentar obtener la ubicación GPS.';
    }

    const textoOriginal = this.extraerMensajeError(err);
    return textoOriginal || 'Error desconocido al consultar el servicio de geolocalización.';
  }

  private extraerCodigoError(err: unknown): number | null {
    if (typeof err === 'object' && err !== null && 'code' in err) {
      const { code } = err as { code?: unknown };
      if (typeof code === 'number') {
        return code;
      }
    }
    return null;
  }

  private extraerMensajeError(err: unknown): string {
    if (typeof err === 'string') {
      return err;
    }
    if (typeof err === 'object' && err !== null && 'message' in err) {
      const { message } = err as { message?: unknown };
      if (typeof message === 'string') {
        return message;
      }
    }
    return String(err ?? '');
  }
}
