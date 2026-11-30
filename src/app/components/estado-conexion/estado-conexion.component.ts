import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { IonIcon, IonSpinner, IonToast, ToastButton } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  checkmarkCircleOutline,
  cloudDoneOutline,
  cloudOfflineOutline,
  cloudUploadOutline,
  refreshOutline,
} from 'ionicons/icons';

import { DatosService } from '../../services/datos.service';
import { NetworkService } from '../../services/network.service';

interface Aviso {
  abierto: boolean;
  mensaje: string;
  color: 'success' | 'warning' | 'danger' | 'primary';
  icono: string;
  duracion: number;
  botones: ToastButton[];
}

/**
 * AP4 (Rafael Estevez) — Barra de estado de conexión y sincronización.
 *
 * - Muestra si la app está en línea o sin conexión.
 * - Muestra la hora de la última sincronización y los cambios pendientes.
 * - Avisa al usuario cuando la app pasa a modo offline y cuando la conexión vuelve.
 * - Si el servidor falla, muestra la cuenta regresiva del reintento automático
 *   y permite reintentar tocando la barra.
 */
@Component({
  selector: 'app-estado-conexion',
  standalone: true,
  imports: [IonIcon, IonSpinner, IonToast],
  templateUrl: './estado-conexion.component.html',
  styleUrls: ['./estado-conexion.component.scss'],
})
export class EstadoConexionComponent {
  readonly red = inject(NetworkService);
  readonly datos = inject(DatosService);

  /** Reloj que se actualiza cada segundo para los textos "hace 2 min" y "reintento en 8 s". */
  readonly ahora = signal(Date.now());

  readonly aviso = signal<Aviso>({
    abierto: false,
    mensaje: '',
    color: 'primary',
    icono: '',
    duracion: 3000,
    botones: [],
  });

  /** Clase de color de la barra. */
  readonly tono = computed(() => {
    const conectado = this.red.conectado();
    if (conectado === null) return 'comprobando';
    if (conectado === false) return 'sin-conexion';
    const estado = this.datos.estadoSincronizacion();
    if (estado === 'error') return 'error';
    if (estado === 'sincronizando' || estado === 'pendiente') return 'sincronizando';
    return 'en-linea';
  });

  /** Texto secundario de la barra. */
  readonly detalle = computed(() => {
    const conectado = this.red.conectado();
    const pendientes = this.datos.cambiosPendientes();
    const estado = this.datos.estadoSincronizacion();

    if (conectado === null) return '';
    if (conectado === false) {
      return pendientes > 0
        ? `Modo offline · ${this.plural(pendientes, 'cambio guardado', 'cambios guardados')} en el teléfono`
        : 'Modo offline · puedes seguir trabajando';
    }
    if (estado === 'sincronizando') {
      return pendientes > 0 ? `Sincronizando ${this.plural(pendientes, 'cambio', 'cambios')}…` : 'Sincronizando…';
    }
    if (estado === 'pendiente') {
      return `${this.plural(pendientes, 'cambio pendiente', 'cambios pendientes')}`;
    }
    if (estado === 'error') {
      const proximo = this.datos.proximoReintento();
      const segundos = proximo ? Math.max(Math.ceil((proximo.getTime() - this.ahora()) / 1000), 0) : 0;
      return proximo
        ? `Servidor no disponible · reintento en ${segundos} s (toca para reintentar)`
        : 'Servidor no disponible · toca para reintentar';
    }
    return this.textoUltimaSincronizacion();
  });

  private conexionAnterior: boolean | null = null;
  private avisarAlTerminar = false;

  constructor() {
    addIcons({
      alertCircleOutline,
      checkmarkCircleOutline,
      cloudDoneOutline,
      cloudOfflineOutline,
      cloudUploadOutline,
      refreshOutline,
    });

    const reloj = setInterval(() => this.ahora.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(reloj));

    // Mensajes al cambiar la conexión.
    effect(() => {
      const conectado = this.red.conectado();
      untracked(() => this.alCambiarConexion(conectado));
    });

    // Mensaje al terminar la sincronización automática después de reconectar.
    effect(() => {
      const estado = this.datos.estadoSincronizacion();
      untracked(() => this.alCambiarSincronizacion(estado));
    });
  }

  /** Tocar la barra: si hubo un error, reintenta en ese momento. */
  async tocarBarra(): Promise<void> {
    if (this.red.conectado() !== true) {
      this.mostrarAviso(
        'Estás sin conexión. Tus cambios están guardados en el teléfono y se enviarán solos al volver la conexión.',
        'warning',
        'cloud-offline-outline',
      );
      return;
    }
    if (this.datos.estadoSincronizacion() === 'sincronizando') {
      return;
    }
    this.avisarAlTerminar = true;
    const resultado = await this.datos.sincronizarAhora();
    if (resultado === 'error') {
      this.avisarAlTerminar = false;
      this.mostrarAviso('No se pudo conectar con el servidor. La app lo seguirá intentando sola.', 'danger', 'alert-circle-outline');
    }
  }

  private alCambiarConexion(conectado: boolean | null): void {
    const anterior = this.conexionAnterior;
    this.conexionAnterior = conectado;

    if (conectado === false && anterior !== false) {
      this.mostrarAviso(
        'Sin conexión: la app sigue funcionando. Los clientes, préstamos y pagos que registres se guardan en el teléfono y se enviarán solos al volver la conexión.',
        'warning',
        'cloud-offline-outline',
        6000,
      );
    } else if (conectado === true && anterior === false) {
      const pendientes = this.datos.cambiosPendientes();
      this.avisarAlTerminar = pendientes > 0;
      this.mostrarAviso(
        pendientes > 0
          ? `Conexión restablecida. Enviando ${this.plural(pendientes, 'cambio', 'cambios')} al servidor…`
          : 'Conexión restablecida.',
        'primary',
        'cloud-upload-outline',
      );
    }
  }

  private alCambiarSincronizacion(estado: string): void {
    if (!this.avisarAlTerminar) {
      return;
    }
    if (estado === 'al-dia') {
      this.avisarAlTerminar = false;
      this.mostrarAviso('Sincronización completa: los datos ya están en el servidor.', 'success', 'checkmark-circle-outline');
    } else if (estado === 'error') {
      this.avisarAlTerminar = false;
      this.mostrarAviso(
        'No se pudo conectar con el servidor. La app reintentará automáticamente.',
        'danger',
        'alert-circle-outline',
      );
    }
  }

  private textoUltimaSincronizacion(): string {
    const ultima = this.datos.ultimaSincronizacion();
    if (!ultima) {
      return 'Aún no se ha sincronizado';
    }
    const segundos = Math.floor((this.ahora() - ultima.getTime()) / 1000);
    if (segundos < 60) return 'Sincronizado hace unos segundos';
    const minutos = Math.floor(segundos / 60);
    if (minutos < 60) return `Sincronizado hace ${this.plural(minutos, 'minuto', 'minutos')}`;
    const hora = ultima.toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit' });
    const hoy = new Date(this.ahora()).toDateString() === ultima.toDateString();
    return hoy
      ? `Última sincronización: hoy, ${hora}`
      : `Última sincronización: ${ultima.toLocaleDateString('es-DO')} ${hora}`;
  }

  private mostrarAviso(mensaje: string, color: Aviso['color'], icono: string, duracion = 3500): void {
    // Cerrar y volver a abrir para que el aviso nuevo reemplace al anterior.
    this.aviso.update(a => ({ ...a, abierto: false }));
    setTimeout(() =>
      this.aviso.set({
        abierto: true,
        mensaje,
        color,
        icono,
        duracion,
        botones: [{ text: 'OK', role: 'cancel' }],
      }),
    );
  }

  cerrarAviso(): void {
    this.aviso.update(a => ({ ...a, abierto: false }));
  }

  private plural(n: number, singular: string, plural: string): string {
    return `${n} ${n === 1 ? singular : plural}`;
  }
}
